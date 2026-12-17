import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const criarPacienteSchema = z.object({
  nome: z.string().min(2, "Nome obrigatório"),
  cpf: z.string().optional().nullable(),
  telefone: z.string().optional().nullable(),
  email: z.string().email("E-mail inválido").optional().or(z.literal("")).nullable(),
  tratamentoResumo: z.string().optional().nullable(),
  profissionalPrincipalId: z.string().optional().nullable(),
  situacao: z.enum(["EM_TRATAMENTO", "ATIVO", "ALTA", "INATIVO"]).optional(),
  observacoes: z.string().optional().nullable(),
});

export async function GET(req: Request) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const situacao = searchParams.get("situacao") ?? "";

  const pacientes = await prisma.paciente.findMany({
    where: {
      clinicaId: sessao.clinicaId,
      ...(situacao && situacao !== "TODOS" ? { situacao: situacao as "EM_TRATAMENTO" | "ATIVO" | "ALTA" | "INATIVO" } : {}),
      ...(q
        ? {
            OR: [
              { nome: { contains: q, mode: "insensitive" } },
              { cpf: { contains: q, mode: "insensitive" } },
              { telefone: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      profissionalPrincipal: { select: { id: true, nome: true } },
      pacotes: {
        where: { status: "ATIVO" },
        select: { sessoesContratadas: true, sessoesRealizadas: true },
        take: 1,
      },
    },
    orderBy: { nome: "asc" },
  });

  return NextResponse.json(pacientes);
}

export async function POST(req: Request) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const body = await req.json();
  const parsed = criarPacienteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ erro: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }

  let unidadeId = sessao.unidadeId;
  if (!unidadeId) {
    const u = await prisma.unidade.findFirst({ where: { clinicaId: sessao.clinicaId }, select: { id: true } });
    unidadeId = u?.id ?? null;
  }
  if (!unidadeId) return NextResponse.json({ erro: "Unidade não encontrada" }, { status: 400 });

  const criado = await prisma.paciente.create({
    data: {
      clinicaId: sessao.clinicaId,
      unidadeId,
      nome: parsed.data.nome.trim(),
      cpf: parsed.data.cpf?.trim() || null,
      telefone: parsed.data.telefone?.trim() || null,
      email: parsed.data.email?.trim() || null,
      tratamentoResumo: parsed.data.tratamentoResumo?.trim() || null,
      profissionalPrincipalId: parsed.data.profissionalPrincipalId || null,
      situacao: parsed.data.situacao ?? "ATIVO",
      observacoes: parsed.data.observacoes?.trim() || null,
    },
    include: {
      profissionalPrincipal: { select: { id: true, nome: true } },
      pacotes: { where: { status: "ATIVO" }, select: { sessoesContratadas: true, sessoesRealizadas: true }, take: 1 },
    },
  });

  return NextResponse.json(criado, { status: 201 });
}
