import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirSuperAdmin } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";
import { verificarRateLimit } from "@/lib/rate-limit";
import { MAX_UPLOAD_BYTES, salvarAssetClinica, type TipoAssetClinica } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirSuperAdmin();
    await verificarRateLimit(`super_admin_upload:${sessao.usuarioId}`, 40, 300);

    const { id } = await params;
    const clinica = await prisma.clinica.findUnique({
      where: { id },
      select: { id: true, logoUrl: true, logoEscuraUrl: true, faviconUrl: true },
    });
    if (!clinica) {
      throw new ApiError(404, "Clínica não encontrada.", "RECURSO_NAO_ENCONTRADO");
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      throw new ApiError(
        400,
        "Requisição inválida. Envie a imagem como multipart/form-data.",
        "MULTIPART_INVALIDO"
      );
    }

    const tipoRaw = String(formData.get("tipo") ?? "logo");
    if (!["logo", "logoEscura", "favicon"].includes(tipoRaw)) {
      throw new ApiError(400, "Tipo de imagem inválido. Use logo, logoEscura ou favicon.", "TIPO_INVALIDO");
    }
    const tipo = tipoRaw as TipoAssetClinica;

    const arquivo = formData.get("arquivo");
    if (
      !arquivo ||
      typeof arquivo !== "object" ||
      typeof (arquivo as Blob).arrayBuffer !== "function" ||
      typeof (arquivo as Blob).size !== "number"
    ) {
      throw new ApiError(400, "Nenhum arquivo foi enviado.", "ARQUIVO_OBRIGATORIO");
    }

    const blob = arquivo as Blob;
    if (blob.size === 0) {
      throw new ApiError(400, "Arquivo vazio.", "ARQUIVO_VAZIO");
    }
    if (blob.size > MAX_UPLOAD_BYTES) {
      throw new ApiError(400, "O arquivo excede o limite de 5 MB.", "ARQUIVO_GRANDE");
    }

    const buffer = Buffer.from(await blob.arrayBuffer());
    const urlAnterior =
      tipo === "logo" ? clinica.logoUrl : tipo === "logoEscura" ? clinica.logoEscuraUrl : clinica.faviconUrl;

    const salvo = await salvarAssetClinica(id, tipo, buffer, urlAnterior);

    const campo =
      tipo === "logo"
        ? { logoUrl: salvo.url }
        : tipo === "logoEscura"
          ? { logoEscuraUrl: salvo.url }
          : { faviconUrl: salvo.url };

    await prisma.clinica.update({
      where: { id },
      data: campo,
    });

    await registrarAuditoria({
      clinicaId: id,
      usuarioId: sessao.usuarioId,
      operacao: "LOGO_ALTERADA",
      entidade: "Clinica",
      entidadeId: id,
      ip: ctx.ip,
      detalhes: {
        tipo,
        mime: salvo.mime,
        tamanhoBytes: salvo.tamanhoBytes,
      },
    });

    return NextResponse.json({
      ok: true,
      tipo,
      url: salvo.url,
      mime: salvo.mime,
      tamanhoBytes: salvo.tamanhoBytes,
    });
  });
}
