"use client";

import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { KpiCard, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { formatarMoeda } from "@/lib/format";

interface ProdRow {
  id: string;
  nome: string;
  categoria: string;
  estoqueAtual: number;
  estoqueMinimo: number;
  custoCentavos: number;
  precoVendaCentavos: number;
  usoInterno: boolean;
}

export function ProdutosClient({ iniciais }: { iniciais: ProdRow[] }) {
  const [lista, setLista] = useState(iniciais);
  const [modal, setModal] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState({
    nome: "",
    categoria: "Faixas e elásticos",
    estoqueAtual: 10,
    estoqueMinimo: 4,
    custoReais: "20",
    precoReais: "45",
    usoInterno: false,
  });

  const itensEstoque = lista.reduce((s, p) => s + p.estoqueAtual, 0);
  const valorCusto = lista.reduce((s, p) => s + p.estoqueAtual * p.custoCentavos, 0);
  const baixos = lista.filter((p) => p.estoqueAtual <= p.estoqueMinimo);

  async function movimentar(id: string, tipo: "ENTRADA" | "SAIDA") {
    const res = await fetch(`/api/produtos/${id}/movimentar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo, quantidade: 1 }),
    });
    if (!res.ok) return;
    const atualizado: ProdRow = await res.json();
    setLista((prev) => prev.map((p) => (p.id === id ? atualizado : p)));
  }

  async function criar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      const res = await fetch("/api/produtos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: form.nome,
          categoria: form.categoria,
          estoqueAtual: Number(form.estoqueAtual),
          estoqueMinimo: Number(form.estoqueMinimo),
          custoCentavos: Math.round(Number(form.custoReais.replace(",", ".")) * 100),
          precoVendaCentavos: Math.round(Number(form.precoReais.replace(",", ".")) * 100),
          usoInterno: form.usoInterno,
        }),
      });
      if (!res.ok) return;
      const criado: ProdRow = await res.json();
      setLista((prev) => [...prev, criado].sort((a, b) => a.nome.localeCompare(b.nome)));
      setModal(false);
      setForm({ ...form, nome: "" });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Produtos e estoque"
        subtitulo="Catálogo, estoque mínimo, movimentações e venda"
        acao={
          <button
            type="button"
            onClick={() => setModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            <Plus className="h-4 w-4" />
            Novo produto
          </button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard titulo="Produtos cadastrados" valor={lista.length} />
        <KpiCard titulo="Itens em estoque" valor={itensEstoque} />
        <KpiCard titulo="Valor em estoque (custo)" valor={formatarMoeda(valorCusto)} />
        <KpiCard titulo="Abaixo do mínimo" valor={baixos.length} destaque={baixos.length > 0 ? "orange" : "muted"} />
      </div>

      {baixos.length > 0 && (
        <div className="mb-4 rounded-xl border border-[#FAD5B8] bg-[#FFF5EC] px-4 py-3 text-xs font-medium text-[#B34E08]">
          Estoque baixo:{" "}
          {baixos.map((b) => `${b.nome} (${b.estoqueAtual} de mínimo ${b.estoqueMinimo})`).join(" · ")}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] text-xs uppercase text-[#5C706A]">
            <tr>
              <th className="px-4 py-3 font-medium">Produto</th>
              <th className="px-4 py-3 font-medium">Categoria</th>
              <th className="px-4 py-3 font-medium">Estoque atual</th>
              <th className="px-4 py-3 font-medium">Mínimo</th>
              <th className="px-4 py-3 font-medium">Preço</th>
              <th className="px-4 py-3 font-medium">Situação</th>
              <th className="px-4 py-3 text-right font-medium">Ajuste</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFF3F1]">
            {lista.map((p) => {
              const repor = p.estoqueAtual <= p.estoqueMinimo;
              return (
                <tr key={p.id} className="hover:bg-[#F9FBFA]">
                  <td className="px-4 py-3 font-medium text-[#11231E]">{p.nome}</td>
                  <td className="px-4 py-3 text-[#425851]">{p.categoria}</td>
                  <td className="px-4 py-3 font-semibold text-[#11231E]">{p.estoqueAtual}</td>
                  <td className="px-4 py-3 text-[#5C706A]">{p.estoqueMinimo}</td>
                  <td className="px-4 py-3 text-[#11231E]">
                    {p.usoInterno ? "Uso interno" : formatarMoeda(p.precoVendaCentavos)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge label={repor ? "Repor" : "Ok"} tone={repor ? "orange" : "green"} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() => movimentar(p.id, "SAIDA")}
                        className="rounded-md border border-[#DCE3E0] px-2 py-0.5 text-xs hover:bg-[#F1F4F3]"
                      >
                        −1
                      </button>
                      <button
                        type="button"
                        onClick={() => movimentar(p.id, "ENTRADA")}
                        className="rounded-md border border-[#DCE3E0] px-2 py-0.5 text-xs text-[#0F7659] hover:bg-[#E6F6EF]"
                      >
                        +1
                      </button>
                    </div>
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
              <h3 className="text-lg font-semibold text-[#11231E]">Novo produto</h3>
              <button type="button" onClick={() => setModal(false)} className="text-[#5C706A]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                required
                placeholder="Nome do produto"
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Categoria"
                value={form.categoria}
                onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min={0}
                  placeholder="Estoque inicial"
                  value={form.estoqueAtual}
                  onChange={(e) => setForm({ ...form, estoqueAtual: Number(e.target.value) })}
                  className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Estoque mínimo"
                  value={form.estoqueMinimo}
                  onChange={(e) => setForm({ ...form, estoqueMinimo: Number(e.target.value) })}
                  className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Custo (R$)"
                  value={form.custoReais}
                  onChange={(e) => setForm({ ...form, custoReais: e.target.value })}
                  className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
                <input
                  placeholder="Preço venda (R$)"
                  value={form.precoReais}
                  onChange={(e) => setForm({ ...form, precoReais: e.target.value })}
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
