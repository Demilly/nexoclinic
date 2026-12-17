import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

export async function PATCH(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  const atual = await prisma.lancamentoFinanceiro.findFirst({ where: { id, clinicaId: sessao.clinicaId } });
  if (!atual) return NextResponse.json({ erro: "Lançamento não encontrado" }, { status: 404 });

  const atualizado = await prisma.lancamentoFinanceiro.update({
    where: { id },
    data: {
      status: atual.tipo === "RECEITA" ? "RECEBIDO" : "PAGO",
      dataPagamento: new Date(),
    },
  });

  return NextResponse.json(atualizado);
}
