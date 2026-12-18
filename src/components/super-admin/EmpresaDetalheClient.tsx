"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, PauseCircle, PlayCircle, Plus, Upload } from "lucide-react";
import { FeedbackBanner, PageHeader, StatusBadge, type BadgeTone } from "@/components/ui/primitives";
import { formatarPapel, mascararCep, mascararCnpj, mascararCpf, mascararTelefone } from "@/lib/format";

interface ClinicaDetalhe {
  id: string;
  nome: string;
  razaoSocial: string | null;
  cnpj: string | null;
  inscricaoMunicipal: string | null;
  tipoEstabelecimento: string;
  especialidadePrincipal: string;
  email: string | null;
  telefone: string | null;
  whatsapp: string | null;
  site: string | null;
  cep: string | null;
  endereco: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  responsavelNome: string | null;
  responsavelCpf: string | null;
  responsavelEmail: string | null;
  responsavelTelefone: string | null;
  responsavelCargo: string | null;
  logoUrl: string | null;
  logoEscuraUrl: string | null;
  faviconUrl: string | null;
  corPrimaria: string;
  corSecundaria: string;
  planoCodigo: string;
  planoInicioEm: string | null;
  planoVencimentoEm: string | null;
  limiteUsuarios: number;
  limiteUnidades: number;
  observacoesAdmin: string | null;
  situacao: string;
  ativo: boolean;
  motivoSuspensao: string | null;
  criadoEm: string;
  unidades: { id: string; nome: string; ativo: boolean; _count: { salas: number } }[];
  usuarios: {
    id: string;
    nome: string;
    email: string;
    papel: string;
    ativo: boolean;
    trocarSenhaObrigatorio: boolean;
    ultimoAcessoEm: string | null;
    criadoEm: string;
  }[];
  auditorias: {
    id: string;
    operacao: string;
    entidade: string;
    resultado: string;
    criadoEm: string;
  }[];
  _count: { pacientes: number; profissionais: number; agendamentos: number; sessoes: number };
}

const BADGE_SITUACAO: Record<string, { label: string; tone: BadgeTone }> = {
  ATIVA: { label: "Ativa", tone: "green" },
  TRIAL: { label: "Trial", tone: "blue" },
  SUSPENSA: { label: "Suspensa", tone: "red" },
  INADIMPLENTE: { label: "Inadimplente", tone: "orange" },
  CANCELADA: { label: "Cancelada", tone: "gray" },
};

