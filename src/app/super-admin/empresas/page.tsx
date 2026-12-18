import { prisma } from "@/lib/prisma";
import { obterSessaoSuperAdminObrigatoria } from "@/lib/auth";
import { EmpresasClient } from "@/components/super-admin/EmpresasClient";

export default async function SuperAdminEmpresasPage({
  searchParams,
}: {
  searchParams: Promise<{ novo?: string }>;
}) {
  await obterSessaoSuperAdminObrigatoria();
  const params = await searchParams;
  const planos = await prisma.planoPlataforma.findMany({
    where: { ativo: true },
    orderBy: { valorMensalCentavos: "asc" },
    select: {
      codigo: true,
      nome: true,
      limiteUsuariosPadrao: true,
      limiteUnidadesPadrao: true,
    },
  });

  return <EmpresasClient planos={planos} abrirNovoInicial={params.novo === "1"} />;
}
