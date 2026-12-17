import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { FiscalClient } from "@/components/fiscal/FiscalClient";

export default async function FiscalPage() {
  const sessao = await obterSessaoObrigatoria();

  const [clinica, documentos] = await Promise.all([
    prisma.clinica.findUnique({
      where: { id: sessao.clinicaId },
      select: { nexofiscConectado: true, nexofiscApiUrl: true },
    }),
    prisma.documentoFiscal.findMany({
      where: { clinicaId: sessao.clinicaId },
      orderBy: { emitidoEm: "desc" },
    }),
  ]);

  const serializados = documentos.map((d) => ({ ...d, emitidoEm: d.emitidoEm.toISOString() }));

  return (
    <FiscalClient
      conectadoInicial={clinica?.nexofiscConectado ?? false}
      apiUrlInicial={clinica?.nexofiscApiUrl ?? "https://dev.nexofisc.tech"}
      iniciais={serializados}
    />
  );
}
