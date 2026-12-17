import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const criarSchema = z.object({
  pacienteId: z.string().min(1),
  profissionalId: z.string().min(1),
  tratamentoNome: z.string().min(2),
  sessoesContratadas: z.number().int().min(1).max(100),
  valorTotalCentavos: z.number().int().min(100),
  parcelasTotal: z.number().int().min(1).max(24).default(1),
  validade: z.string().min(1),
});

export async function POST(req: Request) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const body = await req.json();
  const parsed = criarSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ erro: "Dados inválidos" }, { status: 400 });

  let unidadeId = sessao.unidadeId;
  if (!unidadeId) {
    const u = await prisma.unidade.findFirst({ where: { clinicaId: sessao.clinicaId }, select: { id: true } });
    unidadeId = u?.id ?? null;
  }
  if (!unidadeId) return NextResponse.json({ erro: "Unidade não encontrada" }, { status: 400 });

  const criado = await prisma.pacote.create({
    data: {
      clinicaId: sessao.clinicaId,
      unidadeId,
      pacienteId: parsed.data.pacienteId,
      profissionalId: parsed.data.profissionalId,
      tratamentoNome: parsed.data.tratamentoNome.trim(),
      sessoesContratadas: parsed.data.sessoesContratadas,
      valorTotalCentavos: parsed.data.valorTotalCentavos,
      parcelasTotal: parsed.data.parcelasTotal,
      validade: new Date(parsed.data.validade),
    },
    include: {
      paciente: { select: { id: true, nome: true } },
      profissional: { select: { id: true, nome: true } },
    },
  });

  return NextResponse.json(criado, { status: 201 });
}
