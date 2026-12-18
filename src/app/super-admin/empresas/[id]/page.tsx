import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { obterSessaoSuperAdminObrigatoria } from "@/lib/auth";
import { EmpresaDetalheClient } from "@/components/super-admin/EmpresaDetalheClient";

export default async function SuperAdminEmpresaDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await obterSessaoSuperAdminObrigatoria();
  const { id } = await params;

  const [clinica, planos] = await Promise.all([
    prisma.clinica.findUnique({
      where: { id },
      include: {
        unidades: { orderBy: { criadoEm: "asc" }, include: { _count: { select: { salas: true } } } },
        usuarios: {
          orderBy: { criadoEm: "desc" },
          select: {
            id: true,
            nome: true,
            email: true,
            papel: true,
            ativo: true,
            trocarSenhaObrigatorio: true,
            ultimoAcessoEm: true,
            criadoEm: true,
          },
        },
        auditorias: { orderBy: { criadoEm: "desc" }, take: 40 },
        _count: {
          select: {
            pacientes: true,
            profissionais: true,
            agendamentos: true,
            sessoes: { where: { revogadaEm: null, expiraEm: { gt: new Date() } } },
          },
        },
      },
    }),
    prisma.planoPlataforma.findMany({
      where: { ativo: true },
      orderBy: { valorMensalCentavos: "asc" },
      select: { codigo: true, nome: true },
    }),
  ]);

  if (!clinica) notFound();

  return <EmpresaDetalheClient clinicaInicial={JSON.parse(JSON.stringify(clinica))} planos={planos} />;
}
