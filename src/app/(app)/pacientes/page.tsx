import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { PacientesClient } from "@/components/pacientes/PacientesClient";

export default async function PacientesPage() {
  const sessao = await obterSessaoObrigatoria();

  const [pacientes, profissionais] = await Promise.all([
    prisma.paciente.findMany({
      where: { clinicaId: sessao.clinicaId },
      include: {
        profissionalPrincipal: { select: { id: true, nome: true } },
        pacotes: {
          where: { status: "ATIVO" },
          select: { sessoesContratadas: true, sessoesRealizadas: true },
          take: 1,
        },
      },
      orderBy: { nome: "asc" },
    }),
    prisma.profissional.findMany({
      where: { clinicaId: sessao.clinicaId, ativo: true },
      select: { id: true, nome: true },
      orderBy: { nome: "asc" },
    }),
  ]);

  return <PacientesClient pacientesIniciais={pacientes} profissionais={profissionais} />;
}
