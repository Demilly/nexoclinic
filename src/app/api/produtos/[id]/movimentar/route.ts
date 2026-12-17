import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao } from "@/lib/autorizacao";

const movSchema = z.object({
  tipo: z.enum(["ENTRADA", "SAIDA", "VENDA"]),
  quantidade: z.number().int().min(1, "Quantidade mínima é 1").max(10000),
  motivo: z.string().trim().max(200).optional(),
  operacaoChave: z.string().trim().max(120).optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("produtos:escrever");
    const { id } = await params;

    const body = await req.json();
    const parsed = movSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const delta = parsed.data.tipo === "ENTRADA" ? parsed.data.quantidade : -parsed.data.quantidade;

    const atualizado = await prisma.$transaction(async (tx) => {
      const clinica = await tx.clinica.findUnique({
        where: { id: sessao.clinicaId },
        select: { permiteEstoqueNegativo: true },
      });
      const permiteNegativo = clinica?.permiteEstoqueNegativo ?? false;

      // Atualização atômica condicionada impede race condition e saldo negativo indevido
      const linhas = await tx.$queryRaw<{ id: string }[]>`
        UPDATE "Produto"
        SET "estoqueAtual" = "estoqueAtual" + ${delta}
        WHERE "id" = ${id}
          AND "clinicaId" = ${sessao.clinicaId}
          AND "ativo" = true
          AND (${permiteNegativo} OR "estoqueAtual" + ${delta} >= 0)
        RETURNING "id"
      `;

      if (linhas.length === 0) {
        const existe = await tx.produto.findFirst({
          where: { id, clinicaId: sessao.clinicaId, ativo: true },
          select: { id: true, estoqueAtual: true },
        });
        if (!existe) throw new ApiError(404, "Produto não encontrado.", "RECURSO_NAO_ENCONTRADO");
        throw new ApiError(
          409,
          `Estoque insuficiente (saldo atual: ${existe.estoqueAtual}).`,
          "ESTOQUE_INSUFICIENTE"
        );
      }

      await tx.estoqueMovimentacao.create({
        data: {
          clinicaId: sessao.clinicaId,
          produtoId: id,
          usuarioId: sessao.usuarioId,
          tipo: parsed.data.tipo,
          quantidade: parsed.data.quantidade,
          motivo: parsed.data.motivo || null,
          operacaoChave: parsed.data.operacaoChave || null,
        },
      });

      return tx.produto.findUniqueOrThrow({ where: { id } });
    });

    return NextResponse.json(atualizado);
  });
}
