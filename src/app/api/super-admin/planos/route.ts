import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirSuperAdmin } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const editarPlanoSchema = z.object({
  id: z.string().min(1),
  nome: z.string().trim().min(2).optional(),
  descricao: z.string().trim().max(400).optional().nullable(),
  valorMensalCentavos: z.coerce.number().int().min(0).optional(),
  limiteUsuariosPadrao: z.coerce.number().int().min(1).max(5000).optional(),
  limiteUnidadesPadrao: z.coerce.number().int().min(1).max(500).optional(),
  ativo: z.boolean().optional(),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    await exigirSuperAdmin();
    const [planos, contagem] = await Promise.all([
      prisma.planoPlataforma.findMany({ orderBy: { valorMensalCentavos: "asc" } }),
      prisma.clinica.groupBy({ by: ["planoCodigo"], _count: { _all: true } }),
    ]);
    const mapa = new Map(contagem.map((c) => [c.planoCodigo, c._count._all]));
    return NextResponse.json(
      planos.map((p) => ({
        ...p,
        clinicasVinculadas: mapa.get(p.codigo) ?? 0,
      }))
    );
  });
}

export async function PATCH(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirSuperAdmin();
    const body = await req.json();
    const parsed = editarPlanoSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const atual = await prisma.planoPlataforma.findUnique({ where: { id: parsed.data.id } });
    if (!atual) {
      throw new ApiError(404, "Plano não encontrado.", "RECURSO_NAO_ENCONTRADO");
    }

    const atualizado = await prisma.planoPlataforma.update({
      where: { id: atual.id },
      data: {
        ...(parsed.data.nome !== undefined ? { nome: parsed.data.nome } : {}),
        ...(parsed.data.descricao !== undefined ? { descricao: parsed.data.descricao } : {}),
        ...(parsed.data.valorMensalCentavos !== undefined
          ? { valorMensalCentavos: parsed.data.valorMensalCentavos }
          : {}),
        ...(parsed.data.limiteUsuariosPadrao !== undefined
          ? { limiteUsuariosPadrao: parsed.data.limiteUsuariosPadrao }
          : {}),
        ...(parsed.data.limiteUnidadesPadrao !== undefined
          ? { limiteUnidadesPadrao: parsed.data.limiteUnidadesPadrao }
          : {}),
        ...(parsed.data.ativo !== undefined ? { ativo: parsed.data.ativo } : {}),
      },
    });

    await registrarAuditoria({
      clinicaId: null,
      usuarioId: sessao.usuarioId,
      operacao: "PLANO_ALTERADO",
      entidade: "PlanoPlataforma",
      entidadeId: atualizado.id,
      ip: ctx.ip,
      detalhes: {
        codigo: atualizado.codigo,
        antes: { valorMensalCentavos: atual.valorMensalCentavos, limiteUsuariosPadrao: atual.limiteUsuariosPadrao },
        depois: {
          valorMensalCentavos: atualizado.valorMensalCentavos,
          limiteUsuariosPadrao: atualizado.limiteUsuariosPadrao,
        },
      },
    });

    return NextResponse.json(atualizado);
  });
}
