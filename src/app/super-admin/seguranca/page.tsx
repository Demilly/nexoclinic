import { prisma } from "@/lib/prisma";
import { obterSessaoSuperAdminObrigatoria } from "@/lib/auth";
import { SegurancaClient } from "@/components/super-admin/SegurancaClient";

export default async function SuperAdminSegurancaPage() {
  const sessao = await obterSessaoSuperAdminObrigatoria();
  const sessoesAtivas = await prisma.sessao.findMany({
    where: { revogadaEm: null, expiraEm: { gt: new Date() } },
    orderBy: { ultimoAcessoEm: "desc" },
    take: 60,
    include: {
      usuario: { select: { id: true, nome: true, email: true, papel: true } },
      clinica: { select: { id: true, nome: true } },
    },
  });

  return (
    <SegurancaClient
      sessaoAtualId={sessao.sessaoId}
      sessoesIniciais={JSON.parse(JSON.stringify(sessoesAtivas))}
    />
  );
}
