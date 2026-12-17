import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError } from "@/lib/autorizacao";
import { decifrarSegredo, sha256Hex, verificarHmacSha256 } from "@/lib/cripto";
import { verificarRateLimit } from "@/lib/rate-limit";

const JANELA_REPLAY_SEG = 300;

const payloadSchema = z.object({
  eventoId: z.string().min(4),
  clinicaId: z.string().min(4),
  documentoId: z.string().min(4),
  tipoEvento: z.string().min(2),
  status: z.enum(["PROCESSANDO", "AUTORIZADA", "REJEITADA", "CANCELADA"]),
  protocolo: z.string().optional().nullable(),
  chaveAcesso: z.string().optional().nullable(),
  xmlUrl: z.string().optional().nullable(),
  codigoStatus: z.string().optional().nullable(),
  motivoRejeicao: z.string().optional().nullable(),
});

export async function POST(req: Request) {
  return comSegurancaApi(
    req,
    async (ctx) => {
      await verificarRateLimit(`webhook:nexofisc:${ctx.ip ?? "local"}`, 60, 60);

      const assinatura = req.headers.get("x-nexofisc-signature")?.trim() ?? "";
      const timestampStr = req.headers.get("x-nexofisc-timestamp")?.trim() ?? "";
      if (!assinatura || !timestampStr) {
        throw new ApiError(401, "Cabeçalhos de assinatura do webhook ausentes.", "ASSINATURA_AUSENTE");
      }

      const ts = Number(timestampStr);
      const agoraSeg = Math.floor(Date.now() / 1000);
      if (!Number.isFinite(ts) || Math.abs(agoraSeg - ts) > JANELA_REPLAY_SEG) {
        throw new ApiError(401, "Timestamp do webhook fora da janela anti-replay.", "REPLAY_DETECTADO");
      }

      const rawBody = await req.text();
      let parsedBody: unknown;
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        throw new ApiError(400, "Payload JSON inválido.", "JSON_INVALIDO");
      }

      const parsed = payloadSchema.safeParse(parsedBody);
      if (!parsed.success) {
        throw new ApiError(400, "Estrutura de evento inválida.", "VALIDACAO");
      }

      const { clinicaId, documentoId, eventoId } = parsed.data;
      const doc = await prisma.documentoFiscal.findFirst({
        where: { id: documentoId, clinicaId },
      });
      if (!doc) {
        throw new ApiError(404, "Documento fiscal não encontrado para esta clínica.", "RECURSO_NAO_ENCONTRADO");
      }

      const cred = await prisma.credencialFiscal.findFirst({
        where: { clinicaId, ambiente: doc.ambiente, ativo: true },
      });
      if (!cred?.webhookSecretCifrado) {
        throw new ApiError(401, "Segredo de webhook não configurado para esta clínica.", "SEGREDO_AUSENTE");
      }

      const segredo = decifrarSegredo(cred.webhookSecretCifrado);
      const baseAssinatura = `${timestampStr}.${rawBody}`;
      if (!verificarHmacSha256(baseAssinatura, assinatura, segredo)) {
        throw new ApiError(401, "Assinatura HMAC-SHA256 inválida.", "ASSINATURA_INVALIDA");
      }

      // Idempotência do evento
      const jaProcessado = await prisma.webhookFiscalEvento.findUnique({ where: { eventoId } });
      if (jaProcessado) {
        return NextResponse.json({ ok: true, idempotente: true });
      }

      await prisma.$transaction(async (tx) => {
        await tx.webhookFiscalEvento.create({
          data: {
            clinicaId,
            eventoId,
            documentoId,
            tipoEvento: parsed.data.tipoEvento,
            payloadHash: sha256Hex(rawBody),
            processado: true,
            processadoEm: new Date(),
          },
        });

        await tx.documentoFiscal.update({
          where: { id: documentoId },
          data: {
            status: parsed.data.status,
            ...(parsed.data.protocolo ? { protocolo: parsed.data.protocolo } : {}),
            ...(parsed.data.chaveAcesso ? { chaveAcesso: parsed.data.chaveAcesso } : {}),
            ...(parsed.data.xmlUrl ? { xmlReferencia: parsed.data.xmlUrl } : {}),
            ...(parsed.data.codigoStatus ? { codigoStatus: parsed.data.codigoStatus } : {}),
            ...(parsed.data.motivoRejeicao !== undefined ? { motivoRejeicao: parsed.data.motivoRejeicao } : {}),
            ...(parsed.data.status === "AUTORIZADA" && !doc.autorizadoEm ? { autorizadoEm: new Date() } : {}),
          },
        });
      });

      return NextResponse.json({ ok: true });
    },
    { pularCsrf: true }
  );
}
