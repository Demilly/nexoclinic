import { NextResponse } from "next/server";
import { lerAssetClinica } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ clinicaId: string; arquivo: string }> }
) {
  const { clinicaId, arquivo } = await params;
  const asset = await lerAssetClinica(clinicaId, arquivo);
  if (!asset) {
    return NextResponse.json({ erro: "Arquivo não encontrado." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(asset.buffer), {
    status: 200,
    headers: {
      "Content-Type": asset.mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=3600, immutable",
      ...(asset.mime === "image/svg+xml"
        ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" }
        : {}),
    },
  });
}
