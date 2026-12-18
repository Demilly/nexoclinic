import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao, validarPertenceClinica } from "@/lib/autorizacao";
import { formatarIdentificacaoPublica, notificarPainelClinica } from "@/lib/chamadas";
import { registrarAuditoria } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const criarChamadaSchema = z.object({
  agendamentoId: z.string().min(1, "Agendamento obrigatório"),
  salaId: z.string().optional().nullable(),
  prioridade: z.enum(["NORMAL", "PREFERENCIAL", "URGENTE"]).default("NORMAL"),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("chamadas:ler");
    if (sessao.papel === "PROFISSIONAL" && !sessao.profissionalId) {
      throw new ApiError(403, "Usuário profissional sem vínculo clínico.", "VINCULO_PROFISSIONAL_AUSENTE");
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") ?? "";
    const profissionalId = searchParams.get("profissionalId") ?? "";
    const salaId = searchParams.get("salaId") ?? "";

    const chamadas = await prisma.chamadaPaciente.findMany({
      where: {
        clinicaId: sessao.clinicaId,
        ...(sessao.papel === "PROFISSIONAL"
          ? { profissionalId: sessao.profissionalId! }
          : profissionalId && profissionalId !== "TODOS"
            ? { profissionalId }
            : {}),
        ...(salaId && salaId !== "TODAS" ? { salaId } : {}),
        ...(status && status !== "TODOS"
          ? { status: status as "AGUARDANDO" | "CHAMADO" | "RECHAMADO" | "EM_DESLOCAMENTO" | "ATENDIDO" | "AUSENTE" | "CANCELADO" }
          : {}),
      },
      include: {
        paciente: { select: { id: true, nome: true } },
        profissional: { select: { id: true, nome: true } },
        sala: { select: { id: true, nome: true } },
        agendamento: { select: { id: true, dataHoraInicio: true, servicoNome: true, status: true } },
        eventos: { orderBy: { criadoEm: "desc" }, take: 5 },
      },
      orderBy: [{ prioridade: "desc" }, { criadoEm: "asc" }],
    });

    return NextResponse.json(chamadas);
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("chamadas:operar");
    const body = await req.json();
    const parsed = criarChamadaSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const salaReq = parsed.data.salaId?.trim() || null;
    await validarPertenceClinica(sessao.clinicaId, {
      agendamentoId: parsed.data.agendamentoId,
      salaId: salaReq,
    });

    const criada = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`chamadas:${sessao.clinicaId}`}))`;

      const ag = await tx.agendamento.findFirst({
        where: { id: parsed.data.agendamentoId, clinicaId: sessao.clinicaId },
        include: { paciente: { select: { id: true, nome: true } } },
      });
      if (!ag) throw new ApiError(404, "Agendamento não encontrado.", "RECURSO_NAO_ENCONTRADO");

      if (sessao.papel === "PROFISSIONAL" && ag.profissionalId !== sessao.profissionalId) {
        throw new ApiError(403, "Você não pode operar chamadas de outro profissional.", "ACESSO_NEGADO");
      }

      if (ag.status === "CONCLUIDO" || ag.status === "CANCELADO") {
        throw new ApiError(409, "Não é possível fazer check-in para agendamento concluído ou cancelado.", "ESTADO_INCOMPATIVEL");
      }

      const jaAtiva = await tx.chamadaPaciente.findFirst({
        where: {
          agendamentoId: ag.id,
          status: { in: ["AGUARDANDO", "CHAMADO", "RECHAMADO", "EM_DESLOCAMENTO"] },
        },
        select: { id: true },
      });
      if (jaAtiva) {
        throw new ApiError(409, "Este agendamento já possui um check-in ativo na fila.", "CHECKIN_DUPLICADO");
      }

      const inicioDia = new Date();
      inicioDia.setHours(0, 0, 0, 0);
      const countHoje = await tx.chamadaPaciente.count({
        where: { clinicaId: sessao.clinicaId, criadoEm: { gte: inicioDia } },
      });
      const prefixo = parsed.data.prioridade === "URGENTE" ? "U" : parsed.data.prioridade === "PREFERENCIAL" ? "P" : "A";
      const senha = `${prefixo}${String(countHoje + 1).padStart(3, "0")}`;

      const painel = await tx.painelChamadaConfig.findFirst({
        where: { clinicaId: sessao.clinicaId, unidadeId: ag.unidadeId, ativo: true },
        select: { modoIdentificacao: true },
      });
      const modo = painel?.modoIdentificacao ?? "PRIMEIRO_NOME_INICIAL";
      const identificacaoPublica = formatarIdentificacaoPublica(ag.paciente.nome, modo, senha);

      const chamada = await tx.chamadaPaciente.create({
        data: {
          clinicaId: sessao.clinicaId,
          unidadeId: ag.unidadeId,
          agendamentoId: ag.id,
          pacienteId: ag.pacienteId,
          profissionalId: ag.profissionalId,
          salaId: salaReq ?? ag.salaId,
          senha,
          identificacaoPublica,
          status: "AGUARDANDO",
          prioridade: parsed.data.prioridade,
        },
        include: {
          paciente: { select: { id: true, nome: true } },
          profissional: { select: { id: true, nome: true } },
          sala: { select: { id: true, nome: true } },
          agendamento: { select: { id: true, dataHoraInicio: true, servicoNome: true, status: true } },
          eventos: true,
        },
      });

      await tx.chamadaEvento.create({
        data: {
          clinicaId: sessao.clinicaId,
          chamadaId: chamada.id,
          tipoEvento: "CHECK_IN",
          usuarioId: sessao.usuarioId,
          salaId: chamada.salaId,
          metadadosJson: { senha, prioridade: chamada.prioridade },
        },
      });

      if (ag.status === "AGENDADO") {
        await tx.agendamento.update({
          where: { id: ag.id },
          data: { status: "CONFIRMADO", checkInEm: new Date() },
        });
      }

      return chamada;
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId: criada.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "CHAMADA_CHECKIN",
      entidade: "ChamadaPaciente",
      entidadeId: criada.id,
      ip: ctx.ip,
      detalhes: { senha: criada.senha },
    });

    notificarPainelClinica(sessao.clinicaId);
    return NextResponse.json(criada, { status: 201 });
  });
}
