"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Building2, CheckCircle2, Eye, PauseCircle, PlayCircle, Plus, Search, Upload } from "lucide-react";
import {
  EmptyState,
  FeedbackBanner,
  ModalDialog,
  PageHeader,
  StatusBadge,
  type BadgeTone,
} from "@/components/ui/primitives";
import { iniciaisNome, mascararCep, mascararCnpj, mascararCpf, mascararTelefone } from "@/lib/format";

interface ClinicaItem {
  id: string;
  nome: string;
  razaoSocial: string | null;
  cnpj: string | null;
  email: string | null;
  telefone: string | null;
  logoUrl: string | null;
  corPrimaria: string;
  planoCodigo: string;
  situacao: string;
  ativo: boolean;
  limiteUsuarios: number;
  limiteUnidades: number;
  criadoEm: string;
  _count: { usuarios: number; unidades: number };
}

interface PlanoOption {
  codigo: string;
  nome: string;
  limiteUsuariosPadrao: number;
  limiteUnidadesPadrao: number;
}

const BADGE_SITUACAO: Record<string, { label: string; tone: BadgeTone }> = {
  ATIVA: { label: "Ativa", tone: "green" },
  TRIAL: { label: "Trial", tone: "blue" },
  SUSPENSA: { label: "Suspensa", tone: "red" },
  INADIMPLENTE: { label: "Inadimplente", tone: "orange" },
  CANCELADA: { label: "Cancelada", tone: "gray" },
};

const ROTULO_PLANO: Record<string, string> = {
  ESSENCIAL: "Essencial",
  PROFISSIONAL: "Profissional",
  CLINICA_PLUS: "Clínica Plus",
  ENTERPRISE: "Enterprise",
};

const FORM_INICIAL = {
  // Etapa 1
  razaoSocial: "",
  nome: "",
  cnpj: "",
  inscricaoMunicipal: "",
  especialidadePrincipal: "Fisioterapia",
  tipoEstabelecimento: "Clínica",
  // Etapa 2
  corPrimaria: "#0F7659",
  corSecundaria: "#0B241E",
  // Etapa 3
  email: "",
  telefone: "",
  whatsapp: "",
  site: "",
  cep: "",
  endereco: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  uf: "",
  // Etapa 4
  responsavelNome: "",
  responsavelCpf: "",
  responsavelEmail: "",
  responsavelTelefone: "",
  responsavelCargo: "Diretor(a) Administrativo",
  // Etapa 5
  planoCodigo: "PROFISSIONAL",
  planoInicioEm: new Date().toISOString().slice(0, 10),
  planoVencimentoEm: "",
  limiteUsuarios: 15,
  limiteUnidades: 3,
  situacao: "ATIVA",
  observacoesAdmin: "",
  // Etapa 6
  adminNome: "",
  adminEmail: "",
  adminSenhaTemporaria: "",
};

