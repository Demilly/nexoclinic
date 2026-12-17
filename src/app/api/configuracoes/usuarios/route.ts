import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import {
  ApiError,
  exigirPermissao,
  resolverUnidadeClinica,
  validarPertenceClinica,
} from "@/lib/autorizacao";
import { revogarSessoesUsuario } from "@/lib/auth";
import { registrarAuditoria } from "@/lib/auditoria";

const criarSchema = z.object({
  nome: z.string().trim().min(2).max(140),
  email: z.string().trim().email("E-mail inválido"),
  senha: z.string().min(8, "A senha deve ter ao menos 8 caracteres").max(128),
  papel: z.enum(["GESTOR", "PROFISSIONAL", "RECEPCAO", "FINANCEIRO"]),
  profissionalId: z.string().optional().nullable(),
});

const patchSchema = z.object({
  usuarioId: z.string().min(1),
  papel: z.enum(["GESTOR", "PROFISSIONAL", "RECEPCAO", "FINANCEIRO"]).optional(),
  profissionalId: z.string().optional().nullable(),
  ativo: z.boolean().optional(),
});

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("usuarios:gerenciar");
    const body = await req.json();
    const parsed = criarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const profId = parsed.data.profissionalId?.trim() || null;
    if (parsed.data.papel === "PROFISSIONAL" && !profId) {
      throw new ApiError(
        400,
        "Usuários com papel PROFISSIONAL exigem vínculo obrigatório com um profissional da clínica.",
        "PROFISSIONAL_OBRIGATORIO"
      );
    }
    if (profId) {
      await validarPertenceClinica(sessao.clinicaId, { profissionalId: profId });
    }

    const unidadeId = await resolverUnidadeClinica(sessao);
    const senhaHash = await bcrypt.hash(parsed.data.senha, 12);

    const criado = await prisma.usuario.create({
      data: {
        clinicaId: sessao.clinicaId,
        unidadePadraoId: unidadeId,
        profissionalId: parsed.data.papel === "PROFISSIONAL" ? profId : null,
        nome: parsed.data.nome,
        email: parsed.data.email.toLowerCase(),
        senhaHash,
        papel: parsed.data.papel,
      },
      select: { id: true, nome: true, email: true, papel: true, profissionalId: true, ativo: true, criadoEm: true },
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "USUARIO_CRIAR",
      entidade: "Usuario",
      entidadeId: criado.id,
      ip: ctx.ip,
      detalhes: { papel: criado.papel },
    });

    return NextResponse.json(criado, { status: 201 });
  });
}

export async function PATCH(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("usuarios:gerenciar");
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Dados inválidos.", "VALIDACAO");

    if (parsed.data.usuarioId === sessao.usuarioId) {
      throw new ApiError(
        400,
        "Não é permitido alterar o próprio papel ou desativar a própria conta.",
        "AUTO_ALTERACAO_BLOQUEADA"
      );
    }

    const alvo = await prisma.usuario.findFirst({
      where: { id: parsed.data.usuarioId, clinicaId: sessao.clinicaId },
      select: { id: true, papel: true, profissionalId: true },
    });
    if (!alvo) throw new ApiError(404, "Usuário não encontrado.", "RECURSO_NAO_ENCONTRADO");

    const papelFinal = parsed.data.papel ?? alvo.papel;
    const profFinal =
      parsed.data.profissionalId !== undefined
        ? parsed.data.profissionalId?.trim() || null
        : alvo.profissionalId;

    if (papelFinal === "PROFISSIONAL" && !profFinal) {
      throw new ApiError(
        400,
        "Usuários com papel PROFISSIONAL exigem vínculo obrigatório com um profissional da clínica.",
        "PROFISSIONAL_OBRIGATORIO"
      );
    }
    if (profFinal) {
      await validarPertenceClinica(sessao.clinicaId, { profissionalId: profFinal });
    }

    const atualizado = await prisma.usuario.update({
      where: { id: alvo.id },
      data: {
        ...(parsed.data.papel !== undefined ? { papel: parsed.data.papel } : {}),
        ...(parsed.data.profissionalId !== undefined || parsed.data.papel !== undefined
          ? { profissionalId: papelFinal === "PROFISSIONAL" ? profFinal : null }
          : {}),
        ...(parsed.data.ativo !== undefined ? { ativo: parsed.data.ativo } : {}),
      },
      select: { id: true, nome: true, email: true, papel: true, profissionalId: true, ativo: true, criadoEm: true },
    });

    if (parsed.data.ativo === false || parsed.data.papel !== undefined || parsed.data.profissionalId !== undefined) {
      await revogarSessoesUsuario(alvo.id);
    }

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId: sessao.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "USUARIO_ALTERAR",
      entidade: "Usuario",
      entidadeId: alvo.id,
      ip: ctx.ip,
      detalhes: { papel: atualizado.papel, ativo: atualizado.ativo },
    });

    return NextResponse.json(atualizado);
  });
}
