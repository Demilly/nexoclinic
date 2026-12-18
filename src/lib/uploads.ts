import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { ApiError } from "@/lib/autorizacao";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export type TipoAssetClinica = "logo" | "logoEscura" | "favicon";

function obterBaseUploadDir(): string {
  if (process.env.NEXOCLINICA_UPLOAD_DIR?.trim()) {
    return path.resolve(process.env.NEXOCLINICA_UPLOAD_DIR.trim());
  }
  return path.resolve(process.cwd(), "storage", "uploads", "clinicas");
}

interface ArquivoDetectado {
  ext: "png" | "jpg" | "webp" | "svg";
  mime: string;
  bufferSeguro: Buffer;
}

function detectarESanitizarImagem(buf: Buffer): ArquivoDetectado {
  if (buf.length === 0) {
    throw new ApiError(400, "Arquivo vazio.", "ARQUIVO_VAZIO");
  }
  if (buf.length > MAX_UPLOAD_BYTES) {
    throw new ApiError(400, "O arquivo excede o limite máximo de 5 MB.", "ARQUIVO_GRANDE");
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A + chunk IHDR nos bytes 12..15
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a &&
    buf.subarray(12, 16).toString("ascii") === "IHDR"
  ) {
    return { ext: "png", mime: "image/png", bufferSeguro: buf };
  }

  // JPEG: começa com FF D8 FF e contém marcador EOI (FF D9)
  if (
    buf.length >= 12 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff &&
    buf.includes(Buffer.from([0xff, 0xd9]))
  ) {
    return { ext: "jpg", mime: "image/jpeg", bufferSeguro: buf };
  }

  // WEBP: RIFF....WEBP com mínimo 16 bytes
  if (
    buf.length >= 16 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp", bufferSeguro: buf };
  }

  // SVG: validação e sanitização estrita
  const texto = buf.toString("utf8").trim();
  if (texto.includes("<svg") && texto.includes("</svg>")) {
    const padroesProibidos = [
      /<script[\s>]/i,
      /<iframe[\s>]/i,
      /<object[\s>]/i,
      /<embed[\s>]/i,
      /<foreignObject[\s>]/i,
      /\son[a-z]+\s*=/i,
      /javascript\s*:/i,
      /vbscript\s*:/i,
      /data\s*:\s*text\/html/i,
    ];
    for (const rx of padroesProibidos) {
      if (rx.test(texto)) {
        throw new ApiError(
          400,
          "O arquivo SVG contém elementos ou scripts não permitidos por política de segurança.",
          "SVG_INSEGURO"
        );
      }
    }
    return { ext: "svg", mime: "image/svg+xml", bufferSeguro: Buffer.from(texto, "utf8") };
  }

  throw new ApiError(
    400,
    "Arquivo inválido ou corrompido. Envie uma imagem PNG, JPG, WEBP ou SVG sanitizado.",
    "MIME_INVALIDO"
  );
}

export async function salvarAssetClinica(
  clinicaId: string,
  tipo: TipoAssetClinica,
  buffer: Buffer,
  urlAnterior?: string | null
): Promise<{ url: string; mime: string; tamanhoBytes: number }> {
  if (!/^[a-z0-9_-]{8,40}$/i.test(clinicaId)) {
    throw new ApiError(400, "Identificador de clínica inválido.", "ID_INVALIDO");
  }

  const baseDir = obterBaseUploadDir();
  const detectado = detectarESanitizarImagem(buffer);
  const pastaClinica = path.resolve(baseDir, clinicaId);
  if (!pastaClinica.startsWith(baseDir + path.sep)) {
    throw new ApiError(400, "Caminho inválido.", "CAMINHO_INVALIDO");
  }

  const nomeArquivo = `${tipo}-${crypto.randomUUID()}.${detectado.ext}`;
  const destino = path.resolve(pastaClinica, nomeArquivo);

  try {
    await fs.mkdir(pastaClinica, { recursive: true });
    await fs.writeFile(destino, detectado.bufferSeguro, { mode: 0o644 });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    throw new ApiError(
      500,
      `Não foi possível gravar a imagem no armazenamento local${code ? ` (${code})` : ""}. Verifique permissões de escrita no diretório.`,
      "ERRO_GRAVACAO_ARQUIVO"
    );
  }

  // Remove asset anterior se pertencer à mesma clínica
  if (urlAnterior && urlAnterior.startsWith(`/api/arquivos/clinicas/${clinicaId}/`)) {
    const antigoNome = urlAnterior.split("/").pop();
    if (antigoNome && /^(logo|logoEscura|favicon)-[a-f0-9-]+\.(png|jpg|webp|svg)$/i.test(antigoNome)) {
      const antigoCaminho = path.resolve(pastaClinica, antigoNome);
      if (antigoCaminho.startsWith(pastaClinica + path.sep)) {
        await fs.unlink(antigoCaminho).catch(() => undefined);
      }
    }
  }

  return {
    url: `/api/arquivos/clinicas/${clinicaId}/${nomeArquivo}`,
    mime: detectado.mime,
    tamanhoBytes: detectado.bufferSeguro.length,
  };
}

export async function lerAssetClinica(
  clinicaId: string,
  arquivo: string
): Promise<{ buffer: Buffer; mime: string } | null> {
  if (
    !/^[a-z0-9_-]{8,40}$/i.test(clinicaId) ||
    !/^(logo|logoEscura|favicon)-[a-f0-9-]+\.(png|jpg|webp|svg)$/i.test(arquivo)
  ) {
    return null;
  }

  const baseDir = obterBaseUploadDir();
  const caminho = path.resolve(baseDir, clinicaId, arquivo);
  if (!caminho.startsWith(baseDir + path.sep)) {
    return null;
  }

  try {
    const buffer = await fs.readFile(caminho);
    const ext = path.extname(arquivo).toLowerCase();
    const mime =
      ext === ".png"
        ? "image/png"
        : ext === ".jpg"
          ? "image/jpeg"
          : ext === ".webp"
            ? "image/webp"
            : "image/svg+xml";
    return { buffer, mime };
  } catch {
    return null;
  }
}
