import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/autorizacao";

/**
 * Rate limiter distribuído persistido em PostgreSQL (RateLimitBucket).
 * Funciona com múltiplas instâncias da aplicação sem depender de memória local.
 */
export async function verificarRateLimit(
  chave: string,
  limite: number,
  janelaSegundos: number
): Promise<void> {
  const agora = new Date();
  const expiraEm = new Date(agora.getTime() + janelaSegundos * 1000);

  const resultado = await prisma.$queryRaw<{ contagem: number }[]>`
    INSERT INTO "RateLimitBucket" ("chave", "contagem", "janelaInicio", "expiraEm")
    VALUES (${chave}, 1, ${agora}, ${expiraEm})
    ON CONFLICT ("chave") DO UPDATE
      SET "contagem" = CASE
            WHEN "RateLimitBucket"."expiraEm" <= ${agora} THEN 1
            ELSE "RateLimitBucket"."contagem" + 1
          END,
          "janelaInicio" = CASE
            WHEN "RateLimitBucket"."expiraEm" <= ${agora} THEN ${agora}
            ELSE "RateLimitBucket"."janelaInicio"
          END,
          "expiraEm" = CASE
            WHEN "RateLimitBucket"."expiraEm" <= ${agora} THEN ${expiraEm}
            ELSE "RateLimitBucket"."expiraEm"
          END
    RETURNING "contagem"
  `;

  const contagem = resultado[0]?.contagem ?? 1;
  if (contagem > limite) {
    throw new ApiError(
      429,
      "Muitas tentativas em pouco tempo. Aguarde alguns instantes antes de tentar novamente.",
      "RATE_LIMIT_EXCEDIDO"
    );
  }
}
