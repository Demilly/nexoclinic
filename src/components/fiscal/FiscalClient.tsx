"use client";

import { useState } from "react";
import Link from "next/link";
import { Link2, RefreshCw } from "lucide-react";
import {
  EmptyState,
  FeedbackBanner,
  KpiCard,
  PageHeader,
  StatusBadge,
  type BadgeTone,
} from "@/components/ui/primitives";
import { formatarMoeda } from "@/lib/format";

interface DocRow {
  id: string;
  tipo: "NFSE" | "NFE" | "NFCE";
  ambiente: "HOMOLOGACAO" | "PRODUCAO";
  numero: string;
  tomadorNome: string;
  descricaoServico: string;
  valorCentavos: number;
  status: "PENDENTE" | "PROCESSANDO" | "AUTORIZADA" | "REJEITADA" | "CANCELADA";
  protocolo: string | null;
  motivoRejeicao: string | null;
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
  credenciaisAtivas,
  iniciais,
}: {
  credenciaisAtivas: { ambiente: string; apiUrl: string; apiKeyMascara: string }[];
  iniciais: DocRow[];
}) {
  const [docs, setDocs] = useState(iniciais);
  const [operandoId, setOperandoId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  const conectado = credenciaisAtivas.length > 0;

  async function enviarNexoFisc(id: string) {
    setOperandoId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/fiscal/${id}/enviar`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        if (data.id) setDocs((prev) => prev.map((d) => (d.id === id ? data : d)));
        setFeedback({ tipo: "erro", texto: data.erro ?? "Não foi possível enviar o documento ao NexoFisc." });
        return;
      }
      setDocs((prev) => prev.map((d) => (d.id === id ? data : d)));
      setFeedback({ tipo: "sucesso", texto: `Documento enviado. Status atual: ${data.status}.` });
    } catch {
      setFeedback({ tipo: "erro", texto: "Falha de conexão ao enviar documento fiscal." });
    } finally {
      setOperandoId(null);
    }
  }

  async function consultarStatus(id: string) {
    setOperandoId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/fiscal/${id}/status`);
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Falha ao consultar status no NexoFisc." });
        return;
      }
      setDocs((prev) => prev.map((d) => (d.id === id ? data : d)));
      setFeedback({ tipo: "sucesso", texto: `Status reconciliado: ${data.status}.` });
    } catch {
      setFeedback({ tipo: "erro", texto: "Erro de rede ao consultar status." });
    } finally {
      setOperandoId(null);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Central fiscal"
        subtitulo="NFS-e, NF-e e NFC-e via API oficial do NexoFisc (sem simulação silenciosa)"
      />

      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5EAE8] bg-white p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F7659] text-white">
            <Link2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[#11231E]">Motor fiscal NexoFisc</h2>
              <StatusBadge
                label={conectado ? `Configurado (${credenciaisAtivas.map((c) => c.ambiente).join(", ")})` : "Não configurado"}
                tone={conectado ? "green" : "orange"}
              />
            </div>
            <p className="mt-0.5 text-xs text-[#5C706A]">
              {conectado
                ? `Credencial cifrada AES-256-GCM ativa (${credenciaisAtivas[0].apiKeyMascara}).`
                : "Cadastre a chave da clínica em Configurações → Integrações para emitir documentos."}
            </p>
          </div>
        </div>
        <Link
          href="/configuracoes"
          className="rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
        >
          Configurar credenciais
        </Link>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard titulo="Pendentes" valor={docs.filter((d) => d.status === "PENDENTE").length} />
        <KpiCard titulo="Processando" valor={docs.filter((d) => d.status === "PROCESSANDO").length} />
        <KpiCard titulo="Rejeitadas" valor={docs.filter((d) => d.status === "REJEITADA").length} destaque="orange" />
        <KpiCard titulo="Autorizadas" valor={docs.filter((d) => d.status === "AUTORIZADA").length} destaque="green" />
      </div>

      {docs.length === 0 ? (
        <EmptyState titulo="Nenhum documento fiscal" descricao="Os documentos emitidos ou pendentes aparecerão aqui." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] text-xs uppercase text-[#5C706A]">
              <tr>
                <th className="px-4 py-3 font-medium">Número</th>
                <th className="px-4 py-3 font-medium">Ambiente</th>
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
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={d.ambiente}
                        tone={d.ambiente === "PRODUCAO" ? "red" : "gray"}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#11231E]">{d.tomadorNome}</p>
                      <p className="text-xs text-[#5C706A]">{d.descricaoServico}</p>
                      {(d.motivoRejeicao || d.erroMensagem) && (
                        <p className="mt-0.5 text-xs text-[#C62828]">{d.motivoRejeicao || d.erroMensagem}</p>
                      )}
                      {d.protocolo && (
                        <p className="mt-0.5 font-mono text-[11px] text-[#0F7659]">Prot.: {d.protocolo}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium tabular-nums text-[#11231E]">
                      {formatarMoeda(d.valorCentavos)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={b.label} tone={b.tone} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {(d.status === "PENDENTE" || d.status === "REJEITADA") && (
                        <button
                          type="button"
                          disabled={operandoId === d.id}
                          onClick={() => enviarNexoFisc(d.id)}
                          className="rounded-lg border border-[#C9D9D3] px-3 py-1.5 text-xs font-medium text-[#11231E] hover:bg-[#E6F6EF]"
                        >
                          {operandoId === d.id
                            ? "Enviando..."
                            : d.status === "REJEITADA"
                              ? "Reenviar"
                              : "Enviar ao NexoFisc"}
                        </button>
                      )}
                      {d.status === "PROCESSANDO" && (
                        <button
                          type="button"
                          disabled={operandoId === d.id}
                          onClick={() => consultarStatus(d.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#C9D9D3] px-3 py-1.5 text-xs font-medium text-[#0F7659] hover:bg-[#E6F6EF]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Consultar status
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
