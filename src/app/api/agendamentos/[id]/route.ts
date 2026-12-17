import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao, validarPertenceClinica } from "@/lib/autorizacao";
import { notificarPainelClinica } from "@/lib/chamadas";

const patchSchema = z.object({
  status: z.enum(["AGENDADO", "CONFIRMADO", "EM_ATENDIMENTO", "CONCLUIDO", "CANCELADO", "FALTA"]).optional(),
  dataHoraInicio: z.string().optional(),
  duracaoMinutos: z.number().int().min(15).max(240).optional(),
  salaId: z.string().optional().nullable(),
  profissionalId: z.string().optional(),
  servicoNome: z.string().trim().min(2).max(160).optional(),
  observacoes: z.string().trim().max(500).optional().nullable(),
});

const TRANSICOES_PERMITIDAS: Record<string, string[]> = {
  AGENDADO: ["CONFIRMADO", "EM_ATENDIMENTO", "CANCELADO", "FALTA"],
  CONFIRMADO: ["EM_ATENDIMENTO", "CANCELADO", "FALTA"],
  EM_ATENDIMENTO: ["CONCLUIDO", "CANCELADO"],
  CONCLUIDO: [],
  CANCELADO: ["AGENDADO"],
  FALTA: ["AGENDADO"],
};

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("atendimentos:operar");
    const { id } = await params;

    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    if (parsed.data.profissionalId || parsed.data.salaId) {
      await validarPertenceClinica(sessao.clinicaId, {
        profissionalId: parsed.data.profissionalId,
        salaId: parsed.data.salaId || null,
      });
    }

    const atualizado = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`agenda:${sessao.clinicaId}`}))`;

      const atual = await tx.agendamento.findFirst({
        where: {
          id,
          clinicaId: sessao.clinicaId,
          ...(sessao.papel === "PROFISSIONAL" && sessao.profissionalId
            ? { profissionalId: sessao.profissionalId }
            : {}),
        },
      });
      if (!atual) throw new ApiError(404, "Agendamento não encontrado.", "RECURSO_NAO_ENCONTRADO");

      const novoStatus = parsed.data.status;
      if (novoStatus && novoStatus !== atual.status) {
        const permitidos = TRANSICOES_PERMITIDAS[atual.status] ?? [];
        if (!permitidos.includes(novoStatus)) {
          throw new ApiError(
            409,
            `Transição de status inválida (${atual.status} → ${novoStatus}).`,
            "TRANSICAO_INVALIDA"
          );
        }
      }

      const inicio = parsed.data.dataHoraInicio ? new Date(parsed.data.dataHoraInicio) : atual.dataHoraInicio;
      if (Number.isNaN(inicio.getTime())) {
        throw new ApiError(400, "Data/hora inválida.", "DATA_INVALIDA");
      }
      const duracaoOriginalMs = atual.dataHoraFim.getTime() - atual.dataHoraInicio.getTime();
      const fim = parsed.data.duracaoMinutos
        ? new Date(inicio.getTime() + parsed.data.duracaoMinutos * 60_000)
        : new Date(inicio.getTime() + duracaoOriginalMs);

      const profFinal = parsed.data.profissionalId ?? atual.profissionalId;
      const salaFinal = parsed.data.salaId !== undefined ? parsed.data.salaId || null : atual.salaId;
      const statusFinal = novoStatus ?? atual.status;

      // Checa conflito de horário ao reagendar ou alterar profissional/sala
      const alterouHorario =
        parsed.data.dataHoraInicio !== undefined ||
        parsed.data.duracaoMinutos !== undefined ||
        parsed.data.profissionalId !== undefined ||
        parsed.data.salaId !== undefined;

      if (alterouHorario && statusFinal !== "CANCELADO" && statusFinal !== "FALTA") {
        const conflitoProf = await tx.agendamento.findFirst({
          where: {
            id: { not: id },
            clinicaId: sessao.clinicaId,
            profissionalId: profFinal,
            status: { notIn: ["CANCELADO", "FALTA"] },
            dataHoraInicio: { lt: fim },
            dataHoraFim: { gt: inicio },
          },
          select: { id: true },
        });
        if (conflitoProf) {
          throw new ApiError(409, "Conflito de horário para o profissional selecionado.", "CONFLITO_PROFISSIONAL");
        }
        if (salaFinal) {
          const conflitoSala = await tx.agendamento.findFirst({
            where: {
              id: { not: id },
              clinicaId: sessao.clinicaId,
              salaId: salaFinal,
              status: { notIn: ["CANCELADO", "FALTA"] },
              dataHoraInicio: { lt: fim },
              dataHoraFim: { gt: inicio },
            },
            select: { id: true },
          });
          if (conflitoSala) {
            throw new ApiError(409, "Conflito de horário para a sala selecionada.", "CONFLITO_SALA");
          }
        }
      }

      const agora = new Date();
      // Atualização condicionada ao status anterior impede conclusão concorrente duplicada
      const updated = await tx.agendamento.updateMany({
        where: { id, clinicaId: sessao.clinicaId, status: atual.status },
        data: {
          status: statusFinal,
          profissionalId: profFinal,
          salaId: salaFinal,
          dataHoraInicio: inicio,
          dataHoraFim: fim,
          ...(parsed.data.servicoNome !== undefined ? { servicoNome: parsed.data.servicoNome } : {}),
          ...(parsed.data.observacoes !== undefined ? { observacoes: parsed.data.observacoes } : {}),
          ...(statusFinal === "EM_ATENDIMENTO" && !atual.checkInEm ? { checkInEm: agora } : {}),
          ...(statusFinal === "CONCLUIDO" && !atual.concluidoEm ? { concluidoEm: agora } : {}),
        },
      });

      if (updated.count === 0) {
        throw new ApiError(409, "Este atendimento já foi atualizado por outra operação.", "CONFLITO_CONCORRENCIA");
      }

      // Baixa atômica de sessão do pacote apenas uma única vez
      if (statusFinal === "CONCLUIDO" && atual.status !== "CONCLUIDO" && atual.pacoteId) {
        await tx.$executeRaw`
          UPDATE "Pacote"
          SET "sessoesRealizadas" = "sessoesRealizadas" + 1,
              "status" = CASE
                WHEN "sessoesRealizadas" + 1 >= "sessoesContratadas" THEN 'CONCLUIDO'::"StatusPacote"
                ELSE "status"
              END
          WHERE "id" = ${atual.pacoteId}
            AND "clinicaId" = ${sessao.clinicaId}
            AND "sessoesRealizadas" < "sessoesContratadas"
        `;
      }

      // Sincroniza fila de chamadas ao concluir, cancelar ou registrar falta no atendimento
      if (statusFinal === "CONCLUIDO" || statusFinal === "CANCELADO" || statusFinal === "FALTA") {
        const statusChamada =
          statusFinal === "CONCLUIDO" ? "ATENDIDO" : statusFinal === "CANCELADO" ? "CANCELADO" : "AUSENTE";
        await tx.chamadaPaciente.updateMany({
          where: {
            agendamentoId: id,
            clinicaId: sessao.clinicaId,
            status: { in: ["AGUARDANDO", "CHAMADO", "RECHAMADO", "EM_DESLOCAMENTO"] },
          },
          data: {
            status: statusChamada,
            ...(statusChamada === "ATENDIDO" ? { atendidoEm: agora } : {}),
            ...(statusChamada === "AUSENTE" ? { ausenteEm: agora } : {}),
          },
        });
      }

      return tx.agendamento.findUniqueOrThrow({
        where: { id },
        include: {
          paciente: { select: { id: true, nome: true } },
          profissional: { select: { id: true, nome: true } },
          sala: { select: { id: true, nome: true } },
        },
      });
    });

    notificarPainelClinica(sessao.clinicaId);
    return NextResponse.json(atualizado);
  });
}
