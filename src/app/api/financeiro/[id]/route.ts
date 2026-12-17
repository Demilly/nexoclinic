import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("financeiro:escrever");
    const { id } = await params;

    const atualizado = await prisma.$transaction(async (tx) => {
      const atual = await tx.lancamentoFinanceiro.findFirst({
        where: { id, clinicaId: sessao.clinicaId },
      });
      if (!atual) throw new ApiError(404, "Lançamento não encontrado.", "RECURSO_NAO_ENCONTRADO");
      if (atual.status === "RECEBIDO" || atual.status === "PAGO") {
        throw new ApiError(409, "Este lançamento já foi baixado.", "JA_BAIXADO");
      }

      const novoStatus = atual.tipo === "RECEITA" ? "RECEBIDO" : "PAGO";
      const res = await tx.lancamentoFinanceiro.updateMany({
        where: { id, clinicaId: sessao.clinicaId, status: atual.status },
        data: { status: novoStatus, dataPagamento: new Date() },
      });
      if (res.count === 0) {
        throw new ApiError(409, "Lançamento já alterado por outra operação.", "CONFLITO_CONCORRENCIA");
      }

      if (atual.pacoteId) {
        await tx.$executeRaw`
          UPDATE "Pacote"
          SET "parcelasPagas" = LEAST("parcelasTotal", "parcelasPagas" + 1)
          WHERE "id" = ${atual.pacoteId} AND "clinicaId" = ${sessao.clinicaId}
        `;
      }

      return tx.lancamentoFinanceiro.findUniqueOrThrow({ where: { id } });
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId: sessao.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "FINANCEIRO_BAIXA",
      entidade: "LancamentoFinanceiro",
      entidadeId: atualizado.id,
      ip: ctx.ip,
      detalhes: { valorCentavos: atualizado.valorCentavos, status: atualizado.status },
    });

    return NextResponse.json(atualizado);
  });
}
