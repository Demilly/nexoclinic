import { NextResponse } from "next/server";
import { z } from "zod";
import type { StatusChamada } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao, validarPertenceClinica } from "@/lib/autorizacao";
import { notificarPainelClinica, TRANSICOES_CHAMADA } from "@/lib/chamadas";
import { registrarAuditoria } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const acaoSchema = z.object({
  acao: z.enum(["CHAMAR", "RECHAMAR", "EM_DESLOCAMENTO", "INICIAR_ATENDIMENTO", "AUSENTE", "CANCELAR"]),
  salaId: z.string().optional().nullable(),
});

const ACAO_PARA_STATUS: Record<z.infer<typeof acaoSchema>["acao"], StatusChamada> = {
  CHAMAR: "CHAMADO",
  RECHAMAR: "RECHAMADO",
  EM_DESLOCAMENTO: "EM_DESLOCAMENTO",
  INICIAR_ATENDIMENTO: "ATENDIDO",
  AUSENTE: "AUSENTE",
  CANCELAR: "CANCELADO",
};

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("chamadas:operar");
    const { id } = await params;

    const body = await req.json();
    const parsed = acaoSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Ação de chamada inválida.", "VALIDACAO");
    }

    const salaReq = parsed.data.salaId?.trim() || null;
    if (salaReq) {
      await validarPertenceClinica(sessao.clinicaId, { salaId: salaReq });
    }

    const novoStatus = ACAO_PARA_STATUS[parsed.data.acao];

    const atualizada = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`chamada:${id}`}))`;

      const atual = await tx.chamadaPaciente.findFirst({
        where: { id, clinicaId: sessao.clinicaId },
      });
      if (!atual) throw new ApiError(404, "Chamada não encontrada.", "RECURSO_NAO_ENCONTRADO");

      if (sessao.papel === "PROFISSIONAL" && atual.profissionalId !== sessao.profissionalId) {
        throw new ApiError(403, "Você só pode chamar pacientes destinados a você.", "ACESSO_NEGADO");
      }

      const permitidos = TRANSICOES_CHAMADA[atual.status] ?? [];
      if (!permitidos.includes(novoStatus)) {
        throw new ApiError(
          409,
          `Transição inválida para a chamada (${atual.status} → ${novoStatus}).`,
          "TRANSICAO_INVALIDA"
        );
      }

      const agora = new Date();
      const salaFinal = salaReq ?? atual.salaId;

      const upd = await tx.chamadaPaciente.updateMany({
        where: { id: atual.id, clinicaId: sessao.clinicaId, status: atual.status },
        data: {
          status: novoStatus,
          salaId: salaFinal,
          atualizadoEm: agora,
          ...(novoStatus === "CHAMADO" || novoStatus === "RECHAMADO" ? { chamadoEm: agora } : {}),
          ...(novoStatus === "ATENDIDO" ? { atendidoEm: agora } : {}),
          ...(novoStatus === "AUSENTE" ? { ausenteEm: agora } : {}),
        },
      });
      if (upd.count === 0) {
        throw new ApiError(409, "Chamada alterada concorrentemente.", "CONFLITO_CONCORRENCIA");
      }

      const evento = await tx.chamadaEvento.create({
        data: {
          clinicaId: sessao.clinicaId,
          chamadaId: atual.id,
          tipoEvento: parsed.data.acao,
          usuarioId: sessao.usuarioId,
          salaId: salaFinal,
          metadadosJson: { de: atual.status, para: novoStatus },
        },
      });

      // Integração direta com o fluxo de atendimento existente
      if (parsed.data.acao === "INICIAR_ATENDIMENTO") {
        await tx.agendamento.updateMany({
          where: {
            id: atual.agendamentoId,
            clinicaId: sessao.clinicaId,
            status: { in: ["AGENDADO", "CONFIRMADO"] },
          },
          data: { status: "EM_ATENDIMENTO", checkInEm: agora, salaId: salaFinal },
        });
      }

      const registro = await tx.chamadaPaciente.findUniqueOrThrow({
        where: { id: atual.id },
        include: {
          paciente: { select: { id: true, nome: true } },
          profissional: { select: { id: true, nome: true } },
          sala: { select: { id: true, nome: true } },
          agendamento: { select: { id: true, dataHoraInicio: true, servicoNome: true, status: true } },
          eventos: { orderBy: { criadoEm: "desc" }, take: 5 },
        },
      });

      return { ...registro, versaoAnuncio: `ev:${evento.id}` };
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId: atualizada.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: `CHAMADA_${parsed.data.acao}`,
      entidade: "ChamadaPaciente",
      entidadeId: atualizada.id,
      ip: ctx.ip,
      detalhes: { status: atualizada.status },
    });

    notificarPainelClinica(sessao.clinicaId);
    return NextResponse.json(atualizada);
  });
}
