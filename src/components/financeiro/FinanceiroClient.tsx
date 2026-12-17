"use client";

import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { KpiCard, PageHeader, StatusBadge, type BadgeTone } from "@/components/ui/primitives";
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
    const res = await fetch(`/api/financeiro/${id}`, { method: "PATCH" });
    if (!res.ok) return;
    const atualizado: LancRow = await res.json();
    setLista((prev) => prev.map((l) => (l.id === id ? atualizado : l)));
  }

  async function criar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      const res = await fetch("/api/financeiro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          valorCentavos: Math.round(Number(form.valorReais.replace(",", ".")) * 100),
        }),
      });
      if (!res.ok) return;
      const criado: LancRow = await res.json();
      setLista((prev) => [criado, ...prev]);
      setModal(false);
      setForm({ ...form, descricao: "", valorReais: "" });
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

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard titulo="Receitas" valor={formatarMoeda(receitas)} destaque="green" />
        <KpiCard titulo="Despesas" valor={formatarMoeda(despesas)} />
        <KpiCard titulo="Saldo" valor={formatarMoeda(receitas - despesas)} destaque="green" />
        <KpiCard titulo="Contas a receber" valor={formatarMoeda(aReceber)} />
        <KpiCard titulo="Vencidos" valor={formatarMoeda(vencidos)} destaque={vencidos > 0 ? "orange" : "muted"} />
      </div>

      <div className="mb-4 flex gap-2">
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
              aba === t.k ? "bg-[#0B241E] text-white" : "bg-white border border-[#E5EAE8] text-[#425851]"
            }`}
          >
            {t.l}
          </button>
        ))}
      </div>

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
                  <td className="px-4 py-3 text-xs text-[#5C706A]">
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
                    className={`px-4 py-3 text-right font-semibold ${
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

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={criar} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#11231E]">Novo lançamento</h3>
              <button type="button" onClick={() => setModal(false)} className="text-[#5C706A]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={form.tipo}
                  onChange={(e) => setForm({ ...form, tipo: e.target.value as "RECEITA" | "DESPESA" })}
                  className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                >
                  <option value="RECEITA">Receita</option>
                  <option value="DESPESA">Despesa</option>
                </select>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                >
                  <option value="RECEBIDO">Recebido</option>
                  <option value="PAGO">Pago</option>
                  <option value="A_RECEBER">A receber</option>
                  <option value="VENCIDO">Vencido</option>
                </select>
              </div>
              <input
                required
                placeholder="Descrição"
                value={form.descricao}
                onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Categoria (ex.: Pacotes)"
                  value={form.categoria}
                  onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                  className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Valor (R$)"
                  value={form.valorReais}
                  onChange={(e) => setForm({ ...form, valorReais: e.target.value })}
                  className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={form.formaPagamento}
                  onChange={(e) => setForm({ ...form, formaPagamento: e.target.value })}
                  className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                >
                  <option value="PIX">PIX</option>
                  <option value="CARTAO_CREDITO">Cartão de crédito</option>
                  <option value="CARTAO_DEBITO">Cartão de débito</option>
                  <option value="BOLETO">Boleto</option>
                  <option value="DINHEIRO">Dinheiro</option>
                  <option value="TRANSFERENCIA">Transferência</option>
                </select>
                <input
                  type="date"
                  value={form.dataVencimento}
                  onChange={(e) => setForm({ ...form, dataVencimento: e.target.value })}
                  className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setModal(false)} className="rounded-lg border border-[#D4DDD9] px-4 py-2 text-sm">
                Cancelar
              </button>
              <button type="submit" disabled={salvando} className="rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white">
                {salvando ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
