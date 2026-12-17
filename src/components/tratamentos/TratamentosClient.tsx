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
} from "@/components/ui/primitives";
import { formatarMoeda } from "@/lib/format";

interface PacoteRow {
  id: string;
  tratamentoNome: string;
  sessoesContratadas: number;
  sessoesRealizadas: number;
  validade: string;
  valorTotalCentavos: number;
  parcelasTotal: number;
  parcelasPagas: number;
  status: string;
  paciente: { id: string; nome: string };
  profissional: { id: string; nome: string };
}

export function TratamentosClient({
  iniciais,
  pacientes,
  profissionais,
}: {
  iniciais: PacoteRow[];
  pacientes: { id: string; nome: string }[];
  profissionais: { id: string; nome: string }[];
}) {
  const [lista, setLista] = useState(iniciais);
  const [selId, setSelId] = useState(iniciais[0]?.id ?? "");
  const [modal, setModal] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);
  const [form, setForm] = useState({
    pacienteId: pacientes[0]?.id ?? "",
    profissionalId: profissionais[0]?.id ?? "",
    tratamentoNome: "Fisioterapia ortopédica",
    sessoesContratadas: 10,
    valorReais: "1800",
    parcelasTotal: 3,
    formaPagamento: "PIX",
    primeiraParcelaPaga: true,
    validade: "2027-06-30",
  });

  const ativo = lista.find((p) => p.id === selId) ?? lista[0];
  const contratadas = lista.reduce((s, p) => s + p.sessoesContratadas, 0);
  const realizadas = lista.reduce((s, p) => s + p.sessoesRealizadas, 0);
  const valorTotal = lista.reduce((s, p) => s + p.valorTotalCentavos, 0);

  async function registrarSessao(id: string) {
    setFeedback(null);
    try {
      const res = await fetch(`/api/pacotes/${id}`, { method: "PATCH" });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Não foi possível registrar a sessão." });
        return;
      }
      setLista((prev) => prev.map((p) => (p.id === id ? data : p)));
      setFeedback({ tipo: "sucesso", texto: "Sessão registrada com sucesso." });
    } catch {
      setFeedback({ tipo: "erro", texto: "Erro de rede ao registrar sessão." });
    }
  }

  async function venderPacote(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/pacotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pacienteId: form.pacienteId,
          profissionalId: form.profissionalId,
          tratamentoNome: form.tratamentoNome,
          sessoesContratadas: Number(form.sessoesContratadas),
          valorTotalCentavos: Math.round(Number(form.valorReais.replace(",", ".")) * 100),
          parcelasTotal: Number(form.parcelasTotal),
          formaPagamento: form.formaPagamento,
          primeiraParcelaPaga: form.primeiraParcelaPaga,
          validade: form.validade,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao vender pacote." });
        return;
      }
      setLista((prev) => [data, ...prev]);
      setSelId(data.id);
      setModal(false);
      setFeedback({ tipo: "sucesso", texto: "Pacote vendido e parcelas lançadas no Financeiro." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Tratamentos e pacotes"
        subtitulo="Planos terapêuticos, pacotes de sessões e integração financeira"
        acao={
          <button
            type="button"
            onClick={() => setModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            <Plus className="h-4 w-4" />
            Vender pacote
          </button>
        }
      />

      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard titulo="Pacotes ativos" valor={lista.filter((p) => p.status === "ATIVO").length} />
        <KpiCard titulo="Sessões contratadas" valor={contratadas} />
        <KpiCard titulo="Sessões realizadas" valor={realizadas} destaque="green" />
        <KpiCard titulo="Sessões pendentes" valor={contratadas - realizadas} />
        <KpiCard titulo="Valor contratado" valor={formatarMoeda(valorTotal)} />
      </div>

      {lista.length === 0 ? (
        <EmptyState titulo="Nenhum pacote comercializado" descricao="Clique em 'Vender pacote' para criar o primeiro." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] text-xs uppercase text-[#5C706A]">
                <tr>
                  <th className="px-4 py-3 font-medium">Paciente</th>
                  <th className="px-4 py-3 font-medium">Consumo</th>
                  <th className="px-4 py-3 font-medium">Validade</th>
                  <th className="px-4 py-3 font-medium">Valor</th>
                  <th className="px-4 py-3 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF3F1]">
                {lista.map((p) => {
                  const pct = Math.min(100, Math.round((p.sessoesRealizadas / p.sessoesContratadas) * 100));
                  return (
                    <tr
                      key={p.id}
                      onClick={() => setSelId(p.id)}
                      className={`cursor-pointer ${ativo?.id === p.id ? "bg-[#EDF8F3]" : "hover:bg-[#F9FBFA]"}`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#11231E]">{p.paciente.nome}</p>
                        <p className="text-xs text-[#5C706A]">{p.tratamentoNome}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-20 overflow-hidden rounded-full bg-[#E5EAE8]">
                            <div className="h-full bg-[#0F7659]" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs font-medium tabular-nums">
                            {p.sessoesRealizadas}/{p.sessoesContratadas}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums text-[#425851]">
                        {new Date(p.validade).toLocaleDateString("pt-BR")}
                      </td>
                      <td className="px-4 py-3 font-medium tabular-nums text-[#11231E]">
                        {formatarMoeda(p.valorTotalCentavos)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={p.parcelasPagas >= p.parcelasTotal ? "Quitado" : `${p.parcelasPagas}/${p.parcelasTotal} pagas`}
                          tone={p.parcelasPagas >= p.parcelasTotal ? "green" : "blue"}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {ativo && (
            <aside className="h-fit rounded-xl border border-[#E5EAE8] bg-white p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5C706A]">Plano terapêutico</p>
              <h3 className="mt-1 text-lg font-semibold text-[#11231E]">{ativo.paciente.nome}</h3>
              <p className="text-xs text-[#5C706A]">
                {ativo.tratamentoNome} · {ativo.profissional.nome}
              </p>

              <div className="mt-4 flex items-center justify-between rounded-xl bg-[#F6F8F7] p-3 text-xs">
                <div>
                  <p className="text-[#5C706A]">Realizadas</p>
                  <p className="text-lg font-semibold tabular-nums text-[#0F7659]">{ativo.sessoesRealizadas}</p>
                </div>
                <div>
                  <p className="text-[#5C706A]">Restantes</p>
                  <p className="text-lg font-semibold tabular-nums text-[#11231E]">
                    {ativo.sessoesContratadas - ativo.sessoesRealizadas}
                  </p>
                </div>
                <div>
                  <p className="text-[#5C706A]">Valor</p>
                  <p className="font-semibold tabular-nums text-[#11231E]">{formatarMoeda(ativo.valorTotalCentavos)}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {Array.from({ length: ativo.sessoesContratadas }, (_, idx) => {
                  const n = idx + 1;
                  const feita = n <= ativo.sessoesRealizadas;
                  const proxima = n === ativo.sessoesRealizadas + 1;
                  return (
                    <span
                      key={n}
                      className={`flex h-7 w-7 items-center justify-center rounded-md text-xs font-semibold tabular-nums ${
                        feita
                          ? "bg-[#0F7659] text-white"
                          : proxima
                            ? "border border-[#1D5FD1] bg-[#E8F1FD] text-[#1D5FD1]"
                            : "bg-[#F1F4F3] text-[#7E928C]"
                      }`}
                    >
                      {n}
                    </span>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={ativo.sessoesRealizadas >= ativo.sessoesContratadas}
                onClick={() => registrarSessao(ativo.id)}
                className="mt-5 w-full rounded-lg bg-[#0F7659] py-2.5 text-sm font-medium text-white hover:bg-[#0B5E46] disabled:opacity-50"
              >
                Registrar sessão ({Math.min(ativo.sessoesRealizadas + 1, ativo.sessoesContratadas)}/{ativo.sessoesContratadas})
              </button>
            </aside>
          )}
        </div>
      )}

      <ModalDialog aberto={modal} titulo="Vender pacote" onFechar={() => setModal(false)}>
        <form onSubmit={venderPacote} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Paciente *</label>
            <select value={form.pacienteId} onChange={(e) => setForm({ ...form, pacienteId: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm">
              {pacientes.map((p) => (<option key={p.id} value={p.id}>{p.nome}</option>))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Profissional *</label>
            <select value={form.profissionalId} onChange={(e) => setForm({ ...form, profissionalId: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm">
              {profissionais.map((p) => (<option key={p.id} value={p.id}>{p.nome}</option>))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Tratamento *</label>
            <input required value={form.tratamentoNome} onChange={(e) => setForm({ ...form, tratamentoNome: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Sessões</label>
              <input type="number" min={1} value={form.sessoesContratadas} onChange={(e) => setForm({ ...form, sessoesContratadas: Number(e.target.value) })} className="w-full rounded-lg border border-[#D4DDD9] px-2.5 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Valor (R$)</label>
              <input required value={form.valorReais} onChange={(e) => setForm({ ...form, valorReais: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-2.5 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Parcelas</label>
              <input type="number" min={1} max={24} value={form.parcelasTotal} onChange={(e) => setForm({ ...form, parcelasTotal: Number(e.target.value) })} className="w-full rounded-lg border border-[#D4DDD9] px-2.5 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Forma de pagamento</label>
              <select value={form.formaPagamento} onChange={(e) => setForm({ ...form, formaPagamento: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm">
                <option value="PIX">PIX</option>
                <option value="CARTAO_CREDITO">Cartão de crédito</option>
                <option value="CARTAO_DEBITO">Cartão de débito</option>
                <option value="BOLETO">Boleto</option>
                <option value="DINHEIRO">Dinheiro</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Validade</label>
              <input type="date" value={form.validade} onChange={(e) => setForm({ ...form, validade: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#2A3E38]">
            <input type="checkbox" checked={form.primeiraParcelaPaga} onChange={(e) => setForm({ ...form, primeiraParcelaPaga: e.target.checked })} className="accent-[#0F7659]" />
            1ª parcela já recebida hoje
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModal(false)} className="rounded-lg border border-[#D4DDD9] px-4 py-2 text-sm">Cancelar</button>
            <button type="submit" disabled={salvando} className="rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white">
              {salvando ? "Salvando..." : "Criar pacote"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
