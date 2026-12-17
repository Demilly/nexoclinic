import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao } from "@/lib/autorizacao";
import { decifrarSegredo } from "@/lib/cripto";
import { registrarAuditoria } from "@/lib/auditoria";

const TIMEOUT_NEXOFISC_MS = 15_000;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("fiscal:escrever");
    const { id } = await params;

    const doc = await prisma.documentoFiscal.findFirst({
      where: { id, clinicaId: sessao.clinicaId },
    });
    if (!doc) throw new ApiError(404, "Documento fiscal não encontrado.", "RECURSO_NAO_ENCONTRADO");

    if (doc.status === "AUTORIZADA") {
      throw new ApiError(409, "Este documento fiscal já foi autorizado.", "JA_AUTORIZADO");
    }
    if (doc.status === "PROCESSANDO") {
      throw new ApiError(
        409,
        "Documento em processamento. Consulte o status para reconciliar antes de tentar reenviar.",
        "RECONCILIACAO_NECESSARIA"
      );
    }

    const credencial = await prisma.credencialFiscal.findFirst({
      where: { clinicaId: sessao.clinicaId, ambiente: doc.ambiente, ativo: true },
    });
    if (!credencial) {
      throw new ApiError(
        422,
        `Integração NexoFisc não configurada para o ambiente ${doc.ambiente}. Cadastre as credenciais em Configurações → Integrações.`,
        "INTEGRACAO_NAO_CONFIGURADA"
      );
    }

    // Bloqueio atômico de concorrência: só 1 requisição pode transitar para PROCESSANDO
    const operacaoId = `op-${doc.id}-t${doc.tentativas + 1}-${crypto.randomUUID().slice(0, 8)}`;
    const lock = await prisma.documentoFiscal.updateMany({
      where: {
        id: doc.id,
        clinicaId: sessao.clinicaId,
        status: { in: ["PENDENTE", "REJEITADA"] },
      },
      data: {
        status: "PROCESSANDO",
        operacaoId,
        tentativas: { increment: 1 },
        ultimaTentativaEm: new Date(),
        erroMensagem: null,
        motivoRejeicao: null,
      },
    });
    if (lock.count === 0) {
      throw new ApiError(409, "Já existe uma tentativa de emissão em andamento para este documento.", "CONFLITO_EMISSAO");
    }

    const apiKey = decifrarSegredo(credencial.apiKeyCifrada);
    const rotaTipo = doc.tipo === "NFSE" ? "/v1/nfse" : doc.tipo === "NFCE" ? "/v1/nfce" : "/v1/nfe";
    const endpoint = `${credencial.apiUrl.replace(/\/$/, "")}${rotaTipo}`;

    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(TIMEOUT_NEXOFISC_MS),
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": apiKey,
          "Idempotency-Key": operacaoId,
          "X-Correlation-ID": ctx.correlationId,
        },
        body: JSON.stringify({
          referenciaExterna: doc.id,
          operacaoId,
          ambiente: doc.ambiente,
          tomadorNome: doc.tomadorNome,
          descricao: doc.descricaoServico,
          valorCentavos: doc.valorCentavos,
        }),
      });

      const corpoTexto = await resp.text();
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(corpoTexto);
      } catch {
        json = {};
      }

      if (!resp.ok) {
        const msg =
          typeof json.mensagem === "string"
            ? json.mensagem
            : typeof json.erro === "string"
              ? json.erro
              : `NexoFisc retornou HTTP ${resp.status}`;

        // Em 5xx mantemos PROCESSANDO para reconciliação obrigatória; em 4xx marcamos REJEITADA
        const statusFinal = resp.status >= 500 ? "PROCESSANDO" : "REJEITADA";
        const atualizado = await prisma.documentoFiscal.update({
          where: { id: doc.id },
          data: {
            status: statusFinal,
            codigoStatus: String(resp.status),
            motivoRejeicao: statusFinal === "REJEITADA" ? msg.slice(0, 300) : null,
            erroMensagem: msg.slice(0, 300),
          },
        });

        await registrarAuditoria({
          clinicaId: sessao.clinicaId,
          unidadeId: sessao.unidadeId,
          usuarioId: sessao.usuarioId,
          operacao: "FISCAL_ENVIAR",
          entidade: "DocumentoFiscal",
          entidadeId: doc.id,
          ip: ctx.ip,
          resultado: "ERRO",
          detalhes: { httpStatus: resp.status, ambiente: doc.ambiente },
        });

        return NextResponse.json(atualizado, { status: resp.status >= 500 ? 502 : 422 });
      }

      const statusApi = String(json.status ?? "PROCESSANDO").toUpperCase();
      const statusMapeado =
        statusApi === "AUTORIZADA"
          ? "AUTORIZADA"
          : statusApi === "REJEITADA"
            ? "REJEITADA"
            : "PROCESSANDO";

      const atualizado = await prisma.documentoFiscal.update({
        where: { id: doc.id },
        data: {
          status: statusMapeado,
          protocolo: typeof json.protocolo === "string" ? json.protocolo : null,
          chaveAcesso: typeof json.chaveAcesso === "string" ? json.chaveAcesso : null,
          xmlReferencia: typeof json.xmlUrl === "string" ? json.xmlUrl : null,
          codigoStatus: typeof json.cStat === "string" || typeof json.cStat === "number" ? String(json.cStat) : "200",
          referenciaExterna: typeof json.id === "string" ? json.id : operacaoId,
          autorizadoEm: statusMapeado === "AUTORIZADA" ? new Date() : null,
        },
      });

      await registrarAuditoria({
        clinicaId: sessao.clinicaId,
        unidadeId: sessao.unidadeId,
        usuarioId: sessao.usuarioId,
        operacao: "FISCAL_ENVIAR",
        entidade: "DocumentoFiscal",
        entidadeId: doc.id,
        ip: ctx.ip,
        resultado: "SUCESSO",
        detalhes: { status: statusMapeado, ambiente: doc.ambiente },
      });

      return NextResponse.json(atualizado);
    } catch (err) {
      // Timeout ou erro de rede: NÃO reenvia automaticamente; mantém PROCESSANDO para reconciliação
      const isTimeout = err instanceof Error && err.name === "TimeoutError";
      const msg = isTimeout
        ? "Timeout na comunicação com o NexoFisc. Consulte o status antes de reenviar."
        : "Falha de rede ao comunicar com o NexoFisc. Consulte o status antes de reenviar.";

      await prisma.documentoFiscal.update({
        where: { id: doc.id },
        data: { status: "PROCESSANDO", erroMensagem: msg },
      });

      throw new ApiError(504, msg, "INTEGRACAO_INDISPONIVEL");
    }
  });
}
