import { prisma } from "@/lib/prisma";

export interface EventoAuditoria {
  clinicaId: string;
  unidadeId?: string | null;
  usuarioId?: string | null;
  operacao: string;
  entidade: string;
  entidadeId?: string | null;
  ip?: string | null;
  resultado?: "SUCESSO" | "NEGADO" | "ERRO";
  detalhes?: Record<string, string | number | boolean | null>;
}

/**
 * Registra trilha de auditoria LGPD/operacional sem gravar conteúdo clínico,
 * senhas, tokens ou segredos.
 */
export async function registrarAuditoria(ev: EventoAuditoria): Promise<void> {
  try {
    await prisma.auditoriaAcesso.create({
      data: {
        clinicaId: ev.clinicaId,
        unidadeId: ev.unidadeId ?? null,
        usuarioId: ev.usuarioId ?? null,
        operacao: ev.operacao,
        entidade: ev.entidade,
        entidadeId: ev.entidadeId ?? null,
        ip: ev.ip?.slice(0, 64) ?? null,
        resultado: ev.resultado ?? "SUCESSO",
        detalhesJson: ev.detalhes ? (ev.detalhes as object) : undefined,
      },
    });
  } catch {
    // Auditoria não deve derrubar a operação principal, mas registra alerta estruturado sem PII
    console.error(JSON.stringify({ level: "error", msg: "falha_gravacao_auditoria", operacao: ev.operacao }));
  }
}
