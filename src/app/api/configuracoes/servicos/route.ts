import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao } from "@/lib/autorizacao";

const criarSchema = z.object({
  nome: z.string().trim().min(2).max(140),
  especialidade: z.string().trim().min(2).max(80),
  duracaoMinutos: z.number().int().min(15).max(240).default(60),
  valorCentavos: z.number().int().min(100),
  tipo: z.enum(["SESSAO_AVULSA", "PACOTE", "AVALIACAO"]).default("SESSAO_AVULSA"),
});

export async function POST(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("configuracoes:escrever");
    const body = await req.json();
    const parsed = criarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const criado = await prisma.tratamentoServico.create({
      data: { clinicaId: sessao.clinicaId, ...parsed.data },
    });
    return NextResponse.json(criado, { status: 201 });
  });
}
