import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { AppShell } from "@/components/layout/AppShell";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const sessao = await obterSessaoObrigatoria();

  const clinica = await prisma.clinica.findUnique({
    where: { id: sessao.clinicaId },
    select: {
      nome: true,
      especialidadePrincipal: true,
      unidades: { take: 1, select: { nome: true } },
    },
  });

  return (
    <AppShell
      usuario={{ nome: sessao.nome, papel: sessao.papel }}
      clinica={{
        nome: clinica?.nome ?? "NexoClínica",
        especialidadePrincipal: clinica?.especialidadePrincipal ?? "Fisioterapia",
      }}
      unidadeNome={clinica?.unidades[0]?.nome ?? "Unidade Principal"}
    >
      {children}
    </AppShell>
  );
}
