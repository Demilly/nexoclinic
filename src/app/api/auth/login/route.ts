import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { criarSessaoCookie, resolverRotaInicial } from "@/lib/auth";
import { ApiError } from "@/lib/autorizacao";
import { comSegurancaApi } from "@/lib/api-handler";
import { verificarRateLimit } from "@/lib/rate-limit";
import { registrarAuditoria } from "@/lib/auditoria";

const loginSchema = z.object({
  email: z.string().email("Informe um e-mail válido"),
  senha: z.string().min(6, "A senha deve ter ao menos 6 caracteres"),
  manterConectado: z.boolean().optional(),
});

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const email = parsed.data.email.trim().toLowerCase();
    const chaveRate = `login:${ctx.ip ?? "local"}:${email}`;
    await verificarRateLimit(chaveRate, 10, 300);

    const usuario = await prisma.usuario.findUnique({
      where: { email },
      include: {
        clinica: {
          select: { id: true, ativo: true, situacao: true },
        },
      },
    });
    if (!usuario || !usuario.ativo) {
      throw new ApiError(401, "E-mail ou senha inválidos.", "CREDENCIAIS_INVALIDAS");
    }

    const valida = await bcrypt.compare(parsed.data.senha, usuario.senhaHash);
    if (!valida) {
      await registrarAuditoria({
        clinicaId: usuario.clinicaId,
        usuarioId: usuario.id,
        operacao: usuario.papel === "SUPER_ADMIN" ? "LOGIN_ADMINISTRATIVO" : "LOGIN_FALHA",
        entidade: "Usuario",
        entidadeId: usuario.id,
        ip: ctx.ip,
        resultado: "NEGADO",
      });
      throw new ApiError(401, "E-mail ou senha inválidos.", "CREDENCIAIS_INVALIDAS");
    }

    if (usuario.papel !== "SUPER_ADMIN") {
      const clinicaAtiva = Boolean(
        usuario.clinica &&
          usuario.clinica.ativo &&
          usuario.clinica.situacao !== "SUSPENSA" &&
          usuario.clinica.situacao !== "CANCELADA"
      );
      if (!clinicaAtiva) {
        await registrarAuditoria({
          clinicaId: usuario.clinicaId,
          usuarioId: usuario.id,
          operacao: "LOGIN_CLINICA_SUSPENSA",
          entidade: "Usuario",
          entidadeId: usuario.id,
          ip: ctx.ip,
          resultado: "NEGADO",
        });
        throw new ApiError(
          403,
          "O acesso desta clínica está suspenso. Entre em contato com o suporte da plataforma.",
          "CLINICA_SUSPENSA"
        );
      }
    }

    const sessaoId = await criarSessaoCookie(usuario, {
      manterConectado: Boolean(parsed.data.manterConectado),
      dispositivo: ctx.userAgent,
      ip: ctx.ip,
    });

    await prisma.usuario
      .update({
        where: { id: usuario.id },
        data: { ultimoAcessoEm: new Date() },
      })
      .catch(() => undefined);

    await registrarAuditoria({
      clinicaId: usuario.clinicaId,
      unidadeId: usuario.unidadePadraoId,
      usuarioId: usuario.id,
      operacao: usuario.papel === "SUPER_ADMIN" ? "LOGIN_ADMINISTRATIVO" : "LOGIN_SUCESSO",
      entidade: "Sessao",
      entidadeId: sessaoId,
      ip: ctx.ip,
      resultado: "SUCESSO",
      detalhes: {
        papel: usuario.papel,
        trocarSenhaObrigatorio: usuario.trocarSenhaObrigatorio,
      },
    });

    return NextResponse.json({
      ok: true,
      redirectTo: resolverRotaInicial(usuario.papel, usuario.trocarSenhaObrigatorio),
    });
  });
}
