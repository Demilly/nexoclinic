import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { temPermissao } from "@/lib/autorizacao";
import { FiscalClient } from "@/components/fiscal/FiscalClient";

export default async function FiscalPage() {
  const sessao = await obterSessaoObrigatoria();
  if (!temPermissao(sessao.papel, "fiscal:ler")) redirect("/");

  const [credenciais, documentos] = await Promise.all([
    prisma.credencialFiscal.findMany({
      where: { clinicaId: sessao.clinicaId, ativo: true },
      select: { ambiente: true, apiUrl: true, apiKeyMascara: true },
    }),
    prisma.documentoFiscal.findMany({
      where: { clinicaId: sessao.clinicaId },
      orderBy: { emitidoEm: "desc" },
    }),
  ]);

  const serializados = documentos.map((d) => ({
    ...d,
    emitidoEm: d.emitidoEm.toISOString(),
  }));

  return <FiscalClient credenciaisAtivas={credenciais} iniciais={serializados} />;
}
