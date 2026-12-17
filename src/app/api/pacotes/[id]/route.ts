import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao } from "@/lib/autorizacao";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("atendimentos:operar");
    const { id } = await params;

    // Atualização atômica em banco impede race condition e baixa acima do contratado
    const atualizado = await prisma.$transaction(async (tx) => {
      const linhas = await tx.$queryRaw<{ id: string }[]>`
        UPDATE "Pacote"
        SET "sessoesRealizadas" = "sessoesRealizadas" + 1,
            "status" = CASE
              WHEN "sessoesRealizadas" + 1 >= "sessoesContratadas" THEN 'CONCLUIDO'::"StatusPacote"
              ELSE "status"
            END
        WHERE "id" = ${id}
          AND "clinicaId" = ${sessao.clinicaId}
          AND "status" = 'ATIVO'::"StatusPacote"
          AND "sessoesRealizadas" < "sessoesContratadas"
        RETURNING "id"
      `;

      if (linhas.length === 0) {
        const existe = await tx.pacote.findFirst({
          where: { id, clinicaId: sessao.clinicaId },
          select: { id: true, sessoesRealizadas: true, sessoesContratadas: true, status: true },
        });
        if (!existe) throw new ApiError(404, "Pacote não encontrado.", "RECURSO_NAO_ENCONTRADO");
        throw new ApiError(
          409,
          "Todas as sessões deste pacote já foram realizadas ou o pacote não está ativo.",
          "LIMITE_SESSOES_ATINGIDO"
        );
      }

      return tx.pacote.findUniqueOrThrow({
        where: { id },
        include: {
          paciente: { select: { id: true, nome: true } },
          profissional: { select: { id: true, nome: true } },
        },
      });
    });

    return NextResponse.json(atualizado);
  });
}
