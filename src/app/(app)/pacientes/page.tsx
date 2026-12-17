import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { temPermissao } from "@/lib/autorizacao";
import { PacientesClient } from "@/components/pacientes/PacientesClient";

export default async function PacientesPage() {
  const sessao = await obterSessaoObrigatoria();
  if (!temPermissao(sessao.papel, "pacientes:ler")) redirect("/");

  const isProf = sessao.papel === "PROFISSIONAL";
  const profId = isProf ? sessao.profissionalId : null;
  const profSemVinculo = isProf && !profId;

  const [pacientes, profissionais] = await Promise.all([
    profSemVinculo
      ? Promise.resolve([])
      : prisma.paciente.findMany({
          where: {
            clinicaId: sessao.clinicaId,
            ...(profId
              ? {
                  OR: [
                    { profissionalPrincipalId: profId },
                    { agendamentos: { some: { profissionalId: profId } } },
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
        }),
    prisma.profissional.findMany({
      where: { clinicaId: sessao.clinicaId, ativo: true },
      select: { id: true, nome: true },
      orderBy: { nome: "asc" },
    }),
  ]);

  return <PacientesClient pacientesIniciais={pacientes} profissionais={profissionais} />;
}
