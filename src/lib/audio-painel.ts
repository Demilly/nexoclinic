"use client";

export interface ConfigAudioPainel {
  volume: number;
  velocidadeVoz: number;
  vozPreferida?: string | null;
}

export interface DiagnosticoAudio {
  ativo: boolean;
  audioCtxState: "running" | "suspended" | "closed" | "indisponivel" | "erro";
  campainhaStatus: "ok" | "falha" | "nao_testada";
  vozDisponivel: boolean;
  vozSelecionada: string;
  ultimoAnuncioId: string;
  ultimoAnuncioTexto: string;
  ultimoErro: string;
}

interface ItemFilaAudio {
  anuncioId: string;
  texto: string;
  cfg: ConfigAudioPainel;
}

class ServicoAudioPainel {
  private ctx: AudioContext | null = null;
  private ativo = false;
  private processados = new Set<string>();
  private fila: ItemFilaAudio[] = [];
  private reproduzindo = false;
  private vozesCache: SpeechSynthesisVoice[] = [];
  private listeners = new Set<(d: DiagnosticoAudio) => void>();

  private diag: DiagnosticoAudio = {
    ativo: false,
    audioCtxState: "indisponivel",
    campainhaStatus: "nao_testada",
    vozDisponivel: false,
    vozSelecionada: "Nenhuma",
    ultimoAnuncioId: "",
    ultimoAnuncioTexto: "",
    ultimoErro: "",
  };

