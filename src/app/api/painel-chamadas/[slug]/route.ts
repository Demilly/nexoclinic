import { NextResponse } from "next/server";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError } from "@/lib/autorizacao";
import { carregarEstadoPublicoPainel } from "@/lib/chamadas";
import { verificarRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return comSegurancaApi(req, async (ctx) => {
    await verificarRateLimit(`painel_pub:${ctx.ip ?? "local"}`, 240, 60);
    const { slug } = await params;

    const estado = await carregarEstadoPublicoPainel(slug);
    if (!estado) {
      throw new ApiError(404, "Painel não encontrado ou desativado.", "PAINEL_INDISPONIVEL");
    }

    return NextResponse.json(estado, {
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
    });
  });
}
