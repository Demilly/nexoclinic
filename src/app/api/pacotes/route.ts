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
  pacienteId: z.string().min(1, "Selecione um paciente"),
  profissionalId: z.string().min(1, "Selecione um profissional"),
  tratamentoNome: z.string().trim().min(2, "Informe o tratamento").max(160),
  sessoesContratadas: z.number().int().min(1).max(100),
  valorTotalCentavos: z.number().int().min(100, "Valor mínimo de R$ 1,00"),
  parcelasTotal: z.number().int().min(1).max(24).default(1),
  formaPagamento: z
    .enum(["PIX", "CARTAO_CREDITO", "CARTAO_DEBITO", "BOLETO", "DINHEIRO", "TRANSFERENCIA"])
    .default("PIX"),
  primeiraParcelaPaga: z.boolean().default(true),
  validade: z.string().min(1, "Informe a validade"),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("pacotes:ler");
    const pacotes = await prisma.pacote.findMany({
      where: { clinicaId: sessao.clinicaId },
      include: {
        paciente: { select: { id: true, nome: true } },
        profissional: { select: { id: true, nome: true } },
      },
      orderBy: { criadoEm: "desc" },
    });
    return NextResponse.json(pacotes);
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("pacotes:escrever");
    const body = await req.json();
    const parsed = criarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const unidadeId = await resolverUnidadeClinica(sessao);
    await validarPertenceClinica(sessao.clinicaId, {
      pacienteId: parsed.data.pacienteId,
      profissionalId: parsed.data.profissionalId,
    });

    const validadeDate = new Date(parsed.data.validade);
    if (Number.isNaN(validadeDate.getTime())) {
      throw new ApiError(400, "Data de validade inválida.", "DATA_INVALIDA");
    }

    const criado = await prisma.$transaction(async (tx) => {
      const paciente = await tx.paciente.findFirstOrThrow({
        where: { id: parsed.data.pacienteId, clinicaId: sessao.clinicaId },
        select: { nome: true },
      });

      const parcelasTotal = parsed.data.parcelasTotal;
      const parcelasPagas = parsed.data.primeiraParcelaPaga ? 1 : 0;

      const pacote = await tx.pacote.create({
        data: {
          clinicaId: sessao.clinicaId,
          unidadeId,
          pacienteId: parsed.data.pacienteId,
          profissionalId: parsed.data.profissionalId,
          tratamentoNome: parsed.data.tratamentoNome,
          sessoesContratadas: parsed.data.sessoesContratadas,
          valorTotalCentavos: parsed.data.valorTotalCentavos,
          parcelasTotal,
          parcelasPagas,
          validade: validadeDate,
        },
        include: {
          paciente: { select: { id: true, nome: true } },
          profissional: { select: { id: true, nome: true } },
        },
      });

      // Gera parcelas financeiras atomicamente sem duplicidade (operacaoChave única)
      const valorBase = Math.floor(parsed.data.valorTotalCentavos / parcelasTotal);
      const resto = parsed.data.valorTotalCentavos - valorBase * parcelasTotal;
      const hoje = new Date();

      for (let i = 1; i <= parcelasTotal; i++) {
        const venc = new Date(hoje);
        venc.setMonth(venc.getMonth() + (i - 1));
        const valorParcela = i === 1 ? valorBase + resto : valorBase;
        const paga = i === 1 && parsed.data.primeiraParcelaPaga;

        await tx.lancamentoFinanceiro.create({
          data: {
            clinicaId: sessao.clinicaId,
            unidadeId,
            pacienteId: parsed.data.pacienteId,
            pacoteId: pacote.id,
            profissionalId: parsed.data.profissionalId,
            tipo: "RECEITA",
            categoria: "Pacotes",
            descricao: `Pacote ${parsed.data.sessoesContratadas} sessões · ${paciente.nome} (${i}/${parcelasTotal})`,
            formaPagamento: parsed.data.formaPagamento,
            status: paga ? "RECEBIDO" : "A_RECEBER",
            valorCentavos: valorParcela,
            dataVencimento: venc,
            dataPagamento: paga ? hoje : null,
            parcelaNumero: i,
            parcelaTotal: parcelasTotal,
            operacaoChave: `pacote:${pacote.id}:parcela:${i}`,
          },
        });
      }

      return pacote;
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "PACOTE_VENDER",
      entidade: "Pacote",
      entidadeId: criado.id,
      ip: ctx.ip,
      detalhes: {
        sessoesContratadas: criado.sessoesContratadas,
        parcelasTotal: criado.parcelasTotal,
        valorTotalCentavos: criado.valorTotalCentavos,
      },
    });

    return NextResponse.json(criado, { status: 201 });
  });
}
