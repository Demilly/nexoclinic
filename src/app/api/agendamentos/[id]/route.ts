import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const patchSchema = z.object({
  status: z.enum(["AGENDADO", "CONFIRMADO", "EM_ATENDIMENTO", "CONCLUIDO", "CANCELADO", "FALTA"]),
  observacoes: z.string().optional().nullable(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  const atual = await prisma.agendamento.findFirst({ where: { id, clinicaId: sessao.clinicaId } });
  if (!atual) return NextResponse.json({ erro: "Agendamento não encontrado" }, { status: 404 });

  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ erro: "Status inválido" }, { status: 400 });

  const novoStatus = parsed.data.status;
  const agora = new Date();

  const atualizado = await prisma.$transaction(async (tx) => {
    const ag = await tx.agendamento.update({
      where: { id },
      data: {
        status: novoStatus,
        ...(novoStatus === "EM_ATENDIMENTO" && !atual.checkInEm ? { checkInEm: agora } : {}),
        ...(novoStatus === "CONCLUIDO" && !atual.concluidoEm ? { concluidoEm: agora } : {}),
        ...(parsed.data.observacoes !== undefined ? { observacoes: parsed.data.observacoes } : {}),
      },
      include: {
        paciente: { select: { id: true, nome: true } },
        profissional: { select: { id: true, nome: true } },
        sala: { select: { id: true, nome: true } },
      },
    });

    if (novoStatus === "CONCLUIDO" && atual.status !== "CONCLUIDO" && atual.pacoteId) {
      await tx.pacote.update({
        where: { id: atual.pacoteId },
        data: { sessoesRealizadas: { increment: 1 } },
      });
    }

    return ag;
  });

  return NextResponse.json(atualizado);
}
