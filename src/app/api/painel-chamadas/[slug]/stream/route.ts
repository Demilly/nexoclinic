import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { carregarEstadoPublicoPainel, chamadasBus } from "@/lib/chamadas";
import { verificarRateLimit } from "@/lib/rate-limit";
import { extrairIp } from "@/lib/api-handler";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const ip = extrairIp(req);
  try {
    await verificarRateLimit(`painel_sse:${ip ?? "local"}`, 30, 60);
  } catch {
    return NextResponse.json({ erro: "Limite de conexões excedido." }, { status: 429 });
  }

  const { slug } = await params;
  const painel = await prisma.painelChamadaConfig.findUnique({
    where: { slugPublico: slug },
    select: { clinicaId: true, ativo: true },
  });

  if (!painel || !painel.ativo) {
    return NextResponse.json({ erro: "Painel não encontrado." }, { status: 404 });
  }

  const encoder = new TextEncoder();
  const canal = `painel:${painel.clinicaId}`;

  const stream = new ReadableStream({
    async start(controller) {
      let fechado = false;

      const enviarEstado = async () => {
        if (fechado) return;
        try {
          const estado = await carregarEstadoPublicoPainel(slug);
          if (fechado) return;
          if (!estado) {
            controller.enqueue(encoder.encode(`event: encerrado\ndata: {}\n\n`));
            fechado = true;
            controller.close();
            return;
          }
          controller.enqueue(encoder.encode(`event: atualizacao\ndata: ${JSON.stringify(estado)}\n\n`));
        } catch {
          fechado = true;
        }
      };

      await enviarEstado();

      const onUpdate = () => {
        void enviarEstado();
      };
      chamadasBus.on(canal, onUpdate);

      const heartbeat = setInterval(() => {
        if (!fechado) {
          try {
            controller.enqueue(encoder.encode(`: keepalive\n\n`));
          } catch {
            fechado = true;
          }
        }
      }, 15_000);

      req.signal.addEventListener("abort", () => {
        fechado = true;
        clearInterval(heartbeat);
        chamadasBus.off(canal, onUpdate);
        try {
          controller.close();
        } catch {
          // stream já encerrado
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
