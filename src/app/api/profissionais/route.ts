import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const criarSchema = z.object({
  nome: z.string().min(2, "Nome obrigatório"),
  especialidade: z.string().min(2, "Especialidade obrigatória"),
  registroConselho: z.string().optional().nullable(),
  comissaoPercentual: z.number().int().min(0).max(100).default(40),
});

export async function GET() {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const lista = await prisma.profissional.findMany({
    where: { clinicaId: sessao.clinicaId },
    include: {
      unidade: { select: { nome: true } },
      _count: { select: { agendamentos: true } },
    },
    orderBy: { nome: "asc" },
  });

  return NextResponse.json(lista);
}

export async function POST(req: Request) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const body = await req.json();
  const parsed = criarSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ erro: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }

  let unidadeId = sessao.unidadeId;
  if (!unidadeId) {
    const u = await prisma.unidade.findFirst({ where: { clinicaId: sessao.clinicaId }, select: { id: true } });
    unidadeId = u?.id ?? null;
  }
  if (!unidadeId) return NextResponse.json({ erro: "Unidade não encontrada" }, { status: 400 });

  const criado = await prisma.profissional.create({
    data: {
      clinicaId: sessao.clinicaId,
      unidadeId,
      nome: parsed.data.nome.trim(),
      especialidade: parsed.data.especialidade.trim(),
      registroConselho: parsed.data.registroConselho?.trim() || null,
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
}
