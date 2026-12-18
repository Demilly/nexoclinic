import { prisma } from "@/lib/prisma";
import { obterSessaoSuperAdminObrigatoria } from "@/lib/auth";
import { ConfigPlataformaClient } from "@/components/super-admin/ConfigPlataformaClient";

export default async function SuperAdminConfigPage() {
  await obterSessaoSuperAdminObrigatoria();
  const cfg = await prisma.configuracaoPlataforma.upsert({
    where: { id: "global" },
    update: {},
    create: { id: "global" },
  });
  return <ConfigPlataformaClient inicial={cfg} />;
}
