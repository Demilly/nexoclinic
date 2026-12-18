import crypto from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirSuperAdmin } from "@/lib/autorizacao";
import { revogarSessoesUsuario } from "@/lib/auth";
import { registrarAuditoria } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const acaoUsuarioSchema = z.object({
  acao: z.enum(["EDITAR", "SUSPENDER", "REATIVAR", "REVOGAR_SESSOES", "REENVIAR_CONVITE"]),
  nome: z.string().trim().min(2).optional(),
  papel: z.enum(["GESTOR", "PROFISSIONAL", "RECEPCAO", "FINANCEIRO"]).optional(),
});

function gerarSenhaSegura(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(10);
  let s = "Nx";
  for (let i = 0; i < 10; i++) s += chars[bytes[i] % chars.length];
  return `${s}5`;
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirSuperAdmin();
    const { id } = await params;

    const alvo = await prisma.usuario.findUnique({ where: { id } });
    if (!alvo) {
      throw new ApiError(404, "Usuário não encontrado.", "RECURSO_NAO_ENCONTRADO");
    }

    const body = await req.json();
    const parsed = acaoUsuarioSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const { acao } = parsed.data;

    if (alvo.id === sessao.usuarioId && acao === "SUSPENDER") {
      throw new ApiError(400, "Você não pode suspender a própria conta SUPER_ADMIN.", "OPERACAO_INVALIDA");
    }

    if (acao === "SUSPENDER") {
      const atualizado = await prisma.usuario.update({
        where: { id },
        data: { ativo: false },
        select: { id: true, nome: true, email: true, papel: true, ativo: true },
      });
      await revogarSessoesUsuario(id);
      await registrarAuditoria({
        clinicaId: alvo.clinicaId,
        usuarioId: sessao.usuarioId,
        operacao: "USUARIO_SUSPENSO",
        entidade: "Usuario",
        entidadeId: id,
        ip: ctx.ip,
        detalhes: { email: alvo.email },
      });
      return NextResponse.json(atualizado);
    }

    if (acao === "REATIVAR") {
      const atualizado = await prisma.usuario.update({
        where: { id },
        data: { ativo: true },
        select: { id: true, nome: true, email: true, papel: true, ativo: true },
      });
      await registrarAuditoria({
        clinicaId: alvo.clinicaId,
        usuarioId: sessao.usuarioId,
        operacao: "USUARIO_REATIVADO",
        entidade: "Usuario",
        entidadeId: id,
        ip: ctx.ip,
        detalhes: { email: alvo.email },
      });
      return NextResponse.json(atualizado);
    }

    if (acao === "REVOGAR_SESSOES") {
      await revogarSessoesUsuario(id, alvo.id === sessao.usuarioId ? sessao.sessaoId : undefined);
      await registrarAuditoria({
        clinicaId: alvo.clinicaId,
        usuarioId: sessao.usuarioId,
        operacao: "SESSAO_REVOGADA",
        entidade: "Usuario",
        entidadeId: id,
        ip: ctx.ip,
        detalhes: { email: alvo.email, escopo: "todas_sessoes_usuario" },
      });
      return NextResponse.json({ ok: true });
    }

    if (acao === "REENVIAR_CONVITE") {
      if (alvo.papel === "SUPER_ADMIN") {
        throw new ApiError(400, "Use o comando CLI admin:reset-password para SUPER_ADMIN.", "OPERACAO_INVALIDA");
      }
      const senhaTemporaria = gerarSenhaSegura();
      const senhaHash = await bcrypt.hash(senhaTemporaria, 10);
      await prisma.usuario.update({
        where: { id },
        data: {
          senhaHash,
          trocarSenhaObrigatorio: true,
          conviteEnviadoEm: new Date(),
        },
      });
      await revogarSessoesUsuario(id);
      await registrarAuditoria({
        clinicaId: alvo.clinicaId,
        usuarioId: sessao.usuarioId,
        operacao: "CONVITE_REENVIADO",
        entidade: "Usuario",
        entidadeId: id,
        ip: ctx.ip,
        detalhes: { email: alvo.email },
      });
      return NextResponse.json({ ok: true, senhaTemporariaGerada: senhaTemporaria });
    }

    // EDITAR
    if (alvo.papel === "SUPER_ADMIN" && parsed.data.papel) {
      throw new ApiError(400, "Não é permitido alterar o papel do SUPER_ADMIN por esta rota.", "OPERACAO_INVALIDA");
    }

    const atualizado = await prisma.usuario.update({
      where: { id },
      data: {
        ...(parsed.data.nome ? { nome: parsed.data.nome } : {}),
        ...(parsed.data.papel && alvo.papel !== "SUPER_ADMIN" ? { papel: parsed.data.papel } : {}),
      },
      select: { id: true, nome: true, email: true, papel: true, ativo: true },
    });

    await registrarAuditoria({
      clinicaId: alvo.clinicaId,
      usuarioId: sessao.usuarioId,
      operacao: "USUARIO_ATUALIZADO_PLATAFORMA",
      entidade: "Usuario",
      entidadeId: id,
      ip: ctx.ip,
      detalhes: {
        antes: { nome: alvo.nome, papel: alvo.papel },
        depois: { nome: atualizado.nome, papel: atualizado.papel },
      },
    });

    return NextResponse.json(atualizado);
  });
}
