import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const criarSchema = z.object({
  nome: z.string().min(2),
  categoria: z.string().min(2),
  estoqueAtual: z.number().int().min(0),
  estoqueMinimo: z.number().int().min(0),
  custoCentavos: z.number().int().min(0),
  precoVendaCentavos: z.number().int().min(0),
  usoInterno: z.boolean().default(false),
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

  const criado = await prisma.produto.create({
    data: {
      clinicaId: sessao.clinicaId,
      unidadeId,
      ...parsed.data,
    },
  });

  return NextResponse.json(criado, { status: 201 });
}
