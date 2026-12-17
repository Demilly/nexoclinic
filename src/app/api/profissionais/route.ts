import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao, resolverUnidadeClinica } from "@/lib/autorizacao";

const criarSchema = z.object({
  nome: z.string().trim().min(2, "Nome obrigatório").max(160),
  especialidade: z.string().trim().min(2, "Especialidade obrigatória").max(80),
  registroConselho: z.string().trim().max(60).optional().nullable(),
  comissaoPercentual: z.number().int().min(0).max(100).default(40),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("profissionais:ler");
    const lista = await prisma.profissional.findMany({
      where: { clinicaId: sessao.clinicaId },
      include: {
        unidade: { select: { nome: true } },
        _count: { select: { agendamentos: true } },
      },
      orderBy: { nome: "asc" },
    });
    return NextResponse.json(lista);
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("profissionais:escrever");
    const body = await req.json();
    const parsed = criarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const unidadeId = await resolverUnidadeClinica(sessao);
    const criado = await prisma.profissional.create({
      data: {
        clinicaId: sessao.clinicaId,
        unidadeId,
        nome: parsed.data.nome,
        especialidade: parsed.data.especialidade,
        registroConselho: parsed.data.registroConselho || null,
        comissaoPercentual: parsed.data.comissaoPercentual,
        horariosJson: {
          manha: { seg: true, ter: true, qua: true, qui: true, sex: true, sab: true },
          tarde: { seg: true, ter: true, qua: true, qui: true, sex: true, sab: false },
        },
      },
      include: {
        unidade: { select: { nome: true } },
        _count: { select: { agendamentos: true } },
      },
    });

    return NextResponse.json(criado, { status: 201 });
  });
}
