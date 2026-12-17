import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { PapelUsuario } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const COOKIE_SESSAO = "nexoclinica_sessao";
const CHAVE_LEGADA_COMPROMETIDA = "nexoclinica-dev-secret-local-change-in-production-32b";

export interface SessaoUsuario {
  sessaoId: string;
  usuarioId: string;
  clinicaId: string;
  unidadeId: string | null;
  profissionalId: string | null;
  nome: string;
  email: string;
  papel: PapelUsuario;
}

function obterChaveSecreta(): Uint8Array {
  const segredo = process.env.SESSION_SECRET?.trim() ?? "";
  if (!segredo || segredo.length < 32) {
    throw new Error("SESSION_SECRET não configurado ou menor que 32 caracteres.");
  }
  if (segredo === CHAVE_LEGADA_COMPROMETIDA) {
    throw new Error("SESSION_SECRET utiliza a chave comprometida legada. Rotacione imediatamente.");
  }
  return new TextEncoder().encode(segredo);
}

export async function criarSessaoCookie(
  usuario: {
    id: string;
    clinicaId: string;
    unidadePadraoId: string | null;
    profissionalId: string | null;
    nome: string;
    email: string;
    papel: PapelUsuario;
  },
  opcoes: { manterConectado?: boolean; dispositivo?: string | null; ip?: string | null } = {}
): Promise<string> {
  const duracaoSegundos = opcoes.manterConectado ? 60 * 60 * 24 * 7 : 60 * 60 * 8;
  const expiraEm = new Date(Date.now() + duracaoSegundos * 1000);

  const sessaoDb = await prisma.sessao.create({
    data: {
      usuarioId: usuario.id,
      clinicaId: usuario.clinicaId,
      dispositivo: opcoes.dispositivo?.slice(0, 160) ?? null,
      ip: opcoes.ip?.slice(0, 64) ?? null,
      expiraEm,
    },
  });

  const token = await new SignJWT({
    sid: sessaoDb.id,
    uid: usuario.id,
    cid: usuario.clinicaId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${duracaoSegundos}s`)
    .sign(obterChaveSecreta());

  const store = await cookies();
  store.set(COOKIE_SESSAO, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false",
    path: "/",
    maxAge: duracaoSegundos,
  });

  return sessaoDb.id;
}

export async function encerrarSessaoCookie() {
  const store = await cookies();
  const token = store.get(COOKIE_SESSAO)?.value;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, obterChaveSecreta());
      if (typeof payload.sid === "string") {
        await prisma.sessao.updateMany({
          where: { id: payload.sid, revogadaEm: null },
          data: { revogadaEm: new Date() },
        });
      }
    } catch {
      // Token já expirado ou inválido; apenas limpar cookie
    }
  }
  store.delete(COOKIE_SESSAO);
}

export async function revogarSessoesUsuario(usuarioId: string) {
  await prisma.sessao.updateMany({
    where: { usuarioId, revogadaEm: null },
    data: { revogadaEm: new Date() },
  });
}

export async function obterSessao(): Promise<SessaoUsuario | null> {
  const store = await cookies();
  const token = store.get(COOKIE_SESSAO)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, obterChaveSecreta());
    const sid = typeof payload.sid === "string" ? payload.sid : null;
    if (!sid) return null;

    const sessaoDb = await prisma.sessao.findUnique({
      where: { id: sid },
      include: {
        usuario: {
          select: {
            id: true,
            clinicaId: true,
            unidadePadraoId: true,
            profissionalId: true,
            nome: true,
            email: true,
            papel: true,
            ativo: true,
          },
        },
      },
    });

    if (
      !sessaoDb ||
      sessaoDb.revogadaEm !== null ||
      sessaoDb.expiraEm <= new Date() ||
      !sessaoDb.usuario.ativo
    ) {
      return null;
    }

    // Atualiza ultimoAcessoEm sem bloquear se houver contenção leve
    const cincoMinAtras = new Date(Date.now() - 5 * 60_000);
    if (sessaoDb.ultimoAcessoEm < cincoMinAtras) {
      await prisma.sessao
        .update({ where: { id: sid }, data: { ultimoAcessoEm: new Date() } })
        .catch(() => undefined);
    }

    return {
      sessaoId: sessaoDb.id,
      usuarioId: sessaoDb.usuario.id,
      clinicaId: sessaoDb.usuario.clinicaId,
      unidadeId: sessaoDb.usuario.unidadePadraoId,
      profissionalId: sessaoDb.usuario.profissionalId,
      nome: sessaoDb.usuario.nome,
      email: sessaoDb.usuario.email,
      papel: sessaoDb.usuario.papel,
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