export function EmpresasClient({
  planos,
  abrirNovoInicial = false,
}: {
  planos: PlanoOption[];
  abrirNovoInicial?: boolean;
}) {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [situacaoFiltro, setSituacaoFiltro] = useState("TODAS");
  const [planoFiltro, setPlanoFiltro] = useState("TODOS");
  const [page, setPage] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [totalRegistros, setTotalRegistros] = useState(0);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  // Wizard de cadastro em 6 etapas
  const [modalNovo, setModalNovo] = useState(abrirNovoInicial);
  const [etapa, setEtapa] = useState(1);
  const [form, setForm] = useState(FORM_INICIAL);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoEscuraFile, setLogoEscuraFile] = useState<File | null>(null);
  const [faviconFile, setFaviconFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [erroModal, setErroModal] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [credencialGerada, setCredencialGerada] = useState<{
    clinicaNome: string;
    adminEmail: string;
    senhaTemporaria: string;
  } | null>(null);

  // Modal confirmação suspender
  const [clinicaSuspender, setClinicaSuspender] = useState<ClinicaItem | null>(null);
  const [motivoSuspensao, setMotivoSuspensao] = useState("");
  const [operandoId, setOperandoId] = useState<string | null>(null);

  async function carregar(pagina = page) {
    setCarregando(true);
    try {
      const qs = new URLSearchParams({
        page: String(pagina),
        pageSize: "10",
        ...(busca.trim() ? { q: busca.trim() } : {}),
        ...(situacaoFiltro !== "TODAS" ? { situacao: situacaoFiltro } : {}),
        ...(planoFiltro !== "TODOS" ? { plano: planoFiltro } : {}),
      });
      const res = await fetch(`/api/super-admin/empresas?${qs.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Falha ao carregar clínicas." });
        return;
      }
      setClinicas(data.clinicas ?? []);
      setTotalPaginas(data.paginacao?.totalPaginas ?? 1);
      setTotalRegistros(data.paginacao?.total ?? 0);
    } catch {
      setFeedback({ tipo: "erro", texto: "Erro de rede ao consultar clínicas." });
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void carregar(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, situacaoFiltro, planoFiltro]);

  function onSelecionarLogo(file: File | null) {
    setErroModal(null);
    if (file && file.size > 5 * 1024 * 1024) {
      setErroModal("A logo principal excede o limite máximo de 5 MB.");
      setLogoFile(null);
      setLogoPreview(null);
      return;
    }
    setLogoFile(file);
    if (file) {
      const url = URL.createObjectURL(file);
      setLogoPreview(url);
    } else {
      setLogoPreview(null);
    }
  }

  function aoAlterarPlano(codigo: string) {
    const p = planos.find((x) => x.codigo === codigo);
    setForm((prev) => ({
      ...prev,
      planoCodigo: codigo,
      limiteUsuarios: p?.limiteUsuariosPadrao ?? prev.limiteUsuarios,
      limiteUnidades: p?.limiteUnidadesPadrao ?? prev.limiteUnidades,
    }));
  }

  async function enviarAsset(clinicaId: string, tipo: "logo" | "logoEscura" | "favicon", file: File) {
    const fd = new FormData();
    fd.append("tipo", tipo);
    fd.append("arquivo", file);
    const res = await fetch(`/api/super-admin/empresas/${clinicaId}/upload`, {
      method: "POST",
      body: fd,
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.erro ?? `Falha no upload de ${tipo}`);
    }
  }

  async function cadastrarClinica(e: FormEvent) {
    e.preventDefault();
    setErroModal(null);

    if (!form.razaoSocial.trim() || !form.nome.trim() || form.cnpj.replace(/\D/g, "").length !== 14) {
      setEtapa(1);
      setErroModal("Preencha Razão social, Nome fantasia e CNPJ válido (14 dígitos) na Etapa 1.");
      return;
    }
    if (!form.email.trim()) {
      setEtapa(3);
      setErroModal("Informe o e-mail institucional na Etapa 3.");
      return;
    }
    if (!form.adminNome.trim() || !form.adminEmail.trim()) {
      setEtapa(6);
      setErroModal("Informe nome e e-mail do primeiro administrador na Etapa 6.");
      return;
    }

    setSalvando(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/super-admin/empresas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setErroModal(data.erro ?? "Erro ao cadastrar clínica.");
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao cadastrar clínica." });
        return;
      }

      const clinicaId = data.clinica.id as string;
      const avisosUpload: string[] = [];
      for (const [tipo, arquivo] of [
        ["logo", logoFile],
        ["logoEscura", logoEscuraFile],
        ["favicon", faviconFile],
      ] as const) {
        if (arquivo) {
          try {
            await enviarAsset(clinicaId, tipo, arquivo);
          } catch (err) {
            avisosUpload.push(err instanceof Error ? err.message : `Erro no upload (${tipo})`);
          }
        }
      }

      setCredencialGerada({
        clinicaNome: data.clinica.nome,
        adminEmail: data.administrador.email,
        senhaTemporaria: data.senhaTemporariaGerada,
      });

      setModalNovo(false);
      setForm(FORM_INICIAL);
      setEtapa(1);
      setLogoFile(null);
      setLogoEscuraFile(null);
      setFaviconFile(null);
      setLogoPreview(null);
      setErroModal(null);
      setFeedback({
        tipo: avisosUpload.length > 0 ? "erro" : "sucesso",
        texto:
          avisosUpload.length > 0
            ? `Clínica criada, mas houve erro no upload: ${avisosUpload.join("; ")}`
            : `Clínica "${data.clinica.nome}" cadastrada com sucesso.`,
      });
      void carregar(1);
    } catch {
      setErroModal("Erro de rede ao cadastrar clínica.");
      setFeedback({ tipo: "erro", texto: "Erro de rede ao cadastrar clínica." });
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarSuspensao() {
    if (!clinicaSuspender) return;
    setOperandoId(clinicaSuspender.id);
    try {
      const res = await fetch(`/api/super-admin/empresas/${clinicaSuspender.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "SUSPENDER", motivoSuspensao }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Falha ao suspender clínica." });
        return;
      }
      setClinicaSuspender(null);
      setMotivoSuspensao("");
      setFeedback({
        tipo: "sucesso",
        texto: `Clínica "${clinicaSuspender.nome}" suspensa. Sessões operacionais revogadas sem apagar dados.`,
      });
      void carregar(page);
    } finally {
      setOperandoId(null);
    }
  }

  async function reativarClinica(c: ClinicaItem) {
    setOperandoId(c.id);
    try {
      const res = await fetch(`/api/super-admin/empresas/${c.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "REATIVAR" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Falha ao reativar clínica." });
        return;
      }
      setFeedback({ tipo: "sucesso", texto: `Clínica "${c.nome}" reativada com sucesso.` });
      void carregar(page);
    } finally {
      setOperandoId(null);
    }
  }

  const ETAPAS = [
    "1. Identificação",
    "2. Identidade visual",
    "3. Contato",
    "4. Responsável",
    "5. Plano",
    "6. Administrador",
  ];

  return (
    <div>
      <PageHeader
        titulo="Empresas / Clínicas"
        subtitulo={`${totalRegistros} clínica(s) registrada(s) na plataforma`}
        acao={
          <button
            type="button"
            data-testid="btn-nova-clinica"
            onClick={() => {
              setEtapa(1);
              setModalNovo(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            <Plus className="h-4 w-4" />
            Cadastrar clínica
          </button>
        }
      />

      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      {credencialGerada && (
        <div
          data-testid="box-credencial-admin"
          className="mb-4 rounded-xl border border-[#B8E6D4] bg-[#EDF9F4] p-4 text-xs text-[#0B241E]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F7659]" />
              <div>
                <p className="font-semibold">
                  Primeiro administrador criado para {credencialGerada.clinicaNome}
                </p>
                <p className="mt-1">
                  E-mail: <span className="font-mono font-semibold">{credencialGerada.adminEmail}</span>
                </p>
                <p className="mt-0.5">
                  Senha temporária (exibida apenas uma vez):{" "}
                  <span data-testid="senha-temp-gerada" className="rounded bg-white px-2 py-0.5 font-mono font-bold text-[#0F7659]">
                    {credencialGerada.senhaTemporaria}
                  </span>
                </p>
                <p className="mt-1 text-[#425851]">
                  O administrador será obrigado a alterar esta senha no primeiro login.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCredencialGerada(null)}
              className="rounded-md border border-[#B8E6D4] bg-white px-2.5 py-1 text-xs font-medium"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Filtros */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-[#E5EAE8] bg-white p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            void carregar(1);
          }}
          className="relative flex min-w-[220px] flex-1 items-center"
        >
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#7E928C]" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, razão social ou CNPJ..."
            className="w-full rounded-lg border border-[#DCE3E0] bg-[#F8FAF9] py-2 pl-9 pr-3 text-xs focus:border-[#0F7659] focus:bg-white focus:outline-none"
          />
        </form>

        <select
          aria-label="Filtrar por situação"
          value={situacaoFiltro}
          onChange={(e) => {
            setSituacaoFiltro(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#DCE3E0] bg-white px-3 py-2 text-xs"
        >
          <option value="TODAS">Todas situações</option>
          <option value="ATIVA">Ativa</option>
          <option value="TRIAL">Trial</option>
          <option value="SUSPENSA">Suspensa</option>
          <option value="INADIMPLENTE">Inadimplente</option>
          <option value="CANCELADA">Cancelada</option>
        </select>

        <select
          aria-label="Filtrar por plano"
          value={planoFiltro}
          onChange={(e) => {
            setPlanoFiltro(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#DCE3E0] bg-white px-3 py-2 text-xs"
        >
          <option value="TODOS">Todos os planos</option>
          {planos.map((p) => (
            <option key={p.codigo} value={p.codigo}>
              {p.nome}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => {
            setPage(1);
            void carregar(1);
          }}
          className="rounded-lg bg-[#0B241E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#14372E]"
        >
          Filtrar
        </button>
      </div>

      {carregando ? (
        <div className="rounded-xl border border-[#E5EAE8] bg-white p-8 text-center text-sm text-[#5C706A]">
          Carregando clínicas...
        </div>
      ) : clinicas.length === 0 ? (
        <EmptyState
          titulo="Nenhuma clínica encontrada"
          descricao="Ajuste os filtros ou clique em 'Cadastrar clínica' para registrar uma nova empresa."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] text-xs uppercase text-[#5C706A]">
              <tr>
                <th className="px-4 py-3 font-medium">Clínica</th>
                <th className="px-4 py-3 font-medium">CNPJ / Contato</th>
                <th className="px-4 py-3 font-medium">Plano</th>
                <th className="px-4 py-3 font-medium">Usuários</th>
                <th className="px-4 py-3 font-medium">Cadastro</th>
                <th className="px-4 py-3 font-medium">Situação</th>
                <th className="px-4 py-3 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3F1]">
              {clinicas.map((c) => {
                const badge = BADGE_SITUACAO[c.situacao] ?? { label: c.situacao, tone: "gray" as BadgeTone };
                return (
                  <tr key={c.id} className="hover:bg-[#F9FBFA]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {c.logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={c.logoUrl}
                            alt={`Logo ${c.nome}`}
                            className="h-9 w-9 shrink-0 rounded-lg border border-[#E5EAE8] bg-white object-contain p-0.5"
                          />
                        ) : (
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                            style={{ backgroundColor: c.corPrimaria || "#0F7659" }}
                          >
                            {iniciaisNome(c.nome)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#11231E]">{c.nome}</p>
                          <p className="truncate text-xs text-[#5C706A]">{c.razaoSocial || "—"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#425851]">
                      <p className="font-mono tabular-nums">{c.cnpj ? mascararCnpj(c.cnpj) : "—"}</p>
                      <p className="text-[#5C706A]">{c.email || "—"}</p>
                      {c.telefone && <p className="text-[#5C706A]">{c.telefone}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#11231E]">
                      {ROTULO_PLANO[c.planoCodigo] ?? c.planoCodigo}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[#425851]">
                      {c._count.usuarios} / {c.limiteUsuarios}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[#5C706A]">
                      {new Date(c.criadoEm).toLocaleDateString("pt-BR")}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={badge.label} tone={badge.tone} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <Link
                          href={`/super-admin/empresas/${c.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DCE3E0] px-2.5 py-1 text-xs font-medium text-[#11231E] hover:bg-[#F3F6F5]"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#0F7659]" />
                          Detalhes
                        </Link>
                        {c.situacao !== "SUSPENSA" ? (
                          <button
                            type="button"
                            disabled={operandoId === c.id}
                            onClick={() => setClinicaSuspender(c)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#F7C7C7] px-2.5 py-1 text-xs font-medium text-[#C62828] hover:bg-[#FEECEC] disabled:opacity-50"
                          >
                            <PauseCircle className="h-3.5 w-3.5" />
                            Suspender
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={operandoId === c.id}
                            onClick={() => reativarClinica(c)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#B8E6D4] px-2.5 py-1 text-xs font-medium text-[#0F7659] hover:bg-[#E6F6EF] disabled:opacity-50"
                          >
                            <PlayCircle className="h-3.5 w-3.5" />
                            Reativar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {totalPaginas > 1 && (
            <div className="flex items-center justify-between border-t border-[#EFF3F1] px-4 py-3 text-xs text-[#5C706A]">
              <span>
                Página {page} de {totalPaginas}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded border border-[#DCE3E0] px-2.5 py-1 disabled:opacity-40"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={page >= totalPaginas}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-[#DCE3E0] px-2.5 py-1 disabled:opacity-40"
                >
                  Próxima
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Wizard Cadastro em 6 Etapas */}
      <ModalDialog
        aberto={modalNovo}
        titulo="Cadastrar nova clínica na plataforma"
        onFechar={() => {
          setErroModal(null);
          setModalNovo(false);
        }}
      >
        {erroModal && (
          <div role="alert" className="mb-3 rounded-lg border border-[#F7C7C7] bg-[#FEECEC] px-3 py-2 text-xs font-medium text-[#C62828]">
            {erroModal}
          </div>
        )}

        <div className="mb-4 flex flex-wrap gap-1.5">
          {ETAPAS.map((label, idx) => {
            const num = idx + 1;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setEtapa(num)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                  etapa === num
                    ? "bg-[#0F7659] text-white"
                    : etapa > num
                      ? "bg-[#E6F6EF] text-[#0F7659]"
                      : "bg-[#F3F6F5] text-[#5C706A]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <form onSubmit={cadastrarClinica} className="space-y-3 text-xs">
          {etapa === 1 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-medium text-[#2A3E38]">Razão social *</label>
                <input
                  required
                  value={form.razaoSocial}
                  onChange={(e) => setForm({ ...form, razaoSocial: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Nome fantasia *</label>
                <input
                  required
                  value={form.nome}
                  onChange={(e) => setForm({ ...form, nome: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">CNPJ *</label>
                <input
                  required
                  value={form.cnpj}
                  onChange={(e) => setForm({ ...form, cnpj: mascararCnpj(e.target.value) })}
                  placeholder="00.000.000/0000-00"
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Inscrição municipal</label>
                <input
                  value={form.inscricaoMunicipal}
                  onChange={(e) => setForm({ ...form, inscricaoMunicipal: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Especialidade principal</label>
                <input
                  value={form.especialidadePrincipal}
                  onChange={(e) => setForm({ ...form, especialidadePrincipal: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-medium text-[#2A3E38]">Tipo de estabelecimento</label>
                <select
                  value={form.tipoEstabelecimento}
                  onChange={(e) => setForm({ ...form, tipoEstabelecimento: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                >
                  <option value="Clínica">Clínica</option>
                  <option value="Consultório">Consultório</option>
                  <option value="Centro de Reabilitação">Centro de Reabilitação</option>
                  <option value="Policlínica">Policlínica</option>
                </select>
              </div>
            </div>
          )}

          {etapa === 2 && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-[#2A3E38]">Cor primária</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={form.corPrimaria}
                      onChange={(e) => setForm({ ...form, corPrimaria: e.target.value })}
                      className="h-9 w-12 cursor-pointer rounded border border-[#D4DDD9]"
                    />
                    <input
                      value={form.corPrimaria}
                      onChange={(e) => setForm({ ...form, corPrimaria: e.target.value })}
                      className="w-full rounded-lg border border-[#D4DDD9] px-2.5 py-2 font-mono text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#2A3E38]">Cor secundária</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={form.corSecundaria}
                      onChange={(e) => setForm({ ...form, corSecundaria: e.target.value })}
                      className="h-9 w-12 cursor-pointer rounded border border-[#D4DDD9]"
                    />
                    <input
                      value={form.corSecundaria}
                      onChange={(e) => setForm({ ...form, corSecundaria: e.target.value })}
                      className="w-full rounded-lg border border-[#D4DDD9] px-2.5 py-2 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-dashed border-[#C7D6D0] bg-[#F8FAF9] p-3">
                <label className="mb-1 flex items-center gap-1.5 font-medium text-[#2A3E38]">
                  <Upload className="h-3.5 w-3.5 text-[#0F7659]" />
                  Logo principal (PNG, JPG, WEBP ou SVG · máx. 5 MB)
                </label>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.svg"
                  onChange={(e) => onSelecionarLogo(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs"
                />
                {logoPreview && (
                  <div className="mt-2 flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={logoPreview} alt="Pré-visualização da logo" className="h-12 rounded border bg-white p-1" />
                    <div>
                      <p className="text-[11px] font-medium text-[#0F7659]">Pré-visualização pronta para envio</p>
                      {logoFile && (
                        <p className="text-[10px] text-[#5C706A]">
                          {logoFile.name} ({Math.max(1, Math.round(logoFile.size / 1024))} KB)
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-[#2A3E38]">Logo fundo escuro (opcional)</label>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.svg"
                    onChange={(e) => setLogoEscuraFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#2A3E38]">Favicon (opcional)</label>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.svg"
                    onChange={(e) => setFaviconFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {etapa === 3 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">E-mail institucional *</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Telefone</label>
                <input
                  value={form.telefone}
                  onChange={(e) => setForm({ ...form, telefone: mascararTelefone(e.target.value) })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">WhatsApp</label>
                <input
                  value={form.whatsapp}
                  onChange={(e) => setForm({ ...form, whatsapp: mascararTelefone(e.target.value) })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Site</label>
                <input
                  value={form.site}
                  onChange={(e) => setForm({ ...form, site: e.target.value })}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">CEP</label>
                <input
                  value={form.cep}
                  onChange={(e) => setForm({ ...form, cep: mascararCep(e.target.value) })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Endereço</label>
                <input
                  value={form.endereco}
                  onChange={(e) => setForm({ ...form, endereco: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Número / Complemento</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Nº"
                    value={form.numero}
                    onChange={(e) => setForm({ ...form, numero: e.target.value })}
                    className="rounded-lg border border-[#D4DDD9] px-2.5 py-2 text-sm"
                  />
                  <input
                    placeholder="Compl."
                    value={form.complemento}
                    onChange={(e) => setForm({ ...form, complemento: e.target.value })}
                    className="rounded-lg border border-[#D4DDD9] px-2.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Bairro</label>
                <input
                  value={form.bairro}
                  onChange={(e) => setForm({ ...form, bairro: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Cidade</label>
                <input
                  value={form.cidade}
                  onChange={(e) => setForm({ ...form, cidade: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">UF</label>
                <input
                  maxLength={2}
                  value={form.uf}
                  onChange={(e) => setForm({ ...form, uf: e.target.value.toUpperCase() })}
                  placeholder="PB"
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 uppercase text-sm"
                />
              </div>
            </div>
          )}

          {etapa === 4 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-medium text-[#2A3E38]">Nome do responsável</label>
                <input
                  value={form.responsavelNome}
                  onChange={(e) => setForm({ ...form, responsavelNome: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">CPF</label>
                <input
                  value={form.responsavelCpf}
                  onChange={(e) => setForm({ ...form, responsavelCpf: mascararCpf(e.target.value) })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Cargo</label>
                <input
                  value={form.responsavelCargo}
                  onChange={(e) => setForm({ ...form, responsavelCargo: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">E-mail do responsável</label>
                <input
                  type="email"
                  value={form.responsavelEmail}
                  onChange={(e) => setForm({ ...form, responsavelEmail: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Telefone do responsável</label>
                <input
                  value={form.responsavelTelefone}
                  onChange={(e) => setForm({ ...form, responsavelTelefone: mascararTelefone(e.target.value) })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {etapa === 5 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Plano contratado</label>
                <select
                  value={form.planoCodigo}
                  onChange={(e) => aoAlterarPlano(e.target.value)}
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
                <label className="mb-1 block font-medium text-[#2A3E38]">Situação inicial</label>
                <select
                  value={form.situacao}
                  onChange={(e) => setForm({ ...form, situacao: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                >
                  <option value="ATIVA">Ativa</option>
                  <option value="TRIAL">Trial</option>
                  <option value="SUSPENSA">Suspensa</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Início do plano</label>
                <input
                  type="date"
                  value={form.planoInicioEm}
                  onChange={(e) => setForm({ ...form, planoInicioEm: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Vencimento</label>
                <input
                  type="date"
                  value={form.planoVencimentoEm}
                  onChange={(e) => setForm({ ...form, planoVencimentoEm: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Limite de usuários</label>
                <input
                  type="number"
                  min={1}
                  value={form.limiteUsuarios}
                  onChange={(e) => setForm({ ...form, limiteUsuarios: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Limite de unidades</label>
                <input
                  type="number"
                  min={1}
                  value={form.limiteUnidades}
                  onChange={(e) => setForm({ ...form, limiteUnidades: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-medium text-[#2A3E38]">Observações administrativas</label>
                <textarea
                  rows={2}
                  value={form.observacoesAdmin}
                  onChange={(e) => setForm({ ...form, observacoesAdmin: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {etapa === 6 && (
            <div className="space-y-3">
              <div className="rounded-lg border border-[#DCEEE7] bg-[#F2FAF6] p-3 text-[#2A3E38]">
                <p className="font-semibold text-[#0F7659]">Primeiro administrador da clínica (Papel: GESTOR)</p>
                <p className="mt-0.5 text-[11px]">
                  Vinculado exclusivamente à clínica recém-cadastrada. Troca de senha obrigatória no 1º acesso.
                </p>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Nome completo *</label>
                <input
                  required
                  value={form.adminNome}
                  onChange={(e) => setForm({ ...form, adminNome: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">E-mail de acesso *</label>
                <input
                  type="email"
                  required
                  value={form.adminEmail}
                  onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">
                  Senha temporária (opcional — deixe em branco para gerar automaticamente)
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={form.adminSenhaTemporaria}
                  onChange={(e) => setForm({ ...form, adminSenhaTemporaria: e.target.value })}
                  placeholder="Mínimo 8 caracteres ou automático"
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-[#EFF3F1] pt-3">
            <button
              type="button"
              disabled={etapa <= 1}
              onClick={() => setEtapa((e) => Math.max(1, e - 1))}
              className="rounded-lg border border-[#D4DDD9] px-3.5 py-2 text-xs font-medium disabled:opacity-40"
            >
              Anterior
            </button>

            <div className="flex gap-2">
              {etapa < 6 ? (
                <button
                  type="button"
                  onClick={() => setEtapa((e) => Math.min(6, e + 1))}
                  className="rounded-lg bg-[#0B241E] px-4 py-2 text-xs font-medium text-white"
                >
                  Próxima etapa
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={salvando}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-xs font-medium text-white hover:bg-[#0B5E46] disabled:opacity-50"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  {salvando ? "Cadastrando..." : "Concluir cadastro"}
                </button>
              )}
            </div>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Confirmação Suspensão */}
      <ModalDialog
        aberto={Boolean(clinicaSuspender)}
        titulo="Confirmar suspensão da clínica"
        onFechar={() => setClinicaSuspender(null)}
      >
        <div className="space-y-3 text-xs text-[#425851]">
          <p>
            Você está prestes a suspender{" "}
            <strong className="text-[#11231E]">{clinicaSuspender?.nome}</strong>. Todos os usuários da clínica terão suas
            sessões encerradas imediatamente, mas nenhum dado será apagado.
          </p>
          <div>
            <label className="mb-1 block font-medium text-[#2A3E38]">Motivo da suspensão</label>
            <input
              value={motivoSuspensao}
              onChange={(e) => setMotivoSuspensao(e.target.value)}
              placeholder="Ex.: Solicitação contratual ou pendência financeira"
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setClinicaSuspender(null)}
              className="rounded-lg border border-[#D4DDD9] px-4 py-2 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={operandoId !== null}
              onClick={confirmarSuspensao}
              className="rounded-lg bg-[#C62828] px-4 py-2 text-xs font-medium text-white hover:bg-[#A61E1E]"
            >
              {operandoId ? "Suspendendo..." : "Confirmar suspensão"}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
