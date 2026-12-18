import { prisma } from "@/lib/prisma";
import { obterSessaoSuperAdminObrigatoria } from "@/lib/auth";
import { AuditoriaClient } from "@/components/super-admin/AuditoriaClient";

export default async function SuperAdminAuditoriaPage() {
  await obterSessaoSuperAdminObrigatoria();
  const clinicas = await prisma.clinica.findMany({
    orderBy: { nome: "asc" },
    select: { id: true, nome: true },
  });
  return <AuditoriaClient clinicas={clinicas} />;
}
