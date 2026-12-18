"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, Stethoscope, Volume2, VolumeX, Wifi, WifiOff } from "lucide-react";
import { criarServicoAudioPainel, type DiagnosticoAudio } from "@/lib/audio-painel";

interface ChamadaPublica {
  id: string;
  senha: string;
  exibicao: string;
  sala: string;
  status: string;
  prioridade: string;
  chamadoEm: string;
  versaoAnuncio: string;
}

interface EstadoPainel {
  painel: {
    nome: string;
    clinicaNome: string;
    unidadeNome: string;
    modoIdentificacao: string;
    audioAtivo: boolean;
    volume: number;
    velocidadeVoz: number;
    vozPreferida: string | null;
  };
  atual: ChamadaPublica | null;
  ultimas: ChamadaPublica[];
  atualizadoEm: string;
}

const DIAG_AUDIO_INICIAL: DiagnosticoAudio = {
  ativo: false,
  audioCtxState: "indisponivel",
  campainhaStatus: "nao_testada",
  vozDisponivel: false,
  vozSelecionada: "Nenhuma",
  ultimoAnuncioId: "",
  ultimoAnuncioTexto: "",
  ultimoErro: "",
};

export function PainelTvClient({
  slug,
  estadoInicial,
}: {
  slug: string;
  estadoInicial: EstadoPainel;
}) {
  const [estado, setEstado] = useState<EstadoPainel>(estadoInicial);
  const [sseStatus, setSseStatus] = useState<"conectado" | "reconectando" | "desconectado">("reconectando");
  const [apiStatus, setApiStatus] = useState<"conectada" | "desconectada">("conectada");
  const [pollingModo, setPollingModo] = useState<"fallback" | "standby">("standby");
  const [ativandoAudio, setAtivandoAudio] = useState(false);
  const [diagAudio, setDiagAudio] = useState<DiagnosticoAudio>(DIAG_AUDIO_INICIAL);
  const [mostrarDiagnostico, setMostrarDiagnostico] = useState(false);
  const [ultimoErroRede, setUltimoErroRede] = useState<string>("");

  const servicoAudioRef = useRef<ReturnType<typeof criarServicoAudioPainel> | null>(null);
  const sseConectadoRef = useRef(false);
  const ultimoChamadoTimestampRef = useRef<number>(
    estadoInicial.atual ? new Date(estadoInicial.atual.chamadoEm).getTime() : 0
  );

  function obterServicoAudio() {
    if (!servicoAudioRef.current) {
      servicoAudioRef.current = criarServicoAudioPainel();
    }
    return servicoAudioRef.current;
  }

  useEffect(() => {
    const servico = obterServicoAudio();
    if (estadoInicial.atual?.versaoAnuncio) {
      servico.registrarAnuncioInicial(estadoInicial.atual.versaoAnuncio);
    }
    const desinscrever = servico.inscrever(setDiagAudio);
    return () => {
      desinscrever();
      servico.destruir();
      servicoAudioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const processarEstado = useCallback((novo: EstadoPainel) => {
    setApiStatus("conectada");
    setUltimoErroRede("");

    if (novo.atual) {
      const tsNovo = new Date(novo.atual.chamadoEm).getTime();
      if (!Number.isNaN(tsNovo) && tsNovo < ultimoChamadoTimestampRef.current) {
        // Evita que uma resposta antiga fora de ordem substitua uma chamada mais recente
        return;
      }
      if (!Number.isNaN(tsNovo)) {
        ultimoChamadoTimestampRef.current = tsNovo;
      }
    } else {
      ultimoChamadoTimestampRef.current = 0;
    }

    setEstado(novo);

    if (novo.atual && novo.atual.versaoAnuncio) {
      const servico = obterServicoAudio();
      if (novo.painel.audioAtivo) {
        const frase = `Paciente ${novo.atual.exibicao}, comparecer à ${novo.atual.sala}.`;
        servico.enfileirarAnuncio(novo.atual.versaoAnuncio, frase, {
          volume: novo.painel.volume,
          velocidadeVoz: novo.painel.velocidadeVoz,
          vozPreferida: novo.painel.vozPreferida,
        });
      } else {
        servico.registrarAnuncioInicial(novo.atual.versaoAnuncio);
      }
    }
  }, []);

  async function alternarAudio() {
    const servico = obterServicoAudio();
    if (diagAudio.ativo) {
      servico.desativar();
      return;
    }

    setAtivandoAudio(true);
    try {
      await servico.ativar(
        {
          volume: estado.painel.volume,
          velocidadeVoz: estado.painel.velocidadeVoz,
          vozPreferida: estado.painel.vozPreferida,
        },
        "Áudio do painel de chamadas ativado."
      );
    } finally {
      setAtivandoAudio(false);
    }
  }

  async function testarSom() {
    const servico = obterServicoAudio();
    const texto = estado.atual
      ? `Paciente ${estado.atual.exibicao}, comparecer à ${estado.atual.sala}.`
      : "Teste de áudio do painel de chamadas.";
    await servico.testarSom(
      {
        volume: estado.painel.volume,
        velocidadeVoz: estado.painel.velocidadeVoz,
        vozPreferida: estado.painel.vozPreferida,
      },
      texto
    );
  }

  useEffect(() => {
    let encerrado = false;
    let timerPolling: ReturnType<typeof setTimeout> | null = null;
    let requisicaoEmAndamento = false;

    const es = new EventSource(`/api/painel-chamadas/${encodeURIComponent(slug)}/stream`);

    es.onopen = () => {
      if (encerrado) return;
      sseConectadoRef.current = true;
      setSseStatus("conectado");
      setPollingModo("standby");
    };

    es.addEventListener("atualizacao", (ev) => {
      if (encerrado) return;
      sseConectadoRef.current = true;
      setSseStatus("conectado");
      setPollingModo("standby");
      try {
        processarEstado(JSON.parse((ev as MessageEvent).data));
      } catch {
        setUltimoErroRede("Payload SSE inválido recebido.");
      }
    });

    es.addEventListener("encerrado", () => {
      if (encerrado) return;
      sseConectadoRef.current = false;
      setSseStatus("desconectado");
      setPollingModo("fallback");
      es.close();
    });

    es.onerror = () => {
      if (encerrado) return;
      sseConectadoRef.current = false;
      setSseStatus("reconectando");
      setPollingModo("fallback");
    };

    const agendarPolling = () => {
      if (encerrado) return;
      const intervaloMs = sseConectadoRef.current ? 15_000 : 3_000;
      timerPolling = setTimeout(async () => {
        if (encerrado) return;
        if (!requisicaoEmAndamento) {
          requisicaoEmAndamento = true;
          try {
            const res = await fetch(`/api/painel-chamadas/${encodeURIComponent(slug)}`, {
              cache: "no-store",
            });
            if (res.ok) {
              const dados = (await res.json()) as EstadoPainel;
              processarEstado(dados);
            } else {
              setApiStatus("desconectada");
              setUltimoErroRede(`Falha ao consultar API pública (HTTP ${res.status}).`);
            }
          } catch {
            setApiStatus("desconectada");
            setUltimoErroRede("Sem conexão com a API pública do painel.");
          } finally {
            requisicaoEmAndamento = false;
          }
        }
        agendarPolling();
      }, intervaloMs);
    };

    agendarPolling();

    return () => {
      encerrado = true;
      sseConectadoRef.current = false;
      es.close();
      if (timerPolling) clearTimeout(timerPolling);
    };
  }, [slug, processarEstado]);

  const conectadoGeral = sseStatus === "conectado" || apiStatus === "conectada";
  const ultimoErroGeral = diagAudio.ultimoErro || ultimoErroRede || "Nenhum";

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#0B241E] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#183E34] px-4 py-4 sm:px-6 lg:px-12 lg:py-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#16A37A] lg:h-11 lg:w-11">
            <Activity className="h-5 w-5 text-white lg:h-6 lg:w-6" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold tracking-tight sm:text-lg lg:text-2xl">
              {estado.painel.clinicaNome}
            </p>
            <p className="truncate text-xs text-[#9AB8AE] lg:text-sm">
              {estado.painel.unidadeNome} · {estado.painel.nome}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            type="button"
            data-testid="btn-ativar-audio"
            disabled={ativandoAudio}
            onClick={alternarAudio}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors lg:px-4 lg:text-sm ${
              diagAudio.ativo
                ? "bg-[#16A37A] text-white hover:bg-[#138A68]"
                : "border border-[#2A594C] bg-[#102E26] text-[#B6D0C7] hover:bg-[#163D33]"
            }`}
          >
            {diagAudio.ativo ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {ativandoAudio ? "Ativando..." : diagAudio.ativo ? "Áudio ativo" : "Ativar áudio"}
          </button>

          {diagAudio.ativo && (
            <button
              type="button"
              data-testid="btn-testar-som"
              onClick={testarSom}
              className="rounded-xl border border-[#2A594C] bg-[#102E26] px-3 py-2 text-xs font-medium text-[#B6D0C7] hover:bg-[#163D33]"
            >
              Testar som
            </button>
          )}

          <button
            type="button"
            data-testid="btn-diagnostico"
            aria-expanded={mostrarDiagnostico}
            onClick={() => setMostrarDiagnostico((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2A594C] bg-[#102E26] px-3 py-2 text-xs font-medium text-[#9AB8AE] hover:bg-[#163D33] hover:text-white"
          >
            <Stethoscope className="h-3.5 w-3.5" />
            Diagnóstico
          </button>

          <span
            data-testid="status-conexao-tv"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              sseStatus === "conectado"
                ? "bg-[#144437] text-[#7EF0CA]"
                : conectadoGeral
                  ? "bg-[#3C3A14] text-[#FDE68A]"
                  : "bg-[#5C2B0E] text-[#FFD3B0]"
            }`}
          >
            {conectadoGeral ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {sseStatus === "conectado"
              ? "Ao vivo (SSE)"
              : conectadoGeral
                ? "Fallback Polling"
                : "Desconectado"}
          </span>
        </div>
      </header>

      {diagAudio.ultimoErro && (
        <div
          role="alert"
          data-testid="alerta-audio"
          className="border-b border-[#5C3A1A] bg-[#2D1D0D] px-4 py-2.5 text-xs text-[#FFD3B0] sm:px-6 lg:px-12"
        >
          Diagnóstico de áudio: {diagAudio.ultimoErro}
        </div>
      )}

      {mostrarDiagnostico && (
        <section
          data-testid="painel-diagnostico"
          aria-label="Diagnóstico técnico do painel"
          className="border-b border-[#183E34] bg-[#0D2B23] px-4 py-4 text-xs sm:px-6 lg:px-12"
        >
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[#1E4D40] bg-[#0B241E] p-2.5">
              <p className="text-[#7DA094]">API</p>
              <p data-testid="diag-api" className="mt-0.5 font-medium text-white">
                {apiStatus === "conectada" ? "Conectada" : "Desconectada"}
              </p>
            </div>
            <div className="rounded-lg border border-[#1E4D40] bg-[#0B241E] p-2.5">
              <p className="text-[#7DA094]">SSE</p>
              <p data-testid="diag-sse" className="mt-0.5 font-medium text-white">
                {sseStatus === "conectado"
                  ? "Conectado"
                  : sseStatus === "reconectando"
                    ? "Reconectando"
                    : "Desconectado"}
              </p>
            </div>
            <div className="rounded-lg border border-[#1E4D40] bg-[#0B241E] p-2.5">
              <p className="text-[#7DA094]">Polling</p>
              <p data-testid="diag-polling" className="mt-0.5 font-medium text-white">
                {pollingModo === "fallback" ? "Ativo (fallback 3s)" : "Standby (15s)"}
              </p>
            </div>
            <div className="rounded-lg border border-[#1E4D40] bg-[#0B241E] p-2.5">
              <p className="text-[#7DA094]">AudioContext</p>
              <p data-testid="diag-audiocontext" className="mt-0.5 font-mono font-medium text-white">
                {diagAudio.audioCtxState}
              </p>
            </div>
            <div className="rounded-lg border border-[#1E4D40] bg-[#0B241E] p-2.5">
              <p className="text-[#7DA094]">Campainha</p>
              <p data-testid="diag-campainha" className="mt-0.5 font-medium text-white">
                {diagAudio.campainhaStatus === "ok"
                  ? "Testada (OK)"
                  : diagAudio.campainhaStatus === "falha"
                    ? "Falha"
                    : "Não testada"}
              </p>
            </div>
            <div className="rounded-lg border border-[#1E4D40] bg-[#0B241E] p-2.5">
              <p className="text-[#7DA094]">Voz</p>
              <p data-testid="diag-voz" className="mt-0.5 font-medium text-white">
                {diagAudio.vozDisponivel ? "Disponível" : "Indisponível"} · {diagAudio.vozSelecionada}
              </p>
            </div>
            <div className="rounded-lg border border-[#1E4D40] bg-[#0B241E] p-2.5">
              <p className="text-[#7DA094]">Último anúncio</p>
              <p data-testid="diag-ultimo-anuncio" className="mt-0.5 truncate font-mono text-white">
                {diagAudio.ultimoAnuncioId || "Nenhum"}
              </p>
            </div>
            <div className="rounded-lg border border-[#1E4D40] bg-[#0B241E] p-2.5">
              <p className="text-[#7DA094]">Último erro</p>
              <p data-testid="diag-ultimo-erro" className="mt-0.5 truncate text-[#FFD3B0]">
                {ultimoErroGeral}
              </p>
            </div>
          </div>
        </section>
      )}

      <main className="grid flex-1 gap-6 p-4 sm:p-6 lg:grid-cols-[1.6fr_1fr] lg:gap-8 lg:p-12">
        <section
          data-testid="chamada-atual-card"
          className="flex flex-col justify-center rounded-3xl border border-[#1E4D40] bg-[#102E26] p-6 sm:p-8 lg:p-14"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#4EE1B2] sm:text-sm lg:text-base">
            Chamada atual
          </p>

          {estado.atual ? (
            <div className="mt-5 sm:mt-6" data-versao-anuncio={estado.atual.versaoAnuncio}>
              <p
                data-testid="chamada-atual-nome"
                className="break-words text-4xl font-bold tracking-tight text-white sm:text-6xl lg:text-8xl"
              >
                {estado.atual.exibicao}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-4 sm:mt-8 sm:gap-6">
                <div className="rounded-2xl bg-[#0F7659] px-5 py-3.5 sm:px-6 sm:py-4">
                  <p className="text-xs uppercase tracking-wider text-[#C2F4E3]">Sala de destino</p>
                  <p data-testid="chamada-atual-sala" className="mt-1 text-2xl font-bold sm:text-3xl lg:text-5xl">
                    {estado.atual.sala}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#245547] bg-[#0B241E] px-5 py-3.5 sm:px-6 sm:py-4">
                  <p className="text-xs uppercase tracking-wider text-[#9AB8AE]">Senha</p>
                  <p
                    data-testid="chamada-atual-senha"
                    className="mt-1 font-mono text-2xl font-bold tabular-nums sm:text-3xl lg:text-5xl"
                  >
                    {estado.atual.senha}
                  </p>
                </div>
              </div>
              <p className="mt-5 text-xs tabular-nums text-[#9AB8AE] sm:mt-6 sm:text-sm lg:text-base">
                Chamado às{" "}
                {new Date(estado.atual.chamadoEm).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {estado.atual.status === "RECHAMADO" ? " · Rechamada" : ""}
              </p>
            </div>
          ) : (
            <div className="mt-8">
              <p className="text-2xl font-semibold text-[#B6D0C7] sm:text-3xl lg:text-5xl">
                Aguardando próxima chamada
              </p>
              <p className="mt-3 text-sm text-[#7DA094] lg:text-base">
                Por favor, acompanhe seu nome ou senha neste painel.
              </p>
            </div>
          )}
        </section>

        <aside className="rounded-3xl border border-[#1E4D40] bg-[#0E2922] p-5 sm:p-6 lg:p-8">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9AB8AE] sm:text-sm">
            Últimas chamadas
          </h2>
          <div className="mt-4 space-y-3 sm:mt-5" data-testid="ultimas-chamadas-lista">
            {estado.ultimas.length === 0 ? (
              <p className="text-sm text-[#7DA094]">Nenhuma chamada anterior recente.</p>
            ) : (
              estado.ultimas.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#1B4237] bg-[#12332A] px-4 py-3.5 sm:px-5 sm:py-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-lg font-semibold text-white sm:text-xl lg:text-2xl">{c.exibicao}</p>
                    <p className="font-mono text-xs text-[#7EF0CA]">{c.senha}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-base font-semibold text-[#4EE1B2] sm:text-lg lg:text-xl">{c.sala}</p>
                    <p className="text-xs tabular-nums text-[#9AB8AE]">
                      {new Date(c.chamadoEm).toLocaleTimeString("pt-BR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
