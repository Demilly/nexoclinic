import { prisma } from "@/lib/prisma";
import { obterSessaoSuperAdminObrigatoria } from "@/lib/auth";
import { PlanosClient } from "@/components/super-admin/PlanosClient";

export default async function SuperAdminPlanosPage() {
  await obterSessaoSuperAdminObrigatoria();
  const [planos, contagem] = await Promise.all([
    prisma.planoPlataforma.findMany({ orderBy: { valorMensalCentavos: "asc" } }),
    prisma.clinica.groupBy({ by: ["planoCodigo"], _count: { _all: true } }),
  ]);
  const mapa = new Map(contagem.map((c) => [c.planoCodigo, c._count._all]));
  return (
    <PlanosClient
      planosIniciais={planos.map((p) => ({
        ...p,
        clinicasVinculadas: mapa.get(p.codigo) ?? 0,
      }))}
    />
  );
}
