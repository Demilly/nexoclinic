import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { ProfissionaisClient } from "@/components/profissionais/ProfissionaisClient";

export default async function ProfissionaisPage() {
  const sessao = await obterSessaoObrigatoria();

  const profissionais = await prisma.profissional.findMany({
    where: { clinicaId: sessao.clinicaId },
    include: {
      unidade: { select: { nome: true } },
      _count: { select: { agendamentos: true } },
    },
    orderBy: { nome: "asc" },
  });

  return <ProfissionaisClient iniciais={profissionais} />;
}
