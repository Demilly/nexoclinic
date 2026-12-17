import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const COOKIE_SESSAO = "nexoclinica_sessao";

export interface SessaoUsuario {
  usuarioId: string;
  clinicaId: string;
  unidadeId: string | null;
  nome: string;
  email: string;
  papel: string;
}

function obterChave(): Uint8Array {
  const segredo = process.env.SESSION_SECRET || "nexoclinica-dev-secret-local-change-in-production-32b";
  return new TextEncoder().encode(segredo);
}

export async function criarSessaoCookie(sessao: SessaoUsuario, manterConectado = false) {
  const duracaoSegundos = manterConectado ? 60 * 60 * 24 * 14 : 60 * 60 * 8;
  const token = await new SignJWT({ ...sessao })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${duracaoSegundos}s`)
    .sign(obterChave());

  const store = await cookies();
  store.set(COOKIE_SESSAO, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: duracaoSegundos,
  });
}

export async function encerrarSessaoCookie() {
  const store = await cookies();
  store.delete(COOKIE_SESSAO);
}

export async function obterSessao(): Promise<SessaoUsuario | null> {
  const store = await cookies();
  const token = store.get(COOKIE_SESSAO)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, obterChave());
    return {
      usuarioId: String(payload.usuarioId),
      clinicaId: String(payload.clinicaId),
      unidadeId: payload.unidadeId ? String(payload.unidadeId) : null,
      nome: String(payload.nome),
      email: String(payload.email),
      papel: String(payload.papel),
    };
  } catch {
    return null;
  }
}

export async function obterSessaoObrigatoria(): Promise<SessaoUsuario> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  return sessao;
}
