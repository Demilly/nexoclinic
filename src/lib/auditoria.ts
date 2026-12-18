import { prisma } from "@/lib/prisma";

export interface EventoAuditoria {
  clinicaId?: string | null;
  unidadeId?: string | null;
  usuarioId?: string | null;
  operacao: string;
  entidade: string;
  entidadeId?: string | null;
  ip?: string | null;
  resultado?: "SUCESSO" | "NEGADO" | "ERRO";
  detalhes?: Record<string, unknown>;
}

const CHAVES_SENSIVEIS = ["senha", "password", "token", "secret", "hash", "apikey", "api_key", "cookie"];

function sanitizarDetalhes(obj?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!obj) return undefined;
  const limpo: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (CHAVES_SENSIVEIS.some((s) => k.toLowerCase().includes(s))) continue;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      limpo[k] = sanitizarDetalhes(v as Record<string, unknown>);
    } else {
      limpo[k] = v;
    }
  }
  return limpo;
}

/**
 * Registra trilha de auditoria LGPD/operacional e administrativa sem gravar
 * conteúdo clínico, senhas, tokens ou segredos.
 */
export async function registrarAuditoria(ev: EventoAuditoria): Promise<void> {
  try {
    const detalhesLimpos = sanitizarDetalhes(ev.detalhes);
    await prisma.auditoriaAcesso.create({
      data: {
        clinicaId: ev.clinicaId ?? null,
        unidadeId: ev.unidadeId ?? null,
        usuarioId: ev.usuarioId ?? null,
        operacao: ev.operacao,
        entidade: ev.entidade,
        entidadeId: ev.entidadeId ?? null,
        ip: ev.ip?.slice(0, 64) ?? null,
        resultado: ev.resultado ?? "SUCESSO",
        detalhesJson: detalhesLimpos ? (detalhesLimpos as object) : undefined,
      },
    });
  } catch {
    console.error(JSON.stringify({ level: "error", msg: "falha_gravacao_auditoria", operacao: ev.operacao }));
  }
}
