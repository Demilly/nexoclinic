import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const atualizarSchema = z.object({
  nome: z.string().min(2).optional(),
  cpf: z.string().optional().nullable(),
  telefone: z.string().optional().nullable(),
  email: z.string().email().optional().or(z.literal("")).nullable(),
  tratamentoResumo: z.string().optional().nullable(),
  profissionalPrincipalId: z.string().optional().nullable(),
  situacao: z.enum(["EM_TRATAMENTO", "ATIVO", "ALTA", "INATIVO"]).optional(),
  observacoes: z.string().optional().nullable(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  const existente = await prisma.paciente.findFirst({ where: { id, clinicaId: sessao.clinicaId } });
  if (!existente) return NextResponse.json({ erro: "Paciente não encontrado" }, { status: 404 });

  const body = await req.json();
  const parsed = atualizarSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ erro: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }

  const atualizado = await prisma.paciente.update({
    where: { id },
    data: {
      ...parsed.data,
      email: parsed.data.email === "" ? null : parsed.data.email,
      profissionalPrincipalId: parsed.data.profissionalPrincipalId === "" ? null : parsed.data.profissionalPrincipalId,
    },
    include: {
      profissionalPrincipal: { select: { id: true, nome: true } },
      pacotes: { where: { status: "ATIVO" }, select: { sessoesContratadas: true, sessoesRealizadas: true }, take: 1 },
    },
  });

  return NextResponse.json(atualizado);
}
