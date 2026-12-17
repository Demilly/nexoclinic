#!/usr/bin/env node
/**
 * Rotina controlada de expurgo operacional em lotes (A-04).
 * Remove apenas Sessões expiradas/revogadas há >30 dias e RateLimitBuckets vencidos.
 * NUNCA apaga AuditoriaAcesso nem registros clínicos.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const LOTE = Number(process.env.EXPURGO_LOTE || 500);
const RETENCAO_SESSAO_DIAS = Number(process.env.RETENCAO_SESSAO_DIAS || 30);

async function main() {
  const agora = new Date();
  const corteSessao = new Date(agora.getTime() - RETENCAO_SESSAO_DIAS * 86_400_000);

  const buckets = await prisma.$executeRaw`
    DELETE FROM "RateLimitBucket"
    WHERE "chave" IN (
      SELECT "chave" FROM "RateLimitBucket" WHERE "expiraEm" < ${agora} LIMIT ${LOTE}
    )
  `;

  const sessoes = await prisma.$executeRaw`
    DELETE FROM "Sessao"
    WHERE "id" IN (
      SELECT "id" FROM "Sessao"
      WHERE ("revogadaEm" IS NOT NULL AND "revogadaEm" < ${corteSessao})
         OR ("expiraEm" < ${corteSessao})
      LIMIT ${LOTE}
    )
  `;

  console.log(
    JSON.stringify({
      level: "info",
      evento: "expurgo_operacional_concluido",
      dataHora: agora.toISOString(),
      rateLimitRemovidos: Number(buckets),
      sessoesRemovidas: Number(sessoes),
      retencaoSessaoDias: RETENCAO_SESSAO_DIAS,
    })
  );
}

main()
  .catch((err) => {
    console.error(JSON.stringify({ level: "error", evento: "expurgo_operacional_erro", erro: err.message }));
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
