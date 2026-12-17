import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { ProdutosClient } from "@/components/produtos/ProdutosClient";

export default async function ProdutosPage() {
  const sessao = await obterSessaoObrigatoria();

  const produtos = await prisma.produto.findMany({
    where: { clinicaId: sessao.clinicaId, ativo: true },
    orderBy: { nome: "asc" },
  });

  return <ProdutosClient iniciais={produtos} />;
}