export function EmpresaDetalheClient({
  clinicaInicial,
  planos,
}: {
  clinicaInicial: ClinicaDetalhe;
  planos: { codigo: string; nome: string }[];
}) {
  const [clinica, setClinica] = useState(clinicaInicial);
  const [aba, setAba] = useState<"DADOS" | "IDENTIDADE" | "USUARIOS" | "PLANO" | "HISTORICO" | "CONFIG">("DADOS");
  const [salvando, setSalvando] = useState(false);
  const [enviandoLogo, setEnviandoLogo] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Partial<Record<"logo" | "logoEscura" | "favicon", { file: File; url: string }>>>({});
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  const [novoUser, setNovoUser] = useState({ nome: "", email: "", papel: "GESTOR" });
  const [senhaGeradaUser, setSenhaGeradaUser] = useState<string | null>(null);

  async function recarregar() {
    const res = await fetch(`/api/super-admin/empresas/${clinica.id}`, { cache: "no-store" });
    if (res.ok) setClinica(await res.json());
  }

  async function salvarDados(e: FormEvent, acao: "EDITAR" | "ALTERAR_PLANO" = "EDITAR") {
    e.preventDefault();
    setSalvando(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/super-admin/empresas/${clinica.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acao,
          nome: clinica.nome,
          razaoSocial: clinica.razaoSocial,
          cnpj: clinica.cnpj,
          inscricaoMunicipal: clinica.inscricaoMunicipal,
          especialidadePrincipal: clinica.especialidadePrincipal,
          tipoEstabelecimento: clinica.tipoEstabelecimento,
          email: clinica.email,
          telefone: clinica.telefone,
          whatsapp: clinica.whatsapp,
          site: clinica.site,
          cep: clinica.cep,
          endereco: clinica.endereco,
          numero: clinica.numero,
          complemento: clinica.complemento,
          bairro: clinica.bairro,
          cidade: clinica.cidade,
          uf: clinica.uf,
          responsavelNome: clinica.responsavelNome,
          responsavelCpf: clinica.responsavelCpf,
          responsavelEmail: clinica.responsavelEmail,
          responsavelTelefone: clinica.responsavelTelefone,
          responsavelCargo: clinica.responsavelCargo,
          corPrimaria: clinica.corPrimaria,
          corSecundaria: clinica.corSecundaria,
          planoCodigo: clinica.planoCodigo,
          planoInicioEm: clinica.planoInicioEm ? clinica.planoInicioEm.slice(0, 10) : null,
          planoVencimentoEm: clinica.planoVencimentoEm ? clinica.planoVencimentoEm.slice(0, 10) : null,
          limiteUsuarios: clinica.limiteUsuarios,
          limiteUnidades: clinica.limiteUnidades,
          situacao: clinica.situacao,
          observacoesAdmin: clinica.observacoesAdmin,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao atualizar clínica." });
        return;
      }
      setFeedback({ tipo: "sucesso", texto: "Alterações salvas e registradas na auditoria." });
      await recarregar();
    } finally {
      setSalvando(false);
    }
  }

  function selecionarPreview(tipo: "logo" | "logoEscura" | "favicon", file: File | null) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ tipo: "erro", texto: "O arquivo excede o limite máximo de 5 MB." });
      return;
    }
    setFeedback(null);
    const previewUrl = URL.createObjectURL(file);
    setPreviews((prev) => ({ ...prev, [tipo]: { file, url: previewUrl } }));
  }

  async function uploadAsset(tipo: "logo" | "logoEscura" | "favicon", file: File | null) {
    if (!file) return;
    setEnviandoLogo(tipo);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("tipo", tipo);
      fd.append("arquivo", file);
      const res = await fetch(`/api/super-admin/empresas/${clinica.id}/upload`, {
        method: "POST",
        body: fd,
      });
      const text = await res.text();
      let data: { ok?: boolean; url?: string; erro?: string } = {};
      try {
        data = JSON.parse(text);
      } catch {
        data = { erro: `Resposta inesperada do servidor (HTTP ${res.status}).` };
      }
      if (!res.ok || !data.url) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Falha ao enviar imagem." });
        return;
      }

      // Atualiza imediatamente o estado local com a nova URL persistida
      setClinica((prev) => ({
        ...prev,
        ...(tipo === "logo"
          ? { logoUrl: data.url! }
          : tipo === "logoEscura"
            ? { logoEscuraUrl: data.url! }
            : { faviconUrl: data.url! }),
      }));
      setPreviews((prev) => {
        const next = { ...prev };
        delete next[tipo];
        return next;
      });
      setFeedback({ tipo: "sucesso", texto: "Imagem enviada e atualizada com sucesso." });
      await recarregar();
    } catch {
      setFeedback({ tipo: "erro", texto: "Erro de conexão ao enviar imagem." });
    } finally {
      setEnviandoLogo(null);
    }
  }

  async function alternarSuspensao(suspender: boolean) {
    setSalvando(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/super-admin/empresas/${clinica.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acao: suspender ? "SUSPENDER" : "REATIVAR",
          motivoSuspensao: suspender ? "Suspensão administrativa via painel." : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao alterar situação." });
        return;
      }
      setFeedback({
        tipo: "sucesso",
        texto: suspender
          ? "Clínica suspensa e sessões revogadas. Os dados foram preservados."
          : "Clínica reativada com sucesso.",
      });
      await recarregar();
    } finally {
      setSalvando(false);
    }
  }

  async function criarUsuarioClinica(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setFeedback(null);
    setSenhaGeradaUser(null);
    try {
      const res = await fetch("/api/super-admin/usuarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...novoUser, clinicaId: clinica.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao criar usuário." });
        return;
      }
      setSenhaGeradaUser(`${data.usuario.email} — Senha temporária: ${data.senhaTemporariaGerada}`);
      setNovoUser({ nome: "", email: "", papel: "GESTOR" });
      setFeedback({ tipo: "sucesso", texto: "Usuário criado com troca obrigatória de senha." });
      await recarregar();
    } finally {
      setSalvando(false);
    }
  }

  const badge = BADGE_SITUACAO[clinica.situacao] ?? { label: clinica.situacao, tone: "gray" as BadgeTone };

  return (
    <div>
      <div className="mb-3">
        <Link
          href="/super-admin/empresas"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F7659] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar para Empresas / Clínicas
        </Link>
      </div>

      <PageHeader
        titulo={clinica.nome}
        subtitulo={`${clinica.razaoSocial || "Sem razão social"} · CNPJ ${clinica.cnpj ? mascararCnpj(clinica.cnpj) : "não informado"}`}
        acao={
          <div className="flex items-center gap-2">
            <StatusBadge label={badge.label} tone={badge.tone} />
            {clinica.situacao !== "SUSPENSA" ? (
              <button
                type="button"
                disabled={salvando}
                onClick={() => alternarSuspensao(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#F7C7C7] bg-white px-3 py-1.5 text-xs font-medium text-[#C62828] hover:bg-[#FEECEC]"
              >
                <PauseCircle className="h-4 w-4" /> Suspender
              </button>
            ) : (
              <button
                type="button"
                disabled={salvando}
                onClick={() => alternarSuspensao(false)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F7659] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0B5E46]"
              >
                <PlayCircle className="h-4 w-4" /> Reativar
              </button>
            )}
          </div>
        }
      />

      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      <div className="mb-5 flex flex-wrap gap-2">
        {(
          [
            ["DADOS", "Dados cadastrais"],
            ["IDENTIDADE", "Identidade visual"],
            ["USUARIOS", `Usuários (${clinica.usuarios.length})`],
            ["PLANO", "Plano e assinatura"],
            ["HISTORICO", `Histórico (${clinica.auditorias.length})`],
            ["CONFIG", "Configurações"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setAba(id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              aba === id ? "bg-[#0B241E] text-white" : "border border-[#E5EAE8] bg-white text-[#425851]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {aba === "DADOS" && (
        <form onSubmit={(e) => salvarDados(e, "EDITAR")} className="space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-5 text-xs">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">Nome fantasia *</label>
              <input
                required
                value={clinica.nome}
                onChange={(e) => setClinica({ ...clinica, nome: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">Razão social</label>
              <input
                value={clinica.razaoSocial ?? ""}
                onChange={(e) => setClinica({ ...clinica, razaoSocial: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">CNPJ</label>
              <input
                value={clinica.cnpj ? mascararCnpj(clinica.cnpj) : ""}
                onChange={(e) => setClinica({ ...clinica, cnpj: mascararCnpj(e.target.value) })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">E-mail institucional</label>
              <input
                type="email"
                value={clinica.email ?? ""}
                onChange={(e) => setClinica({ ...clinica, email: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">Telefone</label>
              <input
                value={clinica.telefone ?? ""}
                onChange={(e) => setClinica({ ...clinica, telefone: mascararTelefone(e.target.value) })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">WhatsApp</label>
              <input
                value={clinica.whatsapp ?? ""}
                onChange={(e) => setClinica({ ...clinica, whatsapp: mascararTelefone(e.target.value) })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">CEP</label>
              <input
                value={clinica.cep ? mascararCep(clinica.cep) : ""}
                onChange={(e) => setClinica({ ...clinica, cep: mascararCep(e.target.value) })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">Endereço</label>
              <input
                value={clinica.endereco ?? ""}
                onChange={(e) => setClinica({ ...clinica, endereco: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">Cidade / UF</label>
              <div className="grid grid-cols-[1fr_70px] gap-2">
                <input
                  value={clinica.cidade ?? ""}
                  onChange={(e) => setClinica({ ...clinica, cidade: e.target.value })}
                  className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
                <input
                  maxLength={2}
                  value={clinica.uf ?? ""}
                  onChange={(e) => setClinica({ ...clinica, uf: e.target.value.toUpperCase() })}
                  className="rounded-lg border border-[#D4DDD9] px-2 py-2 uppercase text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">Responsável</label>
              <input
                value={clinica.responsavelNome ?? ""}
                onChange={(e) => setClinica({ ...clinica, responsavelNome: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">CPF do responsável</label>
              <input
                value={clinica.responsavelCpf ? mascararCpf(clinica.responsavelCpf) : ""}
                onChange={(e) => setClinica({ ...clinica, responsavelCpf: mascararCpf(e.target.value) })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">E-mail do responsável</label>
              <input
                type="email"
                value={clinica.responsavelEmail ?? ""}
                onChange={(e) => setClinica({ ...clinica, responsavelEmail: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-[#EFF3F1] pt-3">
            <button
              type="submit"
              disabled={salvando}
              className="rounded-lg bg-[#0F7659] px-4 py-2 text-xs font-medium text-white hover:bg-[#0B5E46]"
            >
              {salvando ? "Salvando..." : "Salvar dados cadastrais"}
            </button>
          </div>
        </form>
      )}

      {aba === "IDENTIDADE" && (
        <div className="space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-5 text-xs">
          <div className="grid gap-4 md:grid-cols-3">
            {(
              [
                { tipo: "logo", titulo: "Logo principal", url: clinica.logoUrl, fundo: "bg-white" },
                { tipo: "logoEscura", titulo: "Logo fundo escuro", url: clinica.logoEscuraUrl, fundo: "bg-[#0B241E]" },
                { tipo: "favicon", titulo: "Favicon", url: clinica.faviconUrl, fundo: "bg-[#F6F8F7]" },
              ] as const
            ).map((item) => {
              const pendente = previews[item.tipo];
              const srcExibido = pendente?.url || item.url;
              return (
                <div key={item.tipo} className="rounded-xl border border-[#E5EAE8] p-4">
                  <p className="font-semibold text-[#11231E]">{item.titulo}</p>
                  <div className={`mt-3 flex h-24 items-center justify-center rounded-lg border border-[#E5EAE8] p-3 ${item.fundo}`}>
                    {srcExibido ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={srcExibido}
                        alt={item.titulo}
                        data-testid={`img-${item.tipo}`}
                        className="max-h-16 max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[11px] text-[#7E928C]">Nenhuma imagem enviada</span>
                    )}
                  </div>
                  {pendente && (
                    <p className="mt-2 truncate text-[11px] text-[#0F7659]">
                      Pré-visualização: {pendente.file.name}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCE3E0] px-3 py-1.5 text-xs font-medium text-[#11231E] hover:bg-[#F3F6F5]">
                      <Upload className="h-3.5 w-3.5 text-[#0F7659]" />
                      Selecionar imagem
                      <input
                        type="file"
                        data-testid={`input-${item.tipo}`}
                        accept=".png,.jpg,.jpeg,.webp,.svg"
                        className="hidden"
                        onChange={(e) => {
                          selecionarPreview(item.tipo, e.target.files?.[0] ?? null);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {pendente && (
                      <button
                        type="button"
                        data-testid={`btn-enviar-${item.tipo}`}
                        disabled={enviandoLogo === item.tipo}
                        onClick={() => uploadAsset(item.tipo, pendente.file)}
                        className="rounded-lg bg-[#0F7659] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0B5E46] disabled:opacity-50"
                      >
                        {enviandoLogo === item.tipo ? "Enviando..." : "Salvar imagem"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={(e) => salvarDados(e, "EDITAR")} className="flex flex-wrap items-end gap-4 border-t border-[#EFF3F1] pt-4">
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">Cor primária</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={clinica.corPrimaria}
                  onChange={(e) => setClinica({ ...clinica, corPrimaria: e.target.value })}
                  className="h-9 w-12 rounded border"
                />
                <input
                  value={clinica.corPrimaria}
                  onChange={(e) => setClinica({ ...clinica, corPrimaria: e.target.value })}
                  className="w-28 rounded-lg border border-[#D4DDD9] px-2.5 py-2 font-mono text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">Cor secundária</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={clinica.corSecundaria}
                  onChange={(e) => setClinica({ ...clinica, corSecundaria: e.target.value })}
                  className="h-9 w-12 rounded border"
                />
                <input
                  value={clinica.corSecundaria}
                  onChange={(e) => setClinica({ ...clinica, corSecundaria: e.target.value })}
                  className="w-28 rounded-lg border border-[#D4DDD9] px-2.5 py-2 font-mono text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={salvando}
              className="rounded-lg bg-[#0F7659] px-4 py-2 text-xs font-medium text-white"
            >
              Salvar cores
            </button>
          </form>
        </div>
      )}

      {aba === "USUARIOS" && (
        <div className="space-y-4">
          {senhaGeradaUser && (
            <div className="rounded-xl border border-[#B8E6D4] bg-[#EDF9F4] p-3 text-xs font-mono text-[#0B241E]">
              {senhaGeradaUser}
            </div>
          )}

          <form onSubmit={criarUsuarioClinica} className="flex flex-wrap gap-2 rounded-xl border border-[#E5EAE8] bg-white p-4">
            <input
              required
              placeholder="Nome completo"
              value={novoUser.nome}
              onChange={(e) => setNovoUser({ ...novoUser, nome: e.target.value })}
              className="min-w-[180px] flex-1 rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="E-mail"
              value={novoUser.email}
              onChange={(e) => setNovoUser({ ...novoUser, email: e.target.value })}
              className="min-w-[200px] flex-1 rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
            <select
              value={novoUser.papel}
              onChange={(e) => setNovoUser({ ...novoUser, papel: e.target.value })}
              className="rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            >
              <option value="GESTOR">Administrador / Gestor</option>
              <option value="PROFISSIONAL">Profissional</option>
              <option value="RECEPCAO">Recepção</option>
              <option value="FINANCEIRO">Financeiro</option>
            </select>
            <button
              type="submit"
              disabled={salvando}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F7659] px-4 py-2 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Adicionar usuário
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] uppercase text-[#5C706A]">
                <tr>
                  <th className="px-4 py-3">Nome / E-mail</th>
                  <th className="px-4 py-3">Papel</th>
                  <th className="px-4 py-3">Situação</th>
                  <th className="px-4 py-3">Último acesso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF3F1]">
                {clinica.usuarios.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#11231E]">{u.nome}</p>
                      <p className="text-[#5C706A]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">{formatarPapel(u.papel)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge label={u.ativo ? "Ativo" : "Suspenso"} tone={u.ativo ? "green" : "red"} />
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#5C706A]">
                      {u.ultimoAcessoEm ? new Date(u.ultimoAcessoEm).toLocaleString("pt-BR") : "Nunca acessou"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {aba === "PLANO" && (
        <form onSubmit={(e) => salvarDados(e, "ALTERAR_PLANO")} className="space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-5 text-xs">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">Plano</label>
              <select
                value={clinica.planoCodigo}
                onChange={(e) => setClinica({ ...clinica, planoCodigo: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              >
                {planos.map((p) => (
                  <option key={p.codigo} value={p.codigo}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">Limite de usuários</label>
              <input
                type="number"
                min={1}
                value={clinica.limiteUsuarios}
                onChange={(e) => setClinica({ ...clinica, limiteUsuarios: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#2A3E38]">Limite de unidades</label>
              <input
                type="number"
                min={1}
                value={clinica.limiteUnidades}
                onChange={(e) => setClinica({ ...clinica, limiteUnidades: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block font-medium text-[#2A3E38]">Observações administrativas</label>
              <textarea
                rows={3}
                value={clinica.observacoesAdmin ?? ""}
                onChange={(e) => setClinica({ ...clinica, observacoesAdmin: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={salvando} className="rounded-lg bg-[#0F7659] px-4 py-2 text-xs font-medium text-white">
              Salvar plano e limites
            </button>
          </div>
        </form>
      )}

      {aba === "HISTORICO" && (
        <div className="divide-y divide-[#EFF3F1] rounded-xl border border-[#E5EAE8] bg-white p-5 text-xs">
          {clinica.auditorias.length === 0 ? (
            <p className="text-[#5C706A]">Sem eventos de auditoria registrados.</p>
          ) : (
            clinica.auditorias.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-semibold text-[#11231E]">{a.operacao}</p>
                  <p className="text-[#5C706A]">
                    {a.entidade} · <span className="tabular-nums">{new Date(a.criadoEm).toLocaleString("pt-BR")}</span>
                  </p>
                </div>
                <StatusBadge label={a.resultado} tone={a.resultado === "SUCESSO" ? "green" : "orange"} />
              </div>
            ))
          )}
        </div>
      )}

      {aba === "CONFIG" && (
        <div className="space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-5 text-xs">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg bg-[#F8FAF9] p-3">
              <p className="text-[#5C706A]">Pacientes</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-[#11231E]">{clinica._count.pacientes}</p>
            </div>
            <div className="rounded-lg bg-[#F8FAF9] p-3">
              <p className="text-[#5C706A]">Profissionais</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-[#11231E]">{clinica._count.profissionais}</p>
            </div>
            <div className="rounded-lg bg-[#F8FAF9] p-3">
              <p className="text-[#5C706A]">Agendamentos</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-[#11231E]">{clinica._count.agendamentos}</p>
            </div>
            <div className="rounded-lg bg-[#F8FAF9] p-3">
              <p className="text-[#5C706A]">Sessões ativas</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-[#11231E]">{clinica._count.sessoes}</p>
            </div>
          </div>

          <div>
            <p className="font-semibold text-[#11231E]">Unidades ({clinica.unidades.length})</p>
            <div className="mt-2 space-y-1.5">
              {clinica.unidades.map((u) => (
                <div key={u.id} className="flex items-center justify-between rounded-lg border border-[#EFF3F1] px-3 py-2">
                  <span>{u.nome}</span>
                  <span className="text-[#5C706A]">{u._count.salas} sala(s)</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
