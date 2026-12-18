import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirSuperAdmin } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const revogarSchema = z.object({
  sessaoId: z.string().min(1),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessaoAtual = await exigirSuperAdmin();
    const sessoesAtivas = await prisma.sessao.findMany({
      where: { revogadaEm: null, expiraEm: { gt: new Date() } },
      orderBy: { ultimoAcessoEm: "desc" },
      take: 60,
      include: {
        usuario: { select: { id: true, nome: true, email: true, papel: true } },
        clinica: { select: { id: true, nome: true } },
      },
    });

    return NextResponse.json({
      sessaoAtualId: sessaoAtual.sessaoId,
      sessoesAtivas,
    });
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessaoAtual = await exigirSuperAdmin();
    const body = await req.json();
    const parsed = revogarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, "Sessão inválida.", "VALIDACAO");
    }

    const alvo = await prisma.sessao.findUnique({ where: { id: parsed.data.sessaoId } });
    if (!alvo) {
      throw new ApiError(404, "Sessão não encontrada.", "RECURSO_NAO_ENCONTRADO");
    }

    await prisma.sessao.updateMany({
      where: { id: alvo.id, revogadaEm: null },
      data: { revogadaEm: new Date() },
    });

    await registrarAuditoria({
      clinicaId: alvo.clinicaId,
      usuarioId: sessaoAtual.usuarioId,
      operacao: "SESSAO_REVOGADA",
      entidade: "Sessao",
      entidadeId: alvo.id,
      ip: ctx.ip,
      detalhes: { usuarioAlvoId: alvo.usuarioId },
    });

    return NextResponse.json({ ok: true });
  });
}
