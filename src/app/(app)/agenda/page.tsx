import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { AgendaClient } from "@/components/agenda/AgendaClient";

export default async function AgendaPage() {
  const sessao = await obterSessaoObrigatoria();

  const [agendamentos, pacientes, profissionais, salas] = await Promise.all([
    prisma.agendamento.findMany({
      where: { clinicaId: sessao.clinicaId },
      include: {
        paciente: { select: { id: true, nome: true } },
        profissional: { select: { id: true, nome: true } },
        sala: { select: { id: true, nome: true } },
      },
      orderBy: { dataHoraInicio: "asc" },
    }),
    prisma.paciente.findMany({
      where: { clinicaId: sessao.clinicaId, situacao: { not: "INATIVO" } },
      select: { id: true, nome: true },
      orderBy: { nome: "asc" },
    }),
    prisma.profissional.findMany({
      where: { clinicaId: sessao.clinicaId, ativo: true },
      select: { id: true, nome: true },
      orderBy: { nome: "asc" },
    }),
    prisma.sala.findMany({
      where: { unidade: { clinicaId: sessao.clinicaId }, ativo: true },
      select: { id: true, nome: true },
      orderBy: { nome: "asc" },
    }),
  ]);

  const serializados = agendamentos.map((a) => ({
    ...a,
    dataHoraInicio: a.dataHoraInicio.toISOString(),
    dataHoraFim: a.dataHoraFim.toISOString(),
  }));

  return (
    <AgendaClient
      iniciais={serializados}
      pacientes={pacientes}
      profissionais={profissionais}
      salas={salas}
    />
  );
}
