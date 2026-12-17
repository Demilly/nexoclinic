import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { temPermissao } from "@/lib/autorizacao";
import { AtendimentosClient } from "@/components/atendimentos/AtendimentosClient";

export default async function AtendimentosPage() {
  const sessao = await obterSessaoObrigatoria();
  if (!temPermissao(sessao.papel, "atendimentos:operar")) redirect("/");

  const isProf = sessao.papel === "PROFISSIONAL";
  const profId = isProf ? sessao.profissionalId : null;
  const profSemVinculo = isProf && !profId;

  const agendamentos = profSemVinculo
    ? []
    : await prisma.agendamento.findMany({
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
      });

  const serializados = agendamentos.map((a) => ({
    ...a,
    dataHoraInicio: a.dataHoraInicio.toISOString(),
    dataHoraFim: a.dataHoraFim.toISOString(),
  }));

  return <AtendimentosClient iniciais={serializados} />;
}
