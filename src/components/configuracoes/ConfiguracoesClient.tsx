"use client";

import { useState, type FormEvent } from "react";
import { FeedbackBanner, StatusBadge } from "@/components/ui/primitives";
import { EspecialidadesClient } from "@/components/configuracoes/EspecialidadesClient";
import { formatarMoeda, formatarPapel } from "@/lib/format";

type Aba = "CLINICA" | "UNIDADES" | "USUARIOS" | "ESPECIALIDADES" | "SERVICOS" | "PAGAMENTOS" | "INTEGRACOES" | "PREFERENCIAS";

interface Props {
  clinicaInicial: {
    nome: string;
    cnpj: string;
    telefone: string;
    email: string;
    horarioAbertura: string;
    horarioFechamento: string;
    permiteEstoqueNegativo: boolean;
    especialidadePrincipal: string;
    especialidadesAtivas: string[];
    formasPagamentoAtivas: string[];
  };
  unidadesIniciais: { id: string; nome: string; endereco: string | null; salas: { id: string; nome: string }[] }[];
  usuariosIniciais: { id: string; nome: string; email: string; papel: string; ativo: boolean }[];
  servicosIniciais: { id: string; nome: string; especialidade: string; duracaoMinutos: number; valorCentavos: number }[];
  credenciaisIniciais: { id: string; ambiente: string; apiUrl: string; apiKeyMascara: string; ativo: boolean }[];
  profissionais: { id: string; nome: string }[];
}

const ABAS: { key: Aba; label: string }[] = [
  { key: "CLINICA", label: "Dados da clínica" },
  { key: "UNIDADES", label: "Unidades e salas" },
  { key: "USUARIOS", label: "Usuários e permissões" },
  { key: "ESPECIALIDADES", label: "Especialidades" },
  { key: "SERVICOS", label: "Serviços e procedimentos" },
  { key: "PAGAMENTOS", label: "Formas de pagamento" },
  { key: "INTEGRACOES", label: "Integrações (NexoFisc)" },
  { key: "PREFERENCIAS", label: "Preferências" },
];

