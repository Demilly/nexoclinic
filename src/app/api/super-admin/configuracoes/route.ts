import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirSuperAdmin } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const configSchema = z.object({
  nomePlataforma: z.string().trim().min(2).max(120).optional(),
  suporteEmail: z.string().trim().email().optional().or(z.literal("")).nullable(),
  suporteWhatsapp: z.string().trim().max(30).optional().nullable(),
  politicaSenhaMinima: z.coerce.number().int().min(8).max(32).optional(),
  permitirAutoCadastro: z.boolean().optional(),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    await exigirSuperAdmin();
    const cfg = await prisma.configuracaoPlataforma.upsert({
      where: { id: "global" },
      update: {},
      create: { id: "global" },
    });
    return NextResponse.json(cfg);
  });
}

export async function PATCH(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirSuperAdmin();
    const body = await req.json();
    const parsed = configSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const cfg = await prisma.configuracaoPlataforma.upsert({
      where: { id: "global" },
      update: {
        ...(parsed.data.nomePlataforma !== undefined ? { nomePlataforma: parsed.data.nomePlataforma } : {}),
        ...(parsed.data.suporteEmail !== undefined
          ? { suporteEmail: parsed.data.suporteEmail ? parsed.data.suporteEmail.toLowerCase() : null }
          : {}),
        ...(parsed.data.suporteWhatsapp !== undefined ? { suporteWhatsapp: parsed.data.suporteWhatsapp } : {}),
        ...(parsed.data.politicaSenhaMinima !== undefined
          ? { politicaSenhaMinima: parsed.data.politicaSenhaMinima }
          : {}),
        ...(parsed.data.permitirAutoCadastro !== undefined
          ? { permitirAutoCadastro: parsed.data.permitirAutoCadastro }
          : {}),
      },
      create: {
        id: "global",
        nomePlataforma: parsed.data.nomePlataforma ?? "NexoClínica",
      },
    });

    await registrarAuditoria({
      clinicaId: null,
      usuarioId: sessao.usuarioId,
      operacao: "CONFIG_PLATAFORMA_ATUALIZADA",
      entidade: "ConfiguracaoPlataforma",
      entidadeId: "global",
      ip: ctx.ip,
      detalhes: {
        nomePlataforma: cfg.nomePlataforma,
        politicaSenhaMinima: cfg.politicaSenhaMinima,
        permitirAutoCadastro: cfg.permitirAutoCadastro,
      },
    });

    return NextResponse.json(cfg);
  });
}
