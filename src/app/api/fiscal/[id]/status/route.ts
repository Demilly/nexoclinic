import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao } from "@/lib/autorizacao";
import { decifrarSegredo } from "@/lib/cripto";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("fiscal:ler");
    const { id } = await params;

    const doc = await prisma.documentoFiscal.findFirst({
      where: { id, clinicaId: sessao.clinicaId },
    });
    if (!doc) throw new ApiError(404, "Documento fiscal não encontrado.", "RECURSO_NAO_ENCONTRADO");

    const credencial = await prisma.credencialFiscal.findFirst({
      where: { clinicaId: sessao.clinicaId, ambiente: doc.ambiente, ativo: true },
    });
    if (!credencial) {
      throw new ApiError(
        422,
        `Integração NexoFisc não configurada para o ambiente ${doc.ambiente}.`,
        "INTEGRACAO_NAO_CONFIGURADA"
      );
    }

    const ref = doc.referenciaExterna || doc.operacaoId;
    if (!ref) {
      return NextResponse.json(doc);
    }

    const apiKey = decifrarSegredo(credencial.apiKeyCifrada);
    const endpoint = `${credencial.apiUrl.replace(/\/$/, "")}/v1/documentos/${encodeURIComponent(ref)}`;

    try {
      const resp = await fetch(endpoint, {
        method: "GET",
        signal: AbortSignal.timeout(10_000),
        headers: {
          "X-API-Key": apiKey,
          "X-Correlation-ID": ctx.correlationId,
        },
      });
      if (!resp.ok) {
        throw new ApiError(502, `Falha ao consultar status no NexoFisc (HTTP ${resp.status}).`, "INTEGRACAO_ERRO");
      }

      const json = (await resp.json()) as Record<string, unknown>;
      const statusApi = String(json.status ?? doc.status).toUpperCase();
      const statusValido = (["PENDENTE", "PROCESSANDO", "AUTORIZADA", "REJEITADA", "CANCELADA"] as const).find(
        (s) => s === statusApi
      );

      const atualizado = await prisma.documentoFiscal.update({
        where: { id: doc.id },
        data: {
          ...(statusValido ? { status: statusValido } : {}),
          ...(typeof json.protocolo === "string" ? { protocolo: json.protocolo } : {}),
          ...(typeof json.chaveAcesso === "string" ? { chaveAcesso: json.chaveAcesso } : {}),
          ...(typeof json.xmlUrl === "string" ? { xmlReferencia: json.xmlUrl } : {}),
          ...(typeof json.motivoRejeicao === "string" ? { motivoRejeicao: json.motivoRejeicao } : {}),
          ...(statusValido === "AUTORIZADA" && !doc.autorizadoEm ? { autorizadoEm: new Date() } : {}),
        },
      });

      return NextResponse.json(atualizado);
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(504, "Timeout ou erro de rede ao consultar status no NexoFisc.", "INTEGRACAO_INDISPONIVEL");
    }
  });
}