  constructor() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      this.diag.vozDisponivel = true;
      this.carregarVozes();
      window.speechSynthesis.onvoiceschanged = () => {
        this.carregarVozes();
      };
    }
  }

  private emitir() {
    const snap = { ...this.diag };
    this.listeners.forEach((fn) => fn(snap));
  }

  inscrever(fn: (d: DiagnosticoAudio) => void): () => void {
    this.listeners.add(fn);
    fn({ ...this.diag });
    return () => {
      this.listeners.delete(fn);
    };
  }

  obterDiagnostico(): DiagnosticoAudio {
    return { ...this.diag };
  }

  registrarAnuncioInicial(anuncioId: string) {
    if (anuncioId) {
      this.processados.add(anuncioId);
    }
  }

  private carregarVozes(): SpeechSynthesisVoice[] {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
    const lista = window.speechSynthesis.getVoices();
    if (lista.length > 0) {
      this.vozesCache = lista;
    }
    return this.vozesCache;
  }

  private selecionarVoz(vozPreferida?: string | null): SpeechSynthesisVoice | null {
    const vozes = this.carregarVozes();
    if (vozes.length === 0) return null;
    return (
      (vozPreferida ? vozes.find((v) => v.name === vozPreferida) : null) ||
      vozes.find((v) => v.lang.toLowerCase() === "pt-br") ||
      vozes.find((v) => v.lang.toLowerCase().startsWith("pt-br")) ||
      vozes.find((v) => v.lang.toLowerCase().startsWith("pt")) ||
      null
    );
  }

  private obterAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.diag.audioCtxState = "indisponivel";
      return null;
    }
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  private tocarCampainha(volume: number): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        const ctx = this.obterAudioContext();
        if (!ctx || ctx.state !== "running") {
          this.diag.campainhaStatus = "falha";
          this.diag.audioCtxState = (ctx?.state as DiagnosticoAudio["audioCtxState"]) ?? "indisponivel";
          resolve(false);
          return;
        }

        const agora = ctx.currentTime;
        const ganho = Math.min(0.45, Math.max(0.08, volume * 0.4));

        // Campainha clínica de 2 tons (Dó5 -> Mi5)
        [523.25, 659.25].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, agora + idx * 0.16);
          gain.gain.setValueAtTime(0.001, agora + idx * 0.16);
          gain.gain.exponentialRampToValueAtTime(ganho, agora + idx * 0.16 + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.001, agora + idx * 0.16 + 0.32);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(agora + idx * 0.16);
          osc.stop(agora + idx * 0.16 + 0.35);
        });

        this.diag.campainhaStatus = "ok";
        this.diag.audioCtxState = "running";
        setTimeout(() => resolve(true), 420);
      } catch (err) {
        this.diag.campainhaStatus = "falha";
        this.diag.audioCtxState = "erro";
        this.diag.ultimoErro = err instanceof Error ? `Campainha: ${err.message}` : "Falha na campainha.";
        resolve(false);
      }
    });
  }

  private falarTexto(texto: string, cfg: ConfigAudioPainel, aguardarFim = true): Promise<boolean> {
    return new Promise((resolve) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        this.diag.vozDisponivel = false;
        resolve(false);
        return;
      }

      try {
        const synth = window.speechSynthesis;
        if (synth.paused) synth.resume();

        const utter = new SpeechSynthesisUtterance(texto);
        utter.lang = "pt-BR";
        utter.volume = Math.min(1, Math.max(0, cfg.volume));
        utter.rate = Math.min(1.5, Math.max(0.5, cfg.velocidadeVoz));

        const voz = this.selecionarVoz(cfg.vozPreferida);
        if (voz) {
          utter.voice = voz;
          this.diag.vozSelecionada = `${voz.name} (${voz.lang})`;
        } else {
          this.diag.vozSelecionada = "Padrão pt-BR do sistema";
        }

        let resolvido = false;
        const concluir = (ok: boolean, erroMsg?: string) => {
          if (resolvido) return;
          resolvido = true;
          clearTimeout(guardTimeout);
          if (!ok && erroMsg) {
            this.diag.ultimoErro = erroMsg;
          }
          this.emitir();
          resolve(ok);
        };

        // Em ativação, confirma assim que iniciar ou após 900ms sem erro para não travar a UI.
        // Em fila de chamadas, aguarda onend com teto de 4500ms.
        const guardTimeout = setTimeout(() => concluir(true), aguardarFim ? 4500 : 900);

        if (!aguardarFim) {
          utter.onstart = () => concluir(true);
        }
        utter.onend = () => concluir(true);
        utter.onerror = (ev) => {
          const cod = (ev as SpeechSynthesisErrorEvent).error || "desconhecido";
          if (cod === "canceled" || cod === "interrupted") {
            concluir(true);
            return;
          }
          concluir(false, `Síntese de voz falhou (${cod}).`);
        };

        this.diag.vozDisponivel = true;
        synth.speak(utter);
      } catch (err) {
        this.diag.ultimoErro = err instanceof Error ? `Voz: ${err.message}` : "Falha na síntese de voz.";
        this.emitir();
        resolve(false);
      }
    });
  }

  /**
   * Deve ser chamado DIRETAMENTE no handler onClick do operador.
   * Desbloqueia AudioContext + toca campainha + dispara voz de teste dentro do gesto.
   */
  async ativar(cfg: ConfigAudioPainel, textoTeste = "Áudio do painel de chamadas ativado."): Promise<DiagnosticoAudio> {
    this.diag.ultimoErro = "";

    let ctxOk = false;
    try {
      const ctx = this.obterAudioContext();
      if (ctx) {
        if (ctx.state === "suspended") {
          await ctx.resume();
        }
        this.diag.audioCtxState = ctx.state as DiagnosticoAudio["audioCtxState"];
        ctxOk = ctx.state === "running";
      }
    } catch (err) {
      this.diag.audioCtxState = "erro";
      this.diag.ultimoErro = err instanceof Error ? `AudioContext: ${err.message}` : "AudioContext bloqueado.";
    }

    // Dispara campainha e fala diretamente no gesto de ativação
    const promCampainha = ctxOk ? this.tocarCampainha(cfg.volume) : Promise.resolve(false);
    const promVoz = this.falarTexto(textoTeste, cfg, false);

    const [campainhaOk, vozOk] = await Promise.all([promCampainha, promVoz]);

    if (campainhaOk || vozOk) {
      this.ativo = true;
      this.diag.ativo = true;
      this.diag.ultimoAnuncioId = `teste:${Date.now()}`;
      this.diag.ultimoAnuncioTexto = textoTeste;
      if (campainhaOk && !vozOk) {
        this.diag.ultimoErro = "Campainha ativa, mas a síntese de voz não está disponível neste navegador.";
      } else if (!campainhaOk && vozOk) {
        this.diag.ultimoErro = "Voz ativa, mas a campainha Web Audio foi bloqueada ou indisponível.";
      } else {
        this.diag.ultimoErro = "";
      }
    } else {
      this.ativo = false;
      this.diag.ativo = false;
      this.diag.ultimoErro =
        this.diag.ultimoErro || "Navegador bloqueou tanto a campainha quanto a síntese de voz.";
    }

    this.emitir();
    return this.obterDiagnostico();
  }

  async testarSom(cfg: ConfigAudioPainel, textoTeste = "Teste de áudio do painel de chamadas."): Promise<DiagnosticoAudio> {
    const ctx = this.obterAudioContext();
    if (ctx && ctx.state === "suspended") {
      await ctx.resume().catch(() => undefined);
    }
    await this.tocarCampainha(cfg.volume);
    await this.falarTexto(textoTeste, cfg, false);
    this.diag.ultimoAnuncioId = `teste:${Date.now()}`;
    this.diag.ultimoAnuncioTexto = textoTeste;
    this.emitir();
    return this.obterDiagnostico();
  }

  desativar() {
    this.ativo = false;
    this.fila = [];
    this.reproduzindo = false;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignora
      }
    }
    this.diag.ativo = false;
    this.diag.ultimoErro = "";
    this.emitir();
  }

  enfileirarAnuncio(anuncioId: string, texto: string, cfg: ConfigAudioPainel) {
    if (!anuncioId || this.processados.has(anuncioId)) return;
    this.processados.add(anuncioId);
    if (this.processados.size > 150) {
      const primeiro = this.processados.values().next().value;
      if (primeiro) this.processados.delete(primeiro);
    }

    if (!this.ativo) return;

    this.fila.push({ anuncioId, texto, cfg });
    void this.processarFila();
  }

  private async processarFila() {
    if (this.reproduzindo || !this.ativo) return;
    const item = this.fila.shift();
    if (!item) return;

    this.reproduzindo = true;
    this.diag.ultimoAnuncioId = item.anuncioId;
    this.diag.ultimoAnuncioTexto = item.texto;
    this.emitir();

    try {
      const ctx = this.obterAudioContext();
      if (ctx && ctx.state === "suspended") {
        await ctx.resume().catch(() => undefined);
      }
      await this.tocarCampainha(item.cfg.volume);
      if (this.ativo) {
        await this.falarTexto(item.texto, item.cfg);
      }
    } finally {
      this.reproduzindo = false;
      if (this.ativo && this.fila.length > 0) {
        void this.processarFila();
      }
    }
  }

  destruir() {
    this.desativar();
    if (this.ctx && this.ctx.state !== "closed") {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}

export function criarServicoAudioPainel(): ServicoAudioPainel {
  return new ServicoAudioPainel();
}
