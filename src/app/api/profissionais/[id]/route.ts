import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const patchSchema = z.object({
  disponivelAgendamento: z.boolean().optional(),
  comissaoPercentual: z.number().int().min(0).max(100).optional(),
  horariosJson: z.record(z.record(z.boolean())).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  const existente = await prisma.profissional.findFirst({ where: { id, clinicaId: sessao.clinicaId } });
  if (!existente) return NextResponse.json({ erro: "Profissional não encontrado" }, { status: 404 });

  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ erro: "Dados inválidos" }, { status: 400 });
  }

  const atualizado = await prisma.profissional.update({
    where: { id },
    data: parsed.data,
    include: {
      unidade: { select: { nome: true } },
      _count: { select: { agendamentos: true } },
    },
  });

  return NextResponse.json(atualizado);
}
