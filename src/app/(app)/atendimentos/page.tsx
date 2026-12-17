import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { AtendimentosClient } from "@/components/atendimentos/AtendimentosClient";

export default async function AtendimentosPage() {
  const sessao = await obterSessaoObrigatoria();

  const agendamentos = await prisma.agendamento.findMany({
    where: { clinicaId: sessao.clinicaId },
    include: {
      paciente: { select: { id: true, nome: true } },
      profissional: { select: { id: true, nome: true } },
      sala: { select: { id: true, nome: true } },
    },
    orderBy: { dataHoraInicio: "asc" },
  });

  const serializados = agendamentos.map((a) => ({
    ...a,
    dataHoraInicio: a.dataHoraInicio.toISOString(),
    dataHoraFim: a.dataHoraFim.toISOString(),
  }));

  return <AtendimentosClient iniciais={serializados} />;
}
