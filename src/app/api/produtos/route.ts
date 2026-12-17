import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao, resolverUnidadeClinica } from "@/lib/autorizacao";

const criarSchema = z.object({
  nome: z.string().trim().min(2, "Nome obrigatório").max(160),
  categoria: z.string().trim().min(2, "Categoria obrigatória").max(80),
  estoqueAtual: z.number().int().min(0),
  estoqueMinimo: z.number().int().min(0),
  custoCentavos: z.number().int().min(0),
  precoVendaCentavos: z.number().int().min(0),
  usoInterno: z.boolean().default(false),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("produtos:ler");
    const produtos = await prisma.produto.findMany({
      where: { clinicaId: sessao.clinicaId, ativo: true },
      orderBy: { nome: "asc" },
    });
    return NextResponse.json(produtos);
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("produtos:escrever");
    const body = await req.json();
    const parsed = criarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const unidadeId = await resolverUnidadeClinica(sessao);
    const criado = await prisma.produto.create({
      data: {
        clinicaId: sessao.clinicaId,
        unidadeId,
        ...parsed.data,
      },
    });

    return NextResponse.json(criado, { status: 201 });
  });
}
