import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";

const patchSchema = z.object({
  titulo: z.string().trim().min(2).max(160).optional(),
  dadosClinicos: z.record(z.string(), z.unknown()).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("prontuarios:escrever");
    const { id } = await params;

    const atual = await prisma.prontuarioRegistro.findFirst({
      where: { id, clinicaId: sessao.clinicaId, excluidoEm: null },
      select: { id: true, profissionalId: true },
    });
    if (!atual) throw new ApiError(404, "Registro clínico não encontrado.", "RECURSO_NAO_ENCONTRADO");
    if (sessao.papel === "PROFISSIONAL" && sessao.profissionalId && atual.profissionalId !== sessao.profissionalId) {
      throw new ApiError(403, "Você só pode editar registros clínicos de sua autoria.", "ACESSO_NEGADO");
    }

    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Dados inválidos.", "VALIDACAO");

    const atualizado = await prisma.prontuarioRegistro.update({
      where: { id },
      data: {
        ...(parsed.data.titulo ? { titulo: parsed.data.titulo } : {}),
        ...(parsed.data.dadosClinicos ? { dadosClinicos: parsed.data.dadosClinicos as object } : {}),
      },
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId: sessao.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "PRONTUARIO_ALTERAR",
      entidade: "ProntuarioRegistro",
      entidadeId: id,
      ip: ctx.ip,
    });

    return NextResponse.json(atualizado);
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("prontuarios:escrever");
    const { id } = await params;

    const atual = await prisma.prontuarioRegistro.findFirst({
      where: { id, clinicaId: sessao.clinicaId, excluidoEm: null },
      select: { id: true, profissionalId: true },
    });
    if (!atual) throw new ApiError(404, "Registro clínico não encontrado.", "RECURSO_NAO_ENCONTRADO");
    if (sessao.papel !== "GESTOR" && sessao.profissionalId !== atual.profissionalId) {
      throw new ApiError(403, "Sem permissão para excluir este registro clínico.", "ACESSO_NEGADO");
    }

    await prisma.prontuarioRegistro.update({
      where: { id },
      data: { excluidoEm: new Date() },
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId: sessao.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "PRONTUARIO_EXCLUIR_LOGICO",
      entidade: "ProntuarioRegistro",
      entidadeId: id,
      ip: ctx.ip,
    });

    return NextResponse.json({ ok: true });
  });
}
