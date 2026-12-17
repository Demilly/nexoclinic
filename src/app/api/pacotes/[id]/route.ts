import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

export async function PATCH(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  const atual = await prisma.pacote.findFirst({ where: { id, clinicaId: sessao.clinicaId } });
  if (!atual) return NextResponse.json({ erro: "Pacote não encontrado" }, { status: 404 });

  if (atual.sessoesRealizadas >= atual.sessoesContratadas) {
    return NextResponse.json({ erro: "Todas as sessões já foram realizadas" }, { status: 400 });
  }

  const realizadas = atual.sessoesRealizadas + 1;
  const atualizado = await prisma.pacote.update({
    where: { id },
    data: {
      sessoesRealizadas: realizadas,
      status: realizadas >= atual.sessoesContratadas ? "CONCLUIDO" : "ATIVO",
    },
    include: {
      paciente: { select: { id: true, nome: true } },
      profissional: { select: { id: true, nome: true } },
    },
  });

  return NextResponse.json(atualizado);
}
