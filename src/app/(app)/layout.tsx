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
      logoUrl: true,
      logoEscuraUrl: true,
      corPrimaria: true,
      unidades: { take: 1, select: { nome: true } },
    },
  });

  return (
    <AppShell
      usuario={{ nome: sessao.nome, papel: sessao.papel }}
      clinica={{
        nome: clinica?.nome ?? "NexoClínica",
        especialidadePrincipal: clinica?.especialidadePrincipal ?? "Fisioterapia",
        logoUrl: clinica?.logoUrl ?? null,
        logoEscuraUrl: clinica?.logoEscuraUrl ?? null,
        corPrimaria: clinica?.corPrimaria ?? "#0F7659",
      }}
      unidadeNome={clinica?.unidades[0]?.nome ?? "Unidade Principal"}
    >
      {children}
    </AppShell>
  );
}
