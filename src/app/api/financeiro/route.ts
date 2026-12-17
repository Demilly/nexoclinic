import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const criarSchema = z.object({
  tipo: z.enum(["RECEITA", "DESPESA"]),
  categoria: z.string().min(2),
  descricao: z.string().min(2),
  formaPagamento: z.enum(["PIX", "CARTAO_CREDITO", "CARTAO_DEBITO", "BOLETO", "DINHEIRO", "TRANSFERENCIA", "DEBITO_AUTOMATICO"]),
  status: z.enum(["RECEBIDO", "PAGO", "A_RECEBER", "VENCIDO", "CANCELADO"]),
  valorCentavos: z.number().int().min(1),
  dataVencimento: z.string().min(1),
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

  const pago = parsed.data.status === "RECEBIDO" || parsed.data.status === "PAGO";

  const criado = await prisma.lancamentoFinanceiro.create({
    data: {
      clinicaId: sessao.clinicaId,
      unidadeId,
      tipo: parsed.data.tipo,
      categoria: parsed.data.categoria.trim(),
      descricao: parsed.data.descricao.trim(),
      formaPagamento: parsed.data.formaPagamento,
      status: parsed.data.status,
      valorCentavos: parsed.data.valorCentavos,
      dataVencimento: new Date(parsed.data.dataVencimento),
      dataPagamento: pago ? new Date() : null,
    },
  });

  return NextResponse.json(criado, { status: 201 });
}
