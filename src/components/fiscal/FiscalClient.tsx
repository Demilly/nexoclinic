"use client";

import { useState } from "react";
import { Link2 } from "lucide-react";
import { KpiCard, PageHeader, StatusBadge, type BadgeTone } from "@/components/ui/primitives";
import { formatarMoeda } from "@/lib/format";

interface DocRow {
  id: string;
  tipo: "NFSE" | "NFE" | "NFCE";
  numero: string;
  tomadorNome: string;
  descricaoServico: string;
  valorCentavos: number;
  status: "PENDENTE" | "PROCESSANDO" | "AUTORIZADA" | "REJEITADA" | "CANCELADA";
  erroMensagem: string | null;
  emitidoEm: string;
}

const BADGE: Record<DocRow["status"], { label: string; tone: BadgeTone }> = {
  PENDENTE: { label: "Pendente", tone: "blue" },
  PROCESSANDO: { label: "Processando", tone: "purple" },
  AUTORIZADA: { label: "Autorizada", tone: "green" },
  REJEITADA: { label: "Rejeitada", tone: "red" },
  CANCELADA: { label: "Cancelada", tone: "gray" },
};

export function FiscalClient({
  conectadoInicial,
  apiUrlInicial,
  iniciais,
}: {
  conectadoInicial: boolean;
  apiUrlInicial: string;
  iniciais: DocRow[];
}) {
  const [conectado, setConectado] = useState(conectadoInicial);
  const [docs, setDocs] = useState(iniciais);
  const [enviandoId, setEnviandoId] = useState<string | null>(null);

  async function alternarConexao() {
    const res = await fetch("/api/fiscal", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nexofiscConectado: !conectado, nexofiscApiUrl: apiUrlInicial }),
    });
    if (res.ok) setConectado((v) => !v);
  }

  async function enviarNexoFisc(id: string) {
    setEnviandoId(id);
    try {
      const res = await fetch(`/api/fiscal/${id}/enviar`, { method: "POST" });
      if (!res.ok) return;
      const atualizado: DocRow = await res.json();
      setDocs((prev) => prev.map((d) => (d.id === id ? atualizado : d)));
    } finally {
      setEnviandoId(null);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Central fiscal"
        subtitulo="NFS-e de serviços, NF-e e NFC-e de produtos · emissão pelo NexoFisc via API"
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5EAE8] bg-white p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F7659] text-white">
            <Link2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[#11231E]">Motor fiscal NexoFisc</h2>
              <StatusBadge label={conectado ? "Conectado" : "Não conectado"} tone={conectado ? "green" : "gray"} />
            </div>
            <p className="mt-0.5 text-xs text-[#5C706A]">
              Endpoint: {apiUrlInicial} · Configure <code>NEXOFISC_API_KEY</code> no <code>.env</code> para emissão real.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={alternarConexao}
          className="rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
        >
          {conectado ? "Desconectar" : "Conectar NexoFisc"}
        </button>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard titulo="NFS-e pendentes" valor={docs.filter((d) => d.tipo === "NFSE" && d.status === "PENDENTE").length} />
        <KpiCard titulo="Rejeitadas" valor={docs.filter((d) => d.status === "REJEITADA").length} destaque="orange" />
        <KpiCard titulo="Autorizadas" valor={docs.filter((d) => d.status === "AUTORIZADA").length} destaque="green" />
        <KpiCard titulo="NF-e e NFC-e" valor={docs.filter((d) => d.tipo !== "NFSE").length} />
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] text-xs uppercase text-[#5C706A]">
            <tr>
              <th className="px-4 py-3 font-medium">Número</th>
              <th className="px-4 py-3 font-medium">Data</th>
              <th className="px-4 py-3 font-medium">Tomador e serviço</th>
              <th className="px-4 py-3 font-medium">Valor</th>
              <th className="px-4 py-3 font-medium">Situação</th>
              <th className="px-4 py-3 text-right font-medium">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFF3F1]">
            {docs.map((d) => {
              const b = BADGE[d.status];
              return (
                <tr key={d.id} className="hover:bg-[#F9FBFA]">
                  <td className="px-4 py-3 font-mono text-xs text-[#11231E]">{d.numero}</td>
                  <td className="px-4 py-3 text-xs text-[#5C706A]">
                    {new Date(d.emitidoEm).toLocaleDateString("pt-BR")}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#11231E]">{d.tomadorNome}</p>
                    <p className="text-xs text-[#5C706A]">{d.descricaoServico}</p>
                    {d.erroMensagem && <p className="mt-0.5 text-xs text-[#C62828]">{d.erroMensagem}</p>}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#11231E]">{formatarMoeda(d.valorCentavos)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge label={b.label} tone={b.tone} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {(d.status === "PENDENTE" || d.status === "REJEITADA") && (
                      <button
                        type="button"
                        disabled={enviandoId === d.id}
                        onClick={() => enviarNexoFisc(d.id)}
                        className="rounded-lg border border-[#C9D9D3] px-3 py-1.5 text-xs font-medium text-[#11231E] hover:bg-[#E6F6EF]"
                      >
                        {enviandoId === d.id
                          ? "Enviando..."
                          : d.status === "REJEITADA"
                            ? "Corrigir e reenviar"
                            : "Enviar ao NexoFisc"}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
