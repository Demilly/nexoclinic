import crypto from "crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ApiError } from "@/lib/autorizacao";

export interface ContextoApi {
  correlationId: string;
  ip: string | null;
  userAgent: string | null;
}

const METODOS_MUTAVEIS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

export function extrairIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || null;
  return req.headers.get("x-real-ip")?.trim() || null;
}

function validarCsrfOrigem(req: Request): void {
  if (!METODOS_MUTAVEIS.has(req.method.toUpperCase())) return;
  const host = req.headers.get("host");
  if (!host) return;

  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");

  // Em chamadas de navegador, Origin ou Referer deve bater com o Host da aplicação
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        throw new ApiError(403, "Origem da requisição não permitida (CSRF).", "CSRF_ORIGEM_INVALIDA");
      }
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError(403, "Cabeçalho Origin inválido.", "CSRF_ORIGEM_INVALIDA");
    }
  } else if (referer) {
    try {
      const refHost = new URL(referer).host;
      if (refHost !== host) {
        throw new ApiError(403, "Referer da requisição não permitido (CSRF).", "CSRF_REFERER_INVALIDO");
      }
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError(403, "Cabeçalho Referer inválido.", "CSRF_REFERER_INVALIDO");
    }
  }
}

export async function comSegurancaApi(
  req: Request,
  handler: (ctx: ContextoApi) => Promise<NextResponse>,
  opcoes: { pularCsrf?: boolean } = {}
): Promise<NextResponse> {
  const inicio = Date.now();
  const correlationId = req.headers.get("x-correlation-id")?.trim() || crypto.randomUUID();
  const ip = extrairIp(req);
  const userAgent = req.headers.get("user-agent")?.slice(0, 160) ?? null;
  const path = new URL(req.url).pathname;

  try {
    if (!opcoes.pularCsrf) {
      validarCsrfOrigem(req);
    }

    const res = await handler({ correlationId, ip, userAgent });
    res.headers.set("X-Correlation-ID", correlationId);
    res.headers.set("Cache-Control", "no-store");

    console.info(
      JSON.stringify({
        level: "info",
        correlationId,
        method: req.method,
        path,
        status: res.status,
        durationMs: Date.now() - inicio,
      })
    );
    return res;
  } catch (err) {
    let status = 500;
    let erro = "Erro interno ao processar a requisição.";
    let codigo = "ERRO_INTERNO";

    if (err instanceof ApiError) {
      status = err.status;
      erro = err.message;
      codigo = err.codigo;
    } else if (err instanceof SyntaxError) {
      status = 400;
      erro = "Corpo JSON inválido.";
      codigo = "JSON_INVALIDO";
    } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === "P2002") {
        status = 409;
        erro = "Registro duplicado para este identificador.";
        codigo = "CONFLITO_DUPLICIDADE";
      } else if (err.code === "P2025") {
        status = 404;
        erro = "Registro não encontrado.";
        codigo = "RECURSO_NAO_ENCONTRADO";
      } else if (err.code === "P2003") {
        status = 400;
        erro = "Referência inválida entre registros.";
        codigo = "REFERENCIA_INVALIDA";
      }
    }

    console.warn(
      JSON.stringify({
        level: status >= 500 ? "error" : "warn",
        correlationId,
        method: req.method,
        path,
        status,
        codigo,
        durationMs: Date.now() - inicio,
      })
    );

    const res = NextResponse.json({ erro, codigo, correlationId }, { status });
    res.headers.set("X-Correlation-ID", correlationId);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
}
