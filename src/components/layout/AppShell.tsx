"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  FileSpreadsheet,
  FileText,
  Layers,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings2,
  Stethoscope,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { formatarPapel, iniciaisNome } from "@/lib/format";

const NAV_ITEMS = [
  { href: "/", label: "Visão geral", icon: LayoutGrid, papeis: ["GESTOR", "PROFISSIONAL", "RECEPCAO", "FINANCEIRO"] },
  { href: "/agenda", label: "Agenda", icon: Calendar, papeis: ["GESTOR", "PROFISSIONAL", "RECEPCAO"] },
  { href: "/pacientes", label: "Pacientes", icon: Users, papeis: ["GESTOR", "PROFISSIONAL", "RECEPCAO", "FINANCEIRO"] },
  { href: "/atendimentos", label: "Atendimentos", icon: Activity, papeis: ["GESTOR", "PROFISSIONAL", "RECEPCAO"] },
  { href: "/chamadas", label: "Painel de Chamadas", icon: Megaphone, papeis: ["GESTOR", "PROFISSIONAL", "RECEPCAO"] },
  { href: "/prontuarios", label: "Prontuários", icon: FileText, papeis: ["GESTOR", "PROFISSIONAL"] },
  { href: "/tratamentos", label: "Tratamentos", icon: Layers, papeis: ["GESTOR", "PROFISSIONAL", "RECEPCAO", "FINANCEIRO"] },
  { href: "/profissionais", label: "Profissionais", icon: Stethoscope, papeis: ["GESTOR", "PROFISSIONAL", "RECEPCAO", "FINANCEIRO"] },
  { href: "/financeiro", label: "Financeiro", icon: Wallet, papeis: ["GESTOR", "FINANCEIRO"] },
  { href: "/produtos", label: "Produtos e estoque", icon: Package, papeis: ["GESTOR", "PROFISSIONAL", "RECEPCAO", "FINANCEIRO"] },
  { href: "/fiscal", label: "Fiscal", icon: FileSpreadsheet, papeis: ["GESTOR", "FINANCEIRO"] },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3, papeis: ["GESTOR", "PROFISSIONAL", "RECEPCAO", "FINANCEIRO"] },
  { href: "/configuracoes", label: "Configurações", icon: Settings2, papeis: ["GESTOR"] },
];

interface AppShellProps {
  children: ReactNode;
  usuario: { nome: string; papel: string };
  clinica: {
    nome: string;
    especialidadePrincipal: string;
    logoUrl?: string | null;
    logoEscuraUrl?: string | null;
    corPrimaria?: string;
  };
  unidadeNome: string;
}

interface ResultadoBusca {
  tipo: string;
  titulo: string;
  subtitulo: string;
  href: string;
}

interface AlertaItem {
  id: string;
  nivel: "orange" | "red" | "blue";
  titulo: string;
  detalhe: string;
  href: string;
}

