import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { temPermissao } from "@/lib/autorizacao";
import { AgendaClient } from "@/components/agenda/AgendaClient";

export default async function AgendaPage() {
  const sessao = await obterSessaoObrigatoria();
  if (!temPermissao(sessao.papel, "agenda:ler")) redirect("/");

  const isProf = sessao.papel === "PROFISSIONAL";
  const profId = isProf ? sessao.profissionalId : null;
  const profSemVinculo = isProf && !profId;

  const [clinica, agendamentos, pacientes, profissionais, salas] = await Promise.all([
    prisma.clinica.findUnique({
      where: { id: sessao.clinicaId },
      select: { horarioAbertura: true, horarioFechamento: true },
    }),
    profSemVinculo
      ? Promise.resolve([])
      : prisma.agendamento.findMany({
          where: {
            clinicaId: sessao.clinicaId,
            ...(profId ? { profissionalId: profId } : {}),
          },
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
      horarioAbertura={clinica?.horarioAbertura ?? "07:00"}
      horarioFechamento={clinica?.horarioFechamento ?? "20:00"}
    />
  );
}
