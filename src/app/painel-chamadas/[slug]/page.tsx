import { notFound } from "next/navigation";
import { carregarEstadoPublicoPainel } from "@/lib/chamadas";
import { PainelTvClient } from "@/components/chamadas/PainelTvClient";

export const dynamic = "force-dynamic";

export default async function PainelPublicoTvPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const estadoInicial = await carregarEstadoPublicoPainel(slug);
  if (!estadoInicial) notFound();

  return <PainelTvClient slug={slug} estadoInicial={estadoInicial} />;
}
