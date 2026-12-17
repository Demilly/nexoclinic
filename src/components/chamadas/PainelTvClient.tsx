"use client";

import { useEffect, useRef, useState } from "react";
import { Activity, Volume2, VolumeX, Wifi, WifiOff } from "lucide-react";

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

export function PainelTvClient({
  slug,
  estadoInicial,
}: {
  slug: string;
  estadoInicial: EstadoPainel;
}) {
  const [estado, setEstado] = useState<EstadoPainel>(estadoInicial);
  const [conectado, setConectado] = useState(true);
  const [audioHabilitado, setAudioHabilitado] = useState(false);
  const ultimoAnuncioRef = useRef<string>(estadoInicial.atual?.versaoAnuncio ?? "");

  function anunciar(chamada: ChamadaPublica, cfg: EstadoPainel["painel"]) {
    if (!audioHabilitado || !cfg.audioAtivo) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const frase = `${chamada.exibicao}, por favor, dirija-se à ${chamada.sala}.`;
      const utter = new SpeechSynthesisUtterance(frase);
      utter.lang = "pt-BR";
      utter.volume = Math.min(1, Math.max(0, cfg.volume));
      utter.rate = Math.min(1.5, Math.max(0.5, cfg.velocidadeVoz));
      window.speechSynthesis.speak(utter);
    } catch {
      // Alternativa visual continua sempre ativa
    }
  }

  useEffect(() => {
    const es = new EventSource(`/api/painel-chamadas/${encodeURIComponent(slug)}/stream`);

    es.addEventListener("atualizacao", (ev) => {
      try {
        const novo: EstadoPainel = JSON.parse((ev as MessageEvent).data);
        setConectado(true);
        setEstado(novo);
        if (novo.atual && novo.atual.versaoAnuncio !== ultimoAnuncioRef.current) {
          ultimoAnuncioRef.current = novo.atual.versaoAnuncio;
          anunciar(novo.atual, novo.painel);
        }
      } catch {
        // ignora payload inválido
      }
    });

    es.onerror = () => {
      setConectado(false);
    };

    // Fallback polling leve a cada 15s caso o navegador perca o stream SSE
    const fallback = setInterval(async () => {
      try {
        const res = await fetch(`/api/painel-chamadas/${encodeURIComponent(slug)}`);
        if (!res.ok) return;
        const novo: EstadoPainel = await res.json();
        setConectado(true);
        setEstado(novo);
        if (novo.atual && novo.atual.versaoAnuncio !== ultimoAnuncioRef.current) {
          ultimoAnuncioRef.current = novo.atual.versaoAnuncio;
          anunciar(novo.atual, novo.painel);
        }
      } catch {
        setConectado(false);
      }
    }, 15_000);

    return () => {
      es.close();
      clearInterval(fallback);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, audioHabilitado]);

  return (
    <div className="flex min-h-screen flex-col bg-[#0B241E] text-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#183E34] px-6 py-5 lg:px-12">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#16A37A]">
            <Activity className="h-6 w-6 text-white" />
          </div>
          <div>
            <p className="text-lg font-semibold tracking-tight lg:text-2xl">
              {estado.painel.clinicaNome}
            </p>
            <p className="text-xs text-[#9AB8AE] lg:text-sm">
              {estado.painel.unidadeNome} · {estado.painel.nome}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setAudioHabilitado((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium lg:text-sm ${
              audioHabilitado
                ? "bg-[#16A37A] text-white"
                : "border border-[#2A594C] bg-[#102E26] text-[#B6D0C7]"
            }`}
          >
            {audioHabilitado ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {audioHabilitado ? "Áudio ativo" : "Ativar áudio"}
          </button>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              conectado ? "bg-[#144437] text-[#7EF0CA]" : "bg-[#5C2B0E] text-[#FFD3B0]"
            }`}
          >
            {conectado ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {conectado ? "Ao vivo" : "Reconectando..."}
          </span>
        </div>
      </header>

      <main className="grid flex-1 gap-8 p-6 lg:grid-cols-[1.6fr_1fr] lg:p-12">
        <section className="flex flex-col justify-center rounded-3xl border border-[#1E4D40] bg-[#102E26] p-8 lg:p-14">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#4EE1B2] lg:text-base">
            Chamada atual
          </p>

          {estado.atual ? (
            <div className="mt-6">
              <p className="text-5xl font-bold tracking-tight text-white sm:text-6xl lg:text-8xl">
                {estado.atual.exibicao}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-6">
                <div className="rounded-2xl bg-[#0F7659] px-6 py-4">
                  <p className="text-xs uppercase tracking-wider text-[#C2F4E3]">Sala de destino</p>
                  <p className="mt-1 text-3xl font-bold lg:text-5xl">{estado.atual.sala}</p>
                </div>
                <div className="rounded-2xl border border-[#245547] bg-[#0B241E] px-6 py-4">
                  <p className="text-xs uppercase tracking-wider text-[#9AB8AE]">Senha</p>
                  <p className="mt-1 font-mono text-3xl font-bold tabular-nums lg:text-5xl">
                    {estado.atual.senha}
                  </p>
                </div>
              </div>
              <p className="mt-6 text-sm tabular-nums text-[#9AB8AE] lg:text-base">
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
              <p className="text-3xl font-semibold text-[#B6D0C7] lg:text-5xl">
                Aguardando próxima chamada
              </p>
              <p className="mt-3 text-sm text-[#7DA094] lg:text-base">
                Por favor, acompanhe seu nome ou senha neste painel.
              </p>
            </div>
          )}
        </section>

        <aside className="rounded-3xl border border-[#1E4D40] bg-[#0E2922] p-6 lg:p-8">
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-[#9AB8AE]">
            Últimas chamadas
          </h2>
          <div className="mt-5 space-y-3">
            {estado.ultimas.length === 0 ? (
              <p className="text-sm text-[#7DA094]">Nenhuma chamada anterior recente.</p>
            ) : (
              estado.ultimas.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-2xl border border-[#1B4237] bg-[#12332A] px-5 py-4"
                >
                  <div>
                    <p className="text-xl font-semibold text-white lg:text-2xl">{c.exibicao}</p>
                    <p className="text-xs font-mono text-[#7EF0CA]">{c.senha}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-semibold text-[#4EE1B2] lg:text-xl">{c.sala}</p>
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
