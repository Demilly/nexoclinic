import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import {
  ApiError,
  exigirPermissao,
  resolverUnidadeClinica,
  validarPertenceClinica,
} from "@/lib/autorizacao";
import { gerarSlugPublico, notificarPainelClinica } from "@/lib/chamadas";
import { registrarAuditoria } from "@/lib/auditoria";

const criarSchema = z.object({
  nome: z.string().trim().min(2).max(120),
  unidadeId: z.string().optional().nullable(),
  modoIdentificacao: z.enum(["PRIMEIRO_NOME_INICIAL", "SENHA"]).default("PRIMEIRO_NOME_INICIAL"),
  audioAtivo: z.boolean().default(true),
  volume: z.number().min(0).max(1).default(0.9),
  velocidadeVoz: z.number().min(0.5).max(1.5).default(1.0),
  tempoPermanenciaMinutos: z.number().int().min(5).max(180).default(30),
});

const patchSchema = z.object({
  id: z.string().min(1),
  nome: z.string().trim().min(2).max(120).optional(),
  ativo: z.boolean().optional(),
  modoIdentificacao: z.enum(["PRIMEIRO_NOME_INICIAL", "SENHA"]).optional(),
  audioAtivo: z.boolean().optional(),
  volume: z.number().min(0).max(1).optional(),
  velocidadeVoz: z.number().min(0.5).max(1.5).optional(),
  tempoPermanenciaMinutos: z.number().int().min(5).max(180).optional(),
  rotacionarSlug: z.boolean().optional(),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("chamadas:ler");
    const paineis = await prisma.painelChamadaConfig.findMany({
      where: { clinicaId: sessao.clinicaId },
      include: { unidade: { select: { id: true, nome: true } } },
      orderBy: { criadoEm: "asc" },
    });
    return NextResponse.json(paineis);
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("chamadas:configurar");
    const body = await req.json();
    const parsed = criarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const unidadeId = await resolverUnidadeClinica(sessao, parsed.data.unidadeId);
    const criado = await prisma.painelChamadaConfig.create({
      data: {
        clinicaId: sessao.clinicaId,
        unidadeId,
        nome: parsed.data.nome,
        slugPublico: gerarSlugPublico(),
        modoIdentificacao: parsed.data.modoIdentificacao,
        audioAtivo: parsed.data.audioAtivo,
        volume: parsed.data.volume,
        velocidadeVoz: parsed.data.velocidadeVoz,
        tempoPermanenciaMinutos: parsed.data.tempoPermanenciaMinutos,
      },
      include: { unidade: { select: { id: true, nome: true } } },
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "PAINEL_CHAMADA_CRIAR",
      entidade: "PainelChamadaConfig",
      entidadeId: criado.id,
      ip: ctx.ip,
    });

    return NextResponse.json(criado, { status: 201 });
  });
}

export async function PATCH(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("chamadas:configurar");
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Dados inválidos.", "VALIDACAO");

    const atual = await prisma.painelChamadaConfig.findFirst({
      where: { id: parsed.data.id, clinicaId: sessao.clinicaId },
    });
    if (!atual) throw new ApiError(404, "Painel não encontrado.", "RECURSO_NAO_ENCONTRADO");
    await validarPertenceClinica(sessao.clinicaId, { unidadeId: atual.unidadeId });

    const atualizado = await prisma.painelChamadaConfig.update({
      where: { id: atual.id },
      data: {
        ...(parsed.data.nome !== undefined ? { nome: parsed.data.nome } : {}),
        ...(parsed.data.ativo !== undefined ? { ativo: parsed.data.ativo } : {}),
        ...(parsed.data.modoIdentificacao !== undefined ? { modoIdentificacao: parsed.data.modoIdentificacao } : {}),
        ...(parsed.data.audioAtivo !== undefined ? { audioAtivo: parsed.data.audioAtivo } : {}),
        ...(parsed.data.volume !== undefined ? { volume: parsed.data.volume } : {}),
        ...(parsed.data.velocidadeVoz !== undefined ? { velocidadeVoz: parsed.data.velocidadeVoz } : {}),
        ...(parsed.data.tempoPermanenciaMinutos !== undefined
          ? { tempoPermanenciaMinutos: parsed.data.tempoPermanenciaMinutos }
          : {}),
        ...(parsed.data.rotacionarSlug ? { slugPublico: gerarSlugPublico() } : {}),
      },
      include: { unidade: { select: { id: true, nome: true } } },
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId: atual.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: parsed.data.rotacionarSlug ? "PAINEL_CHAMADA_REVOGAR_URL" : "PAINEL_CHAMADA_ALTERAR",
      entidade: "PainelChamadaConfig",
      entidadeId: atual.id,
      ip: ctx.ip,
    });

    notificarPainelClinica(sessao.clinicaId);
    return NextResponse.json(atualizado);
  });
}
