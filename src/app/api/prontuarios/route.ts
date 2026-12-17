import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const criarSchema = z.object({
  pacienteId: z.string().min(1),
  profissionalId: z.string().min(1),
  especialidade: z.string().min(2),
  tipo: z.enum(["AVALIACAO_INICIAL", "EVOLUCAO", "PROCEDIMENTO", "DOCUMENTO", "ALTA"]),
  titulo: z.string().min(2),
  dadosClinicos: z.record(z.unknown()),
});

export async function GET(req: Request) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const pacienteId = searchParams.get("pacienteId") ?? undefined;

  const registros = await prisma.prontuarioRegistro.findMany({
    where: { clinicaId: sessao.clinicaId, ...(pacienteId ? { pacienteId } : {}) },
    include: {
      paciente: { select: { id: true, nome: true } },
      profissional: { select: { id: true, nome: true, registroConselho: true } },
    },
    orderBy: { criadoEm: "desc" },
  });

  return NextResponse.json(registros);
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

  const criado = await prisma.prontuarioRegistro.create({
    data: {
      clinicaId: sessao.clinicaId,
      unidadeId,
      pacienteId: parsed.data.pacienteId,
      profissionalId: parsed.data.profissionalId,
      especialidade: parsed.data.especialidade,
      tipo: parsed.data.tipo,
      titulo: parsed.data.titulo.trim(),
      dadosClinicos: parsed.data.dadosClinicos as object,
      assinadoEm: new Date(),
    },
    include: {
      paciente: { select: { id: true, nome: true } },
      profissional: { select: { id: true, nome: true, registroConselho: true } },
    },
  });

  return NextResponse.json(criado, { status: 201 });
}