export function ConfiguracoesClient({
  clinicaInicial,
  unidadesIniciais,
  usuariosIniciais,
  servicosIniciais,
  credenciaisIniciais,
  profissionais,
}: Props) {
  const [aba, setAba] = useState<Aba>("ESPECIALIDADES");
  const [clinica, setClinica] = useState(clinicaInicial);
  const [unidades, setUnidades] = useState(unidadesIniciais);
  const [usuarios, setUsuarios] = useState(usuariosIniciais);
  const [servicos, setServicos] = useState(servicosIniciais);
  const [credenciais, setCredenciais] = useState(credenciaisIniciais);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  const [novaUnidade, setNovaUnidade] = useState("");
  const [novaSala, setNovaSala] = useState({ unidadeId: unidadesIniciais[0]?.id ?? "", nome: "" });
  const [novoUsuario, setNovoUsuario] = useState({ nome: "", email: "", senha: "", papel: "RECEPCAO", profissionalId: "" });
  const [novoServico, setNovoServico] = useState({ nome: "", especialidade: "Fisioterapia", duracaoMinutos: 60, valorReais: "180" });
  const [credForm, setCredForm] = useState({
    ambiente: "HOMOLOGACAO",
    apiUrl: "https://dev.nexofisc.tech",
    apiKey: "",
    webhookSecret: "",
    confirmarProducao: false,
  });

  async function salvarClinica(e?: FormEvent) {
    if (e) e.preventDefault();
    setSalvando(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/configuracoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(clinica),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao salvar configurações." });
        return;
      }
      setFeedback({ tipo: "sucesso", texto: "Configurações salvas com sucesso." });
    } finally {
      setSalvando(false);
    }
  }

  async function criarUnidade(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/configuracoes/unidades", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: "UNIDADE", nome: novaUnidade }),
    });
    const data = await res.json();
    if (!res.ok) return setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao criar unidade." });
    setUnidades((prev) => [...prev, data]);
    setNovaUnidade("");
    setFeedback({ tipo: "sucesso", texto: "Unidade adicionada." });
  }

  async function criarSala(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/configuracoes/unidades", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: "SALA", ...novaSala }),
    });
    const data = await res.json();
    if (!res.ok) return setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao criar sala." });
    setUnidades((prev) =>
      prev.map((u) => (u.id === novaSala.unidadeId ? { ...u, salas: [...u.salas, data] } : u))
    );
    setNovaSala({ ...novaSala, nome: "" });
    setFeedback({ tipo: "sucesso", texto: "Sala adicionada." });
  }

  async function criarUsuario(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/configuracoes/usuarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(novoUsuario),
    });
    const data = await res.json();
    if (!res.ok) return setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao criar usuário." });
    setUsuarios((prev) => [...prev, data]);
    setNovoUsuario({ nome: "", email: "", senha: "", papel: "RECEPCAO", profissionalId: "" });
    setFeedback({ tipo: "sucesso", texto: "Usuário criado." });
  }

  async function alternarAtivoUsuario(usuarioId: string, ativoAtual: boolean) {
    const res = await fetch("/api/configuracoes/usuarios", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usuarioId, ativo: !ativoAtual }),
    });
    const data = await res.json();
    if (!res.ok) return setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao atualizar usuário." });
    setUsuarios((prev) => prev.map((u) => (u.id === usuarioId ? data : u)));
    setFeedback({ tipo: "sucesso", texto: "Status do usuário atualizado e sessões sincronizadas." });
  }

  async function criarServico(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/configuracoes/servicos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: novoServico.nome,
        especialidade: novoServico.especialidade,
        duracaoMinutos: Number(novoServico.duracaoMinutos),
        valorCentavos: Math.round(Number(novoServico.valorReais.replace(",", ".")) * 100),
      }),
    });
    const data = await res.json();
    if (!res.ok) return setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao cadastrar serviço." });
    setServicos((prev) => [...prev, data]);
    setNovoServico({ ...novoServico, nome: "" });
    setFeedback({ tipo: "sucesso", texto: "Serviço cadastrado." });
  }

  async function salvarCredencialFiscal(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/fiscal/credenciais", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credForm),
    });
    const data = await res.json();
    if (!res.ok) return setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao salvar credenciais." });
    setCredenciais((prev) => [data, ...prev.filter((c) => c.ambiente !== data.ambiente)]);
    setCredForm({ ...credForm, apiKey: "", webhookSecret: "" });
    setFeedback({ tipo: "sucesso", texto: `Credencial cifrada (AES-256-GCM) salva para ${data.ambiente}.` });
  }

  return (
    <div>
      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
        <div className="flex flex-row gap-1 overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white p-2 lg:flex-col lg:h-fit">
          {ABAS.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={() => setAba(a.key)}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-xs font-medium ${
                aba === a.key ? "bg-[#E6F6EF] text-[#0F7659]" : "text-[#425851] hover:bg-[#F6F8F7]"
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>

        <div>
          {aba === "ESPECIALIDADES" && (
            <EspecialidadesClient
              principalInicial={clinica.especialidadePrincipal}
              ativasInicial={clinica.especialidadesAtivas}
            />
          )}

          {aba === "CLINICA" && (
            <form onSubmit={salvarClinica} className="space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-6">
              <h2 className="text-lg font-semibold text-[#11231E]">Dados da clínica</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Nome</label>
                  <input value={clinica.nome} onChange={(e) => setClinica({ ...clinica, nome: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#2A3E38]">CNPJ</label>
                  <input value={clinica.cnpj} onChange={(e) => setClinica({ ...clinica, cnpj: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Telefone</label>
                  <input value={clinica.telefone} onChange={(e) => setClinica({ ...clinica, telefone: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#2A3E38]">E-mail</label>
                  <input value={clinica.email} onChange={(e) => setClinica({ ...clinica, email: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                </div>
              </div>
              <button type="submit" disabled={salvando} className="rounded-lg bg-[#0F7659] px-5 py-2 text-sm font-medium text-white">
                {salvando ? "Salvando..." : "Salvar dados"}
              </button>
            </form>
          )}

          {aba === "UNIDADES" && (
            <div className="space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-6">
              <h2 className="text-lg font-semibold text-[#11231E]">Unidades e salas</h2>
              <div className="space-y-3">
                {unidades.map((u) => (
                  <div key={u.id} className="rounded-lg border border-[#E5EAE8] p-4">
                    <p className="font-semibold text-[#11231E]">{u.nome}</p>
                    <p className="mt-1 text-xs text-[#5C706A]">
                      Salas: {u.salas.map((s) => s.nome).join(", ") || "Nenhuma sala cadastrada"}
                    </p>
                  </div>
                ))}
              </div>
              <form onSubmit={criarUnidade} className="flex gap-2">
                <input required value={novaUnidade} onChange={(e) => setNovaUnidade(e.target.value)} placeholder="Nova unidade" className="flex-1 rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                <button type="submit" className="rounded-lg bg-[#0F7659] px-4 py-2 text-xs font-medium text-white">Adicionar unidade</button>
              </form>
              <form onSubmit={criarSala} className="flex flex-wrap gap-2">
                <select value={novaSala.unidadeId} onChange={(e) => setNovaSala({ ...novaSala, unidadeId: e.target.value })} className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm">
                  {unidades.map((u) => (<option key={u.id} value={u.id}>{u.nome}</option>))}
                </select>
                <input required value={novaSala.nome} onChange={(e) => setNovaSala({ ...novaSala, nome: e.target.value })} placeholder="Nome da sala" className="flex-1 rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                <button type="submit" className="rounded-lg bg-[#0B241E] px-4 py-2 text-xs font-medium text-white">Adicionar sala</button>
              </form>
            </div>
          )}

          {aba === "USUARIOS" && (
            <div className="space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-6">
              <h2 className="text-lg font-semibold text-[#11231E]">Usuários e permissões (RBAC)</h2>
              <div className="divide-y divide-[#EFF3F1]">
                {usuarios.map((u) => (
                  <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div>
                      <p className="font-medium text-[#11231E]">{u.nome}</p>
                      <p className="text-xs text-[#5C706A]">{u.email} · {formatarPapel(u.papel)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge label={u.ativo ? "Ativo" : "Inativo"} tone={u.ativo ? "green" : "gray"} />
                      <button type="button" onClick={() => alternarAtivoUsuario(u.id, u.ativo)} className="rounded-md border border-[#DCE3E0] px-2.5 py-1 text-xs">
                        {u.ativo ? "Desativar" : "Reativar"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={criarUsuario} className="grid gap-2 border-t border-[#EFF3F1] pt-4 sm:grid-cols-2">
                <input required placeholder="Nome" value={novoUsuario.nome} onChange={(e) => setNovoUsuario({ ...novoUsuario, nome: e.target.value })} className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                <input required type="email" placeholder="E-mail" value={novoUsuario.email} onChange={(e) => setNovoUsuario({ ...novoUsuario, email: e.target.value })} className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                <input required type="password" minLength={8} placeholder="Senha (mín. 8 caracteres)" value={novoUsuario.senha} onChange={(e) => setNovoUsuario({ ...novoUsuario, senha: e.target.value })} className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                <select value={novoUsuario.papel} onChange={(e) => setNovoUsuario({ ...novoUsuario, papel: e.target.value })} className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm">
                  <option value="RECEPCAO">Recepção</option>
                  <option value="PROFISSIONAL">Profissional</option>
                  <option value="FINANCEIRO">Financeiro</option>
                  <option value="GESTOR">Gestor(a)</option>
                </select>
                {novoUsuario.papel === "PROFISSIONAL" && (
                  <select required value={novoUsuario.profissionalId} onChange={(e) => setNovoUsuario({ ...novoUsuario, profissionalId: e.target.value })} className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm sm:col-span-2">
                    <option value="">Selecione o profissional vinculado *</option>
                    {profissionais.map((pr) => (<option key={pr.id} value={pr.id}>{pr.nome}</option>))}
                  </select>
                )}
                <button type="submit" className="rounded-lg bg-[#0F7659] px-4 py-2 text-xs font-medium text-white sm:col-span-2">Criar usuário</button>
              </form>
            </div>
          )}

          {aba === "SERVICOS" && (
            <div className="space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-6">
              <h2 className="text-lg font-semibold text-[#11231E]">Serviços e procedimentos</h2>
              <div className="divide-y divide-[#EFF3F1]">
                {servicos.map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-medium text-[#11231E]">{s.nome}</p>
                      <p className="text-xs text-[#5C706A]">{s.especialidade} · {s.duracaoMinutos} min</p>
                    </div>
                    <span className="font-semibold tabular-nums text-[#0F7659]">{formatarMoeda(s.valorCentavos)}</span>
                  </div>
                ))}
              </div>
              <form onSubmit={criarServico} className="grid gap-2 border-t border-[#EFF3F1] pt-4 sm:grid-cols-4">
                <input required placeholder="Nome do serviço" value={novoServico.nome} onChange={(e) => setNovoServico({ ...novoServico, nome: e.target.value })} className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm sm:col-span-2" />
                <input required placeholder="Valor (R$)" value={novoServico.valorReais} onChange={(e) => setNovoServico({ ...novoServico, valorReais: e.target.value })} className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                <button type="submit" className="rounded-lg bg-[#0F7659] px-4 py-2 text-xs font-medium text-white">Adicionar</button>
              </form>
            </div>
          )}

          {aba === "PAGAMENTOS" && (
            <div className="space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-6">
              <h2 className="text-lg font-semibold text-[#11231E]">Formas de pagamento aceitas</h2>
              <div className="flex flex-wrap gap-2">
                {["PIX", "CARTAO_CREDITO", "CARTAO_DEBITO", "BOLETO", "DINHEIRO", "TRANSFERENCIA"].map((fp) => {
                  const ativa = clinica.formasPagamentoAtivas.includes(fp);
                  return (
                    <button
                      key={fp}
                      type="button"
                      onClick={() =>
                        setClinica({
                          ...clinica,
                          formasPagamentoAtivas: ativa
                            ? clinica.formasPagamentoAtivas.filter((x) => x !== fp)
                            : [...clinica.formasPagamentoAtivas, fp],
                        })
                      }
                      className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                        ativa ? "border-[#0F7659] bg-[#E6F6EF] text-[#0F7659]" : "border-[#E5EAE8] text-[#5C706A]"
                      }`}
                    >
                      {fp}
                    </button>
                  );
                })}
              </div>
              <button type="button" onClick={() => salvarClinica()} className="rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white">
                Salvar formas de pagamento
              </button>
            </div>
          )}

          {aba === "INTEGRACOES" && (
            <div className="space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-6">
              <h2 className="text-lg font-semibold text-[#11231E]">Integração Fiscal — NexoFisc (AES-256-GCM)</h2>
              <p className="text-xs text-[#5C706A]">
                Credenciais exclusivas por clínica, cifradas em banco com AES-256-GCM. Nunca exibidas após salvas.
              </p>
              {credenciais.length > 0 && (
                <div className="space-y-2">
                  {credenciais.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-lg bg-[#F6F8F7] p-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#11231E]">{c.ambiente} · {c.apiUrl}</p>
                        <p className="font-mono text-[#5C706A]">Chave: {c.apiKeyMascara}</p>
                      </div>
                      <StatusBadge label={c.ativo ? "Configurada" : "Inativa"} tone={c.ativo ? "green" : "gray"} />
                    </div>
                  ))}
                </div>
              )}
              <form onSubmit={salvarCredencialFiscal} className="space-y-3 border-t border-[#EFF3F1] pt-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Ambiente</label>
                    <select value={credForm.ambiente} onChange={(e) => setCredForm({ ...credForm, ambiente: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm">
                      <option value="HOMOLOGACAO">Homologação</option>
                      <option value="PRODUCAO">Produção</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">URL da API NexoFisc</label>
                    <input required type="url" value={credForm.apiUrl} onChange={(e) => setCredForm({ ...credForm, apiUrl: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                  </div>
                </div>
                <input required type="password" placeholder="API Key NexoFisc (nfx_...)" value={credForm.apiKey} onChange={(e) => setCredForm({ ...credForm, apiKey: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                <input type="password" placeholder="Segredo HMAC Webhook (opcional, mín. 16 chars)" value={credForm.webhookSecret} onChange={(e) => setCredForm({ ...credForm, webhookSecret: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
                {credForm.ambiente === "PRODUCAO" && (
                  <label className="flex items-center gap-2 text-xs font-medium text-[#C62828]">
                    <input type="checkbox" checked={credForm.confirmarProducao} onChange={(e) => setCredForm({ ...credForm, confirmarProducao: e.target.checked })} />
                    Confirmo que desejo habilitar o ambiente de PRODUÇÃO para esta clínica
                  </label>
                )}
                <button type="submit" className="rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white">
                  Salvar credenciais cifradas
                </button>
              </form>
            </div>
          )}

          {aba === "PREFERENCIAS" && (
            <form onSubmit={salvarClinica} className="space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-6">
              <h2 className="text-lg font-semibold text-[#11231E]">Preferências operacionais</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Horário de abertura da agenda</label>
                  <input type="time" value={clinica.horarioAbertura} onChange={(e) => setClinica({ ...clinica, horarioAbertura: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm tabular-nums" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Horário de fechamento da agenda</label>
                  <input type="time" value={clinica.horarioFechamento} onChange={(e) => setClinica({ ...clinica, horarioFechamento: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm tabular-nums" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-[#11231E]">
                <input type="checkbox" checked={clinica.permiteEstoqueNegativo} onChange={(e) => setClinica({ ...clinica, permiteEstoqueNegativo: e.target.checked })} className="h-4 w-4 accent-[#0F7659]" />
                Permitir saldo negativo de estoque em saídas
              </label>
              <button type="submit" disabled={salvando} className="rounded-lg bg-[#0F7659] px-5 py-2 text-sm font-medium text-white">
                Salvar preferências
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
