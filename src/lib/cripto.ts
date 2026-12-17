import crypto from "crypto";

function obterChaveAes(): Buffer {
  const raw = process.env.FISCAL_ENCRYPTION_KEY?.trim() ?? "";
  if (!raw) {
    throw new Error("FISCAL_ENCRYPTION_KEY não configurada no ambiente.");
  }
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) {
    throw new Error("FISCAL_ENCRYPTION_KEY deve decodificar para exatamente 32 bytes (AES-256).");
  }
  return buf;
}

export function cifrarSegredo(textoPlano: string): string {
  const key = obterChaveAes();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(textoPlano, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decifrarSegredo(payload: string): string {
  const partes = payload.split(":");
  if (partes.length !== 4 || partes[0] !== "v1") {
    throw new Error("Formato de segredo cifrado inválido.");
  }
  const key = obterChaveAes();
  const iv = Buffer.from(partes[1], "base64");
  const tag = Buffer.from(partes[2], "base64");
  const encrypted = Buffer.from(partes[3], "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

export function mascararChave(chave: string): string {
  const limpa = chave.trim();
  if (limpa.length <= 8) return "****";
  return `${limpa.slice(0, 4)}****${limpa.slice(-4)}`;
}

export function verificarHmacSha256(payload: string, assinaturaHex: string, segredo: string): boolean {
  const esperado = crypto.createHmac("sha256", segredo).update(payload, "utf8").digest("hex");
  const a = Buffer.from(esperado, "utf8");
  const b = Buffer.from(assinaturaHex.trim().toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sha256Hex(valor: string): string {
  return crypto.createHash("sha256").update(valor, "utf8").digest("hex");
}
