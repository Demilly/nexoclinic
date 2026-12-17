import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";

const patchClinicaSchema = z.object({
  nome: z.string().trim().min(2).max(160).optional(),
  cnpj: z.string().trim().max(24).optional().nullable(),
  telefone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email("E-mail inválido").optional().or(z.literal("")).nullable(),
  horarioAbertura: z.string().regex(/^\d{2}:\d{2}$/, "Use formato HH:MM").optional(),
  horarioFechamento: z.string().regex(/^\d{2}:\d{2}$/, "Use formato HH:MM").optional(),
  permiteEstoqueNegativo: z.boolean().optional(),
  formasPagamentoAtivas: z.array(z.string()).min(1).optional(),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("configuracoes:ler");

    const [clinica, unidades, usuarios, servicos, credenciais] = await Promise.all([
      prisma.clinica.findUnique({ where: { id: sessao.clinicaId } }),
      prisma.unidade.findMany({
        where: { clinicaId: sessao.clinicaId },
        include: { salas: { orderBy: { nome: "asc" } } },
        orderBy: { nome: "asc" },
      }),
      prisma.usuario.findMany({
        where: { clinicaId: sessao.clinicaId },
        select: { id: true, nome: true, email: true, papel: true, ativo: true, criadoEm: true },
        orderBy: { nome: "asc" },
      }),
      prisma.tratamentoServico.findMany({
        where: { clinicaId: sessao.clinicaId },
        orderBy: { nome: "asc" },
      }),
      prisma.credencialFiscal.findMany({
        where: { clinicaId: sessao.clinicaId },
        select: { id: true, ambiente: true, apiUrl: true, apiKeyMascara: true, ativo: true, atualizadoEm: true },
      }),
    ]);

    return NextResponse.json({ clinica, unidades, usuarios, servicos, credenciais });
  });
}

export async function PATCH(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("configuracoes:escrever");
    const body = await req.json();
    const parsed = patchClinicaSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const atualizada = await prisma.clinica.update({
      where: { id: sessao.clinicaId },
      data: {
        ...(parsed.data.nome !== undefined ? { nome: parsed.data.nome } : {}),
        ...(parsed.data.cnpj !== undefined ? { cnpj: parsed.data.cnpj || null } : {}),
        ...(parsed.data.telefone !== undefined ? { telefone: parsed.data.telefone || null } : {}),
        ...(parsed.data.email !== undefined ? { email: parsed.data.email || null } : {}),
        ...(parsed.data.horarioAbertura !== undefined ? { horarioAbertura: parsed.data.horarioAbertura } : {}),
        ...(parsed.data.horarioFechamento !== undefined ? { horarioFechamento: parsed.data.horarioFechamento } : {}),
        ...(parsed.data.permiteEstoqueNegativo !== undefined
          ? { permiteEstoqueNegativo: parsed.data.permiteEstoqueNegativo }
          : {}),
        ...(parsed.data.formasPagamentoAtivas !== undefined
          ? { formasPagamentoAtivas: parsed.data.formasPagamentoAtivas }
          : {}),
      },
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId: sessao.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "CONFIG_CLINICA_ALTERAR",
      entidade: "Clinica",
      entidadeId: sessao.clinicaId,
      ip: ctx.ip,
    });

    return NextResponse.json(atualizada);
  });
}
