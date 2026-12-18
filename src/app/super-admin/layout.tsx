import type { ReactNode } from "react";
import { obterSessaoSuperAdminObrigatoria } from "@/lib/auth";
import { SuperAdminShell } from "@/components/super-admin/SuperAdminShell";

export default async function SuperAdminLayout({ children }: { children: ReactNode }) {
  const sessao = await obterSessaoSuperAdminObrigatoria();

  return (
    <SuperAdminShell usuario={{ nome: sessao.nome, email: sessao.email }}>
      {children}
    </SuperAdminShell>
  );
}
