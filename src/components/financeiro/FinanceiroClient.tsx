"use client";

import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import {
  EmptyState,
  FeedbackBanner,
  KpiCard,
  ModalDialog,
  PageHeader,
  StatusBadge,
  type BadgeTone,
} from "@/components/ui/primitives";
import { formatarMoeda } from "@/lib/format";

interface LancRow {
  id: string;
  tipo: "RECEITA" | "DESPESA";
  categoria: string;
  descricao: string;
  formaPagamento: string;
  status: "RECEBIDO" | "PAGO" | "A_RECEBER" | "VENCIDO" | "CANCELADO";
  valorCentavos: number;
  dataVencimento: string;
}

const STATUS_BADGE: Record<LancRow["status"], { label: string; tone: BadgeTone }> = {
  RECEBIDO: { label: "Recebido", tone: "green" },
  PAGO: { label: "Pago", tone: "gray" },
  A_RECEBER: { label: "A receber", tone: "blue" },
  VENCIDO: { label: "Vencido", tone: "orange" },
  CANCELADO: { label: "Cancelado", tone: "red" },
};

export function FinanceiroClient({ iniciais }: { iniciais: LancRow[] }) {
  const [lista, setLista] = useState(iniciais);
  const [aba, setAba] = useState<"TODOS" | "RECEITA" | "DESPESA" | "ABERTO">("TODOS");
  const [modal, setModal] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);
  const [form, setForm] = useState({
    tipo: "RECEITA" as "RECEITA" | "DESPESA",
    categoria: "Pacotes",
    descricao: "",
    formaPagamento: "PIX",
    status: "RECEBIDO",
    valorReais: "",
    dataVencimento: new Date().toISOString().slice(0, 10),
  });

  const receitas = lista.filter((l) => l.tipo === "RECEITA" && l.status === "RECEBIDO").reduce((s, l) => s + l.valorCentavos, 0);
  const despesas = lista.filter((l) => l.tipo === "DESPESA" && l.status === "PAGO").reduce((s, l) => s + l.valorCentavos, 0);
  const aReceber = lista.filter((l) => l.status === "A_RECEBER" || l.status === "VENCIDO").reduce((s, l) => s + l.valorCentavos, 0);
  const vencidos = lista.filter((l) => l.status === "VENCIDO").reduce((s, l) => s + l.valorCentavos, 0);

  const filtrados = lista.filter((l) => {
    if (aba === "RECEITA") return l.tipo === "RECEITA";
    if (aba === "DESPESA") return l.tipo === "DESPESA";
    if (aba === "ABERTO") return l.status === "A_RECEBER" || l.status === "VENCIDO";
    return true;
  });

  async function darBaixa(id: string) {
    setFeedback(null);
    try {
      const res = await fetch(`/api/financeiro/${id}`, { method: "PATCH" });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao dar baixa no lançamento." });
        return;
      }
      setLista((prev) => prev.map((l) => (l.id === id ? data : l)));
      setFeedback({ tipo: "sucesso", texto: "Baixa registrada com sucesso." });
    } catch {
      setFeedback({ tipo: "erro", texto: "Erro de rede ao registrar baixa." });
    }
  }

  async function criar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/financeiro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          valorCentavos: Math.round(Number(form.valorReais.replace(",", ".")) * 100),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao criar lançamento." });
        return;
      }
      setLista((prev) => [data, ...prev]);
      setModal(false);
      setForm({ ...form, descricao: "", valorReais: "" });
      setFeedback({ tipo: "sucesso", texto: "Lançamento registrado." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Financeiro"
        subtitulo="Receitas, despesas, recebimentos e baixa de parcelas"
        acao={
          <button
            type="button"
            onClick={() => setModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            <Plus className="h-4 w-4" />
            Novo lançamento
          </button>
        }
      />

      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard titulo="Receitas" valor={formatarMoeda(receitas)} destaque="green" />
        <KpiCard titulo="Despesas" valor={formatarMoeda(despesas)} />
        <KpiCard titulo="Saldo" valor={formatarMoeda(receitas - despesas)} destaque="green" />
        <KpiCard titulo="Contas a receber" valor={formatarMoeda(aReceber)} />
        <KpiCard titulo="Vencidos" valor={formatarMoeda(vencidos)} destaque={vencidos > 0 ? "orange" : "muted"} />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            { k: "TODOS", l: "Lançamentos" },
            { k: "RECEITA", l: "Recebimentos" },
            { k: "DESPESA", l: "Despesas" },
            { k: "ABERTO", l: "Em aberto" },
          ] as const
        ).map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setAba(t.k)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              aba === t.k ? "bg-[#0B241E] text-white" : "border border-[#E5EAE8] bg-white text-[#425851]"
            }`}
          >
            {t.l}
          </button>
        ))}
      </div>

      {filtrados.length === 0 ? (
        <EmptyState titulo="Nenhum lançamento encontrado" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] text-xs uppercase text-[#5C706A]">
              <tr>
                <th className="px-4 py-3 font-medium">Data</th>
                <th className="px-4 py-3 font-medium">Descrição</th>
                <th className="px-4 py-3 font-medium">Forma</th>
                <th className="px-4 py-3 font-medium">Situação</th>
                <th className="px-4 py-3 text-right font-medium">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3F1]">
              {filtrados.map((l) => {
                const badge = STATUS_BADGE[l.status];
                return (
                  <tr key={l.id} className="hover:bg-[#F9FBFA]">
                    <td className="px-4 py-3 text-xs tabular-nums text-[#5C706A]">
                      {new Date(l.dataVencimento).toLocaleDateString("pt-BR")}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#11231E]">{l.descricao}</p>
                      <p className="text-xs text-[#5C706A]">{l.categoria}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#425851]">{l.formaPagamento}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <StatusBadge label={badge.label} tone={badge.tone} />
                        {(l.status === "A_RECEBER" || l.status === "VENCIDO") && (
                          <button
                            type="button"
                            onClick={() => darBaixa(l.id)}
                            className="rounded-md border border-[#C9D9D3] px-2 py-0.5 text-xs font-medium text-[#0F7659] hover:bg-[#E6F6EF]"
                          >
                            Dar baixa
                          </button>
                        )}
                      </div>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold tabular-nums ${
                        l.tipo === "RECEITA" ? "text-[#0F7659]" : "text-[#C62828]"
                      }`}
                    >
                      {l.tipo === "RECEITA" ? "+" : "−"} {formatarMoeda(l.valorCentavos)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog aberto={modal} titulo="Novo lançamento" onFechar={() => setModal(false)}>
        <form onSubmit={criar} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Tipo</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as "RECEITA" | "DESPESA" })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm">
                <option value="RECEITA">Receita</option>
                <option value="DESPESA">Despesa</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm">
                <option value="RECEBIDO">Recebido</option>
                <option value="PAGO">Pago</option>
                <option value="A_RECEBER">A receber</option>
                <option value="VENCIDO">Vencido</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Descrição *</label>
            <input required value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Categoria *</label>
              <input required value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Valor (R$) *</label>
              <input required value={form.valorReais} onChange={(e) => setForm({ ...form, valorReais: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Forma</label>
              <select value={form.formaPagamento} onChange={(e) => setForm({ ...form, formaPagamento: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm">
                <option value="PIX">PIX</option>
                <option value="CARTAO_CREDITO">Cartão de crédito</option>
                <option value="CARTAO_DEBITO">Cartão de débito</option>
                <option value="BOLETO">Boleto</option>
                <option value="DINHEIRO">Dinheiro</option>
                <option value="TRANSFERENCIA">Transferência</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Vencimento</label>
              <input type="date" value={form.dataVencimento} onChange={(e) => setForm({ ...form, dataVencimento: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModal(false)} className="rounded-lg border border-[#D4DDD9] px-4 py-2 text-sm">Cancelar</button>
            <button type="submit" disabled={salvando} className="rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white">
              {salvando ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
