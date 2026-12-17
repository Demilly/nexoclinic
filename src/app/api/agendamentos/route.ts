import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import {
  ApiError,
  exigirPermissao,
  resolverUnidadeClinica,
  validarPertenceClinica,
} from "@/lib/autorizacao";

const criarSchema = z.object({
  pacienteId: z.string().min(1, "Selecione um paciente"),
  profissionalId: z.string().min(1, "Selecione um profissional"),
  salaId: z.string().optional().nullable(),
  pacoteId: z.string().optional().nullable(),
  servicoNome: z.string().trim().min(2, "Informe o serviço").max(160),
  dataHoraInicio: z.string().min(1, "Informe a data e hora"),
  duracaoMinutos: z.number().int().min(15).max(240).default(60),
  observacoes: z.string().trim().max(500).optional().nullable(),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("agenda:ler");
    if (sessao.papel === "PROFISSIONAL" && !sessao.profissionalId) {
      throw new ApiError(403, "Usuário profissional sem vínculo clínico.", "VINCULO_PROFISSIONAL_AUSENTE");
    }

    const lista = await prisma.agendamento.findMany({
      where: {
        clinicaId: sessao.clinicaId,
        ...(sessao.papel === "PROFISSIONAL" ? { profissionalId: sessao.profissionalId! } : {}),
      },
      include: {
        paciente: { select: { id: true, nome: true } },
        profissional: { select: { id: true, nome: true } },
        sala: { select: { id: true, nome: true } },
      },
      orderBy: { dataHoraInicio: "asc" },
    });

    return NextResponse.json(lista);
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("agenda:escrever");
    const body = await req.json();
    const parsed = criarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const unidadeId = await resolverUnidadeClinica(sessao);
    const salaId = parsed.data.salaId?.trim() || null;
    const pacoteId = parsed.data.pacoteId?.trim() || null;

    await validarPertenceClinica(sessao.clinicaId, {
      pacienteId: parsed.data.pacienteId,
      profissionalId: parsed.data.profissionalId,
      salaId,
      pacoteId,
    });

    const inicio = new Date(parsed.data.dataHoraInicio);
    if (Number.isNaN(inicio.getTime())) {
      throw new ApiError(400, "Data/hora inválida.", "DATA_INVALIDA");
    }
    const fim = new Date(inicio.getTime() + parsed.data.duracaoMinutos * 60_000);

    // Transação com advisory lock por clínica para impedir conflito concorrente de sala/profissional
    const criado = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`agenda:${sessao.clinicaId}`}))`;

      const conflitoProf = await tx.agendamento.findFirst({
        where: {
          clinicaId: sessao.clinicaId,
          profissionalId: parsed.data.profissionalId,
          status: { notIn: ["CANCELADO", "FALTA"] },
          dataHoraInicio: { lt: fim },
          dataHoraFim: { gt: inicio },
        },
        select: { id: true },
      });
      if (conflitoProf) {
        throw new ApiError(
          409,
          "Conflito de horário: este profissional já possui atendimento agendado nesse período.",
          "CONFLITO_PROFISSIONAL"
        );
      }

      if (salaId) {
        const conflitoSala = await tx.agendamento.findFirst({
          where: {
            clinicaId: sessao.clinicaId,
            salaId,
            status: { notIn: ["CANCELADO", "FALTA"] },
            dataHoraInicio: { lt: fim },
            dataHoraFim: { gt: inicio },
          },
          select: { id: true },
        });
        if (conflitoSala) {
          throw new ApiError(
            409,
            "Conflito de sala: a sala selecionada já está ocupada nesse período.",
            "CONFLITO_SALA"
          );
        }
      }

      return tx.agendamento.create({
        data: {
          clinicaId: sessao.clinicaId,
          unidadeId,
          pacienteId: parsed.data.pacienteId,
          profissionalId: parsed.data.profissionalId,
          salaId,
          pacoteId,
          servicoNome: parsed.data.servicoNome,
          dataHoraInicio: inicio,
          dataHoraFim: fim,
          status: "AGENDADO",
          observacoes: parsed.data.observacoes || null,
        },
        include: {
          paciente: { select: { id: true, nome: true } },
          profissional: { select: { id: true, nome: true } },
          sala: { select: { id: true, nome: true } },
        },
      });
    });

    return NextResponse.json(criado, { status: 201 });
  });
}