export function AppShell({ children, usuario, clinica, unidadeNome }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [recolhido, setRecolhido] = useState(false);
  const [drawerMobile, setDrawerMobile] = useState(false);
  const [busca, setBusca] = useState("");
  const [resultados, setResultados] = useState<ResultadoBusca[]>([]);
  const [alertas, setAlertas] = useState<AlertaItem[]>([]);
  const [notificacoesAbertas, setNotificacoesAbertas] = useState(false);

  const itensVisiveis = NAV_ITEMS.filter((i) => i.papeis.includes(usuario.papel));

  useEffect(() => {
    setDrawerMobile(false);
    setResultados([]);
    setNotificacoesAbertas(false);
  }, [pathname]);

  useEffect(() => {
    fetch("/api/notificacoes")
      .then((r) => (r.ok ? r.json() : { alertas: [] }))
      .then((d) => setAlertas(Array.isArray(d.alertas) ? d.alertas : []))
      .catch(() => undefined);
  }, [pathname]);

  useEffect(() => {
    const q = busca.trim();
    if (q.length < 2) {
      setResultados([]);
      return;
    }
    const t = setTimeout(() => {
      fetch(`/api/busca?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : { resultados: [] }))
        .then((d) => setResultados(Array.isArray(d.resultados) ? d.resultados : []))
        .catch(() => undefined);
    }, 220);
    return () => clearTimeout(t);
  }, [busca]);

  async function sair() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function renderNav(mobile = false) {
    return (
      <>
        <div className="flex items-center justify-between px-4 py-5">
          <div className="flex min-w-0 items-center gap-2.5">
            {clinica.logoEscuraUrl || clinica.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={clinica.logoEscuraUrl || clinica.logoUrl || ""}
                alt={`Logo ${clinica.nome}`}
                className="h-8 max-w-[140px] shrink-0 rounded object-contain"
              />
            ) : (
              <>
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: clinica.corPrimaria || "#16A37A" }}
                >
                  <Activity className="h-4 w-4" />
                </div>
                {(!recolhido || mobile) && (
                  <span className="truncate text-base font-semibold tracking-tight text-white">
                    Nexo<span className="text-[#4EE1B2]">Clínica</span>
                  </span>
                )}
              </>
            )}
          </div>
          {mobile && (
            <button
              type="button"
              onClick={() => setDrawerMobile(false)}
              aria-label="Fechar menu"
              className="rounded-lg p-1 text-[#9AB8AE] hover:bg-[#14372E] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {!mobile && (
          <button
            type="button"
            onClick={() => setRecolhido((v) => !v)}
            className="mx-3 mb-3 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-[#9AB8AE] hover:bg-[#14372E] hover:text-white"
          >
            {recolhido ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            {!recolhido && <span>Recolher menu</span>}
          </button>
        )}

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5" aria-label="Navegação principal">
          {itensVisiveis.map(({ href, label, icon: Icon }) => {
            const ativo = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                  ativo
                    ? "bg-[#144437] font-medium text-white"
                    : "text-[#B6D0C7] hover:bg-[#12342B] hover:text-white"
                }`}
                title={!mobile && recolhido ? label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {(!recolhido || mobile) && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </nav>

        {(!recolhido || mobile) && (
          <div className="m-3 rounded-xl bg-[#102E26] p-3 text-xs">
            <p className="truncate font-medium text-white">{clinica.nome}</p>
            <p className="mt-1 text-[#9AB8AE]">Especialidade ativa</p>
            <span className="mt-1.5 inline-block rounded-md bg-[#144437] px-2 py-0.5 text-[11px] font-medium text-[#7EF0CA]">
              {clinica.especialidadePrincipal}
            </span>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F6F8F7]">
      {/* Sidebar Desktop */}
      <aside
        className={`hidden md:flex md:flex-col bg-[#0B241E] text-[#CFE2DC] transition-all duration-200 ${
          recolhido ? "md:w-[72px]" : "md:w-[236px]"
        } shrink-0`}
      >
        {renderNav(false)}
      </aside>

      {/* Drawer Mobile */}
      {drawerMobile && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerMobile(false);
          }}
        >
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerMobile(false)} />
          <aside className="relative z-10 flex w-[260px] flex-col bg-[#0B241E] text-[#CFE2DC] shadow-2xl">
            {renderNav(true)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-[#E5EAE8] bg-white px-4 py-2 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerMobile(true)}
              aria-label="Abrir menu"
              className="rounded-lg border border-[#E5EAE8] p-2 text-[#11231E] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7E928C]" />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar paciente, CPF ou agenda..."
                aria-label="Busca global"
                className="w-full rounded-lg border border-[#DCE3E0] bg-[#F8FAF9] py-2 pl-9 pr-3 text-sm text-[#11231E] placeholder:text-[#7E928C] focus:border-[#0F7659] focus:bg-white focus:outline-none"
              />
              {resultados.length > 0 && (
                <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-[#E5EAE8] bg-white p-1.5 shadow-lg">
                  {resultados.map((r, idx) => (
                    <Link
                      key={`${r.href}-${idx}`}
                      href={r.href}
                      onClick={() => {
                        setBusca("");
                        setResultados([]);
                      }}
                      className="block rounded-lg px-3 py-2 hover:bg-[#F3FAF7]"
                    >
                      <p className="text-xs font-semibold text-[#11231E]">
                        <span className="mr-1.5 text-[#0F7659]">[{r.tipo}]</span>
                        {r.titulo}
                      </p>
                      <p className="text-[11px] text-[#5C706A]">{r.subtitulo}</p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden rounded-lg border border-[#DCE3E0] bg-white px-3 py-1.5 text-xs font-medium text-[#2A3E38] lg:inline-block">
              {unidadeNome}
            </span>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificacoesAbertas((v) => !v)}
                className="relative rounded-lg border border-[#E5EAE8] p-2 text-[#425851] hover:bg-[#F6F8F7]"
                aria-label="Notificações"
              >
                <Bell className="h-4 w-4" />
                {alertas.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C2590A] px-1 text-[10px] font-semibold text-white">
                    {alertas.length}
                  </span>
                )}
              </button>

              {notificacoesAbertas && (
                <div className="absolute right-0 top-11 z-40 w-72 rounded-xl border border-[#E5EAE8] bg-white p-3 shadow-xl">
                  <p className="mb-2 text-xs font-semibold text-[#11231E]">Notificações</p>
                  {alertas.length === 0 ? (
                    <p className="text-xs text-[#5C706A]">Nenhum alerta pendente no momento.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {alertas.map((a) => (
                        <Link
                          key={a.id}
                          href={a.href}
                          onClick={() => setNotificacoesAbertas(false)}
                          className="block rounded-lg bg-[#F8FAF9] p-2 hover:bg-[#EDF8F3]"
                        >
                          <p className="text-xs font-semibold text-[#11231E]">{a.titulo}</p>
                          <p className="text-[11px] text-[#5C706A]">{a.detalhe}</p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 border-l border-[#E5EAE8] pl-2 sm:pl-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E6F6EF] text-xs font-semibold text-[#0F7659]">
                {iniciaisNome(usuario.nome)}
              </div>
              <div className="hidden text-left leading-tight sm:block">
                <p className="text-xs font-semibold text-[#11231E]">{usuario.nome}</p>
                <p className="text-[11px] text-[#5C706A]">{formatarPapel(usuario.papel)}</p>
              </div>
              <button
                type="button"
                onClick={sair}
                title="Sair"
                aria-label="Sair"
                className="rounded-lg p-1.5 text-[#5C706A] hover:bg-[#F6F8F7] hover:text-[#C62828]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
