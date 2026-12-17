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
import { registrarAuditoria } from "@/lib/auditoria";

const criarSchema = z.object({
  tipo: z.enum(["RECEITA", "DESPESA"]),
  categoria: z.string().trim().min(2, "Categoria obrigatória").max(80),
  descricao: z.string().trim().min(2, "Descrição obrigatória").max(200),
  formaPagamento: z.enum([
    "PIX",
    "CARTAO_CREDITO",
    "CARTAO_DEBITO",
    "BOLETO",
    "DINHEIRO",
    "TRANSFERENCIA",
    "DEBITO_AUTOMATICO",
  ]),
  status: z.enum(["RECEBIDO", "PAGO", "A_RECEBER", "VENCIDO", "CANCELADO"]),
  valorCentavos: z.number().int().min(1, "Informe um valor maior que zero"),
  dataVencimento: z.string().min(1),
  pacienteId: z.string().optional().nullable(),
  pacoteId: z.string().optional().nullable(),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("financeiro:ler");
    const lancamentos = await prisma.lancamentoFinanceiro.findMany({
      where: { clinicaId: sessao.clinicaId },
      orderBy: { dataVencimento: "desc" },
    });
    return NextResponse.json(lancamentos);
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("financeiro:escrever");
    const body = await req.json();
    const parsed = criarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const unidadeId = await resolverUnidadeClinica(sessao);
    await validarPertenceClinica(sessao.clinicaId, {
      pacienteId: parsed.data.pacienteId || null,
      pacoteId: parsed.data.pacoteId || null,
    });

    const vencimento = new Date(parsed.data.dataVencimento);
    if (Number.isNaN(vencimento.getTime())) {
      throw new ApiError(400, "Data de vencimento inválida.", "DATA_INVALIDA");
    }

    const pago = parsed.data.status === "RECEBIDO" || parsed.data.status === "PAGO";
    const criado = await prisma.lancamentoFinanceiro.create({
      data: {
        clinicaId: sessao.clinicaId,
        unidadeId,
        pacienteId: parsed.data.pacienteId || null,
        pacoteId: parsed.data.pacoteId || null,
        tipo: parsed.data.tipo,
        categoria: parsed.data.categoria,
        descricao: parsed.data.descricao,
        formaPagamento: parsed.data.formaPagamento,
        status: parsed.data.status,
        valorCentavos: parsed.data.valorCentavos,
        dataVencimento: vencimento,
        dataPagamento: pago ? new Date() : null,
      },
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "FINANCEIRO_CRIAR",
      entidade: "LancamentoFinanceiro",
      entidadeId: criado.id,
      ip: ctx.ip,
      detalhes: { tipo: criado.tipo, valorCentavos: criado.valorCentavos, status: criado.status },
    });

    return NextResponse.json(criado, { status: 201 });
  });
}
