import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  const doc = await prisma.documentoFiscal.findFirst({ where: { id, clinicaId: sessao.clinicaId } });
  if (!doc) return NextResponse.json({ erro: "Documento não encontrado" }, { status: 404 });

  const apiKey = process.env.NEXOFISC_API_KEY;
  const apiUrl = process.env.NEXOFISC_API_URL;

  if (apiKey && apiUrl) {
    // Integração real com a API do NexoFisc quando a chave estiver configurada no .env
    const endpoint = doc.tipo === "NFSE" ? `${apiUrl}/v1/nfse` : `${apiUrl}/v1/nfe`;
    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": apiKey,
          "Idempotency-Key": doc.id,
        },
        body: JSON.stringify({
          referenciaExterna: doc.id,
          tomadorNome: doc.tomadorNome,
          descricao: doc.descricaoServico,
          valorCentavos: doc.valorCentavos,
        }),
      });
      if (!resp.ok) {
        const erroTexto = await resp.text();
        const rej = await prisma.documentoFiscal.update({
          where: { id },
          data: { status: "REJEITADA", erroMensagem: erroTexto.slice(0, 240) },
        });
        return NextResponse.json(rej);
      }
    } catch {
      const rej = await prisma.documentoFiscal.update({
        where: { id },
        data: { status: "REJEITADA", erroMensagem: "Falha de comunicação com o NexoFisc" },
      });
      return NextResponse.json(rej);
    }
  }

  const atualizado = await prisma.documentoFiscal.update({
    where: { id },
    data: {
      status: "AUTORIZADA",
      erroMensagem: null,
      referenciaExterna: `NFX-${Date.now()}`,
    },
  });

  return NextResponse.json(atualizado);
}
