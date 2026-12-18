import { prisma } from "@/lib/prisma";
import { obterSessaoSuperAdminObrigatoria } from "@/lib/auth";
import { UsuariosPlataformaClient } from "@/components/super-admin/UsuariosPlataformaClient";

export default async function SuperAdminUsuariosPage() {
  await obterSessaoSuperAdminObrigatoria();
  const clinicas = await prisma.clinica.findMany({
    orderBy: { nome: "asc" },
    select: { id: true, nome: true },
  });
  return <UsuariosPlataformaClient clinicas={clinicas} />;
}
