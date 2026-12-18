import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { SignJWT } from "jose";
import { PrismaClient } from "@prisma/client";

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3001";
const prisma = new PrismaClient();

// Assinaturas reais de PNG, JPG e WEBP mínimos válidos
const PNG_VALIDO = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082",
  "hex"
);
const JPG_VALIDO = Buffer.from(
  "ffd8ffe000104a46494600010101004800480000ffdb0043000302020302020303030304030304050805050404050a070706080c0a0c0c0b0a0b0b0d0e12100d0e110e0b0b1016101113141515150c0f171816141812141514ffc0000b080001000101011100ffc40014000100000000000000000000000000000009ffc40014100100000000000000000000000000000000ffda0008010100003f00d2cf20ffd9",
  "hex"
);
const WEBP_VALIDO = Buffer.from(
  "524946461a000000574542505650384c0d0000002f00000010071011118888fe0700",
  "hex"
);

async function criarCookieSuperAdmin(usuario) {
  const sessao = await prisma.sessao.create({
    data: {
      usuarioId: usuario.id,
      clinicaId: null,
      expiraEm: new Date(Date.now() + 10 * 60_000),
    },
  });
  const segredo = new TextEncoder().encode(process.env.SESSION_SECRET.trim());
  const token = await new SignJWT({
    sid: sessao.id,
    uid: usuario.id,
    cid: null,
    role: "SUPER_ADMIN",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(segredo);

  return { sessaoId: sessao.id, cookie: `nexoclinica_sessao=${token}` };
}

async function enviarUpload(clinicaId, cookie, nome, mime, buf, tipo = "logo") {
  const fd = new FormData();
  fd.append("tipo", tipo);
  fd.append("arquivo", new Blob([buf], { type: mime }), nome);
  const res = await fetch(`${BASE}/api/super-admin/empresas/${clinicaId}/upload`, {
    method: "POST",
    headers: { Cookie: cookie, Origin: BASE },
    body: fd,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text: text.slice(0, 200) };
}

async function run() {
  const superAdmin = await prisma.usuario.findFirst({ where: { papel: "SUPER_ADMIN" } });
  if (!superAdmin) throw new Error("Nenhum SUPER_ADMIN encontrado no banco.");

  const { sessaoId, cookie } = await criarCookieSuperAdmin(superAdmin);
  const clinica = await prisma.clinica.create({
    data: {
      nome: "Clínica Diagnóstico Upload",
      razaoSocial: "Clínica Diagnóstico Upload Ltda",
      cnpj: `77${String(Date.now()).slice(-10)}01`,
      email: "diag@upload.test",
    },
  });

  // Login usuário comum (GESTOR)
  const loginComum = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ email: "renata@clinica.com.br", senha: "123456" }),
  });
  const cookieComum = (loginComum.headers.get("set-cookie") || "").match(/nexoclinica_sessao=[^;]+/)?.[0] || "";

  try {
    const cenarios = [];

    // 1. PNG válido
    const rPng = await enviarUpload(clinica.id, cookie, "logo.png", "image/png", PNG_VALIDO);
    const rPngGet = rPng.json?.url ? await fetch(`${BASE}${rPng.json.url}`) : null;
    cenarios.push({
      cenario: "1. PNG válido",
      status: rPng.status,
      getStatus: rPngGet?.status,
      getMime: rPngGet?.headers.get("content-type"),
      body: rPng.json || rPng.text,
    });

    // 2. JPG válido
    const rJpg = await enviarUpload(clinica.id, cookie, "logo.jpg", "image/jpeg", JPG_VALIDO);
    const rJpgGet = rJpg.json?.url ? await fetch(`${BASE}${rJpg.json.url}`) : null;
    cenarios.push({
      cenario: "2. JPG válido",
      status: rJpg.status,
      getStatus: rJpgGet?.status,
      getMime: rJpgGet?.headers.get("content-type"),
      body: rJpg.json || rJpg.text,
    });

    // 3. WEBP válido
    const rWebp = await enviarUpload(clinica.id, cookie, "logo.webp", "image/webp", WEBP_VALIDO);
    const rWebpGet = rWebp.json?.url ? await fetch(`${BASE}${rWebp.json.url}`) : null;
    cenarios.push({
      cenario: "3. WEBP válido",
      status: rWebp.status,
      getStatus: rWebpGet?.status,
      getMime: rWebpGet?.headers.get("content-type"),
      body: rWebp.json || rWebp.text,
    });

    // 4. Arquivo > 5 MB
    const grande = Buffer.concat([PNG_VALIDO, Buffer.alloc(5 * 1024 * 1024 + 1024, 0x41)]);
    const rGrande = await enviarUpload(clinica.id, cookie, "grande.png", "image/png", grande);
    cenarios.push({ cenario: "4. Arquivo > 5 MB", status: rGrande.status, body: rGrande.json || rGrande.text });

    // 5. Extensão falsa (.png com texto)
    const rFalso = await enviarUpload(clinica.id, cookie, "falso.png", "image/png", Buffer.from("isto nao e uma imagem"));
    cenarios.push({ cenario: "5. Extensão falsa", status: rFalso.status, body: rFalso.json || rFalso.text });

    // 6. Arquivo corrompido (cabeçalho PNG truncado / 4 bytes)
    const rCorromp = await enviarUpload(clinica.id, cookie, "corrompido.png", "image/png", Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    cenarios.push({ cenario: "6. Arquivo corrompido", status: rCorromp.status, body: rCorromp.json || rCorromp.text });

    // 7. Usuário comum (GESTOR)
    const rComum = await enviarUpload(clinica.id, cookieComum, "logo.png", "image/png", PNG_VALIDO);
    cenarios.push({ cenario: "7. Usuário sem permissão SUPER_ADMIN", status: rComum.status, body: rComum.json || rComum.text });

    // 8. Clínica inexistente
    const rInex = await enviarUpload("clinica_nao_existe_123", cookie, "logo.png", "image/png", PNG_VALIDO);
    cenarios.push({ cenario: "8. Clínica inexistente", status: rInex.status, body: rInex.json || rInex.text });

    // 9. Falha de gravação no diretório (chmod 0555 temporário na pasta da clínica)
    const pastaClinica = path.resolve(process.cwd(), "storage", "uploads", "clinicas", clinica.id);
    await fs.chmod(pastaClinica, 0o555);
    const rFalhaDir = await enviarUpload(clinica.id, cookie, "logo.png", "image/png", PNG_VALIDO);
    await fs.chmod(pastaClinica, 0o755);
    cenarios.push({ cenario: "9. Falha de gravação no diretório", status: rFalhaDir.status, body: rFalhaDir.json || rFalhaDir.text });

    for (const c of cenarios) {
      console.log(JSON.stringify(c));
    }
  } finally {
    const pastaClinica = path.resolve(process.cwd(), "storage", "uploads", "clinicas", clinica.id);
    await fs.chmod(pastaClinica, 0o755).catch(() => undefined);
    await fs.rm(pastaClinica, { recursive: true, force: true }).catch(() => undefined);
    await prisma.auditoriaAcesso.deleteMany({ where: { clinicaId: clinica.id } });
    await prisma.clinica.deleteMany({ where: { id: clinica.id } });
    await prisma.sessao.deleteMany({ where: { id: sessaoId } });
    await prisma.$disconnect();
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
