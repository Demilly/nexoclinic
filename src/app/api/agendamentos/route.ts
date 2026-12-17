import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const criarSchema = z.object({
  pacienteId: z.string().min(1),
  profissionalId: z.string().min(1),
  salaId: z.string().optional().nullable(),
  servicoNome: z.string().min(2),
  dataHoraInicio: z.string().min(1),
  duracaoMinutos: z.number().int().min(15).max(240).default(60),
  observacoes: z.string().optional().nullable(),
});

export async function GET() {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const lista = await prisma.agendamento.findMany({
    where: { clinicaId: sessao.clinicaId },
    include: {
      paciente: { select: { id: true, nome: true } },
      profissional: { select: { id: true, nome: true } },
      sala: { select: { id: true, nome: true } },
    },
    orderBy: { dataHoraInicio: "asc" },
  });

  return NextResponse.json(lista);
}

export async function POST(req: Request) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const body = await req.json();
  const parsed = criarSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ erro: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }

  let unidadeId = sessao.unidadeId;
  if (!unidadeId) {
    const u = await prisma.unidade.findFirst({ where: { clinicaId: sessao.clinicaId }, select: { id: true } });
    unidadeId = u?.id ?? null;
  }
  if (!unidadeId) return NextResponse.json({ erro: "Unidade não encontrada" }, { status: 400 });

  const inicio = new Date(parsed.data.dataHoraInicio);
  const fim = new Date(inicio.getTime() + parsed.data.duracaoMinutos * 60_000);

  const criado = await prisma.agendamento.create({
    data: {
      clinicaId: sessao.clinicaId,
      unidadeId,
      pacienteId: parsed.data.pacienteId,
      profissionalId: parsed.data.profissionalId,
      salaId: parsed.data.salaId || null,
      servicoNome: parsed.data.servicoNome.trim(),
      dataHoraInicio: inicio,
      dataHoraFim: fim,
      status: "AGENDADO",
      observacoes: parsed.data.observacoes?.trim() || null,
    },
    include: {
      paciente: { select: { id: true, nome: true } },
      profissional: { select: { id: true, nome: true } },
      sala: { select: { id: true, nome: true } },
    },
  });

  return NextResponse.json(criado, { status: 201 });
}
