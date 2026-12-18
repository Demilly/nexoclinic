import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { criarSessaoCookie, resolverRotaInicial, revogarSessoesUsuario } from "@/lib/auth";
import { ApiError, exigirSessaoParaTrocaSenha } from "@/lib/autorizacao";
import { comSegurancaApi } from "@/lib/api-handler";
import { verificarRateLimit } from "@/lib/rate-limit";
import { registrarAuditoria } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const trocarSenhaSchema = z
  .object({
    senhaAtual: z.string().min(6, "Informe a senha atual"),
    novaSenha: z
      .string()
      .min(8, "A nova senha deve ter no mínimo 8 caracteres")
      .max(128, "Senha muito longa")
      .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), {
        message: "A nova senha deve conter letras e números",
      }),
    confirmarSenha: z.string().min(8, "Confirme a nova senha"),
  })
  .refine((d) => d.novaSenha === d.confirmarSenha, {
    message: "A confirmação da senha não confere",
    path: ["confirmarSenha"],
  });

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirSessaoParaTrocaSenha();
    await verificarRateLimit(`trocar_senha:${sessao.usuarioId}`, 10, 300);

    const body = await req.json();
    const parsed = trocarSenhaSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const usuario = await prisma.usuario.findUnique({ where: { id: sessao.usuarioId } });
    if (!usuario || !usuario.ativo) {
      throw new ApiError(401, "Usuário inválido.", "NAO_AUTENTICADO");
    }

    const atualConfere = await bcrypt.compare(parsed.data.senhaAtual, usuario.senhaHash);
    if (!atualConfere) {
      throw new ApiError(400, "A senha atual (ou provisória) está incorreta.", "SENHA_ATUAL_INVALIDA");
    }

    const mesmaSenha = await bcrypt.compare(parsed.data.novaSenha, usuario.senhaHash);
    if (mesmaSenha) {
      throw new ApiError(400, "A nova senha deve ser diferente da senha atual.", "SENHA_REPETIDA");
    }

    const novoHash = await bcrypt.hash(parsed.data.novaSenha, 10);

    await prisma.usuario.update({
      where: { id: usuario.id },
      data: {
        senhaHash: novoHash,
        trocarSenhaObrigatorio: false,
        senhaAlteradaEm: new Date(),
      },
    });

    // Invalida todas as sessões anteriores e emite uma nova sessão limpa
    await revogarSessoesUsuario(usuario.id);
    const novaSessaoId = await criarSessaoCookie(usuario, {
      manterConectado: false,
      dispositivo: ctx.userAgent,
      ip: ctx.ip,
    });

    await registrarAuditoria({
      clinicaId: usuario.clinicaId,
      usuarioId: usuario.id,
      operacao: "SENHA_ALTERADA",
      entidade: "Usuario",
      entidadeId: usuario.id,
      ip: ctx.ip,
      detalhes: {
        papel: usuario.papel,
        eraObrigatoria: usuario.trocarSenhaObrigatorio,
        novaSessaoId,
      },
    });

    return NextResponse.json({
      ok: true,
      redirectTo: resolverRotaInicial(usuario.papel, false),
    });
  });
}
