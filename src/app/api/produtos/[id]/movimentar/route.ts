import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const movSchema = z.object({
  tipo: z.enum(["ENTRADA", "SAIDA", "VENDA"]),
  quantidade: z.number().int().min(1),
  motivo: z.string().optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  const prod = await prisma.produto.findFirst({ where: { id, clinicaId: sessao.clinicaId } });
  if (!prod) return NextResponse.json({ erro: "Produto não encontrado" }, { status: 404 });

  const body = await req.json();
  const parsed = movSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ erro: "Dados inválidos" }, { status: 400 });

  const delta = parsed.data.tipo === "ENTRADA" ? parsed.data.quantidade : -parsed.data.quantidade;
  const novoSaldo = Math.max(0, prod.estoqueAtual + delta);

  const atualizado = await prisma.$transaction(async (tx) => {
    await tx.estoqueMovimentacao.create({
      data: {
        clinicaId: sessao.clinicaId,
        produtoId: id,
        tipo: parsed.data.tipo,
        quantidade: parsed.data.quantidade,
        motivo: parsed.data.motivo?.trim() || null,
      },
    });
    return tx.produto.update({ where: { id }, data: { estoqueAtual: novoSaldo } });
  });

  return NextResponse.json(atualizado);
}
