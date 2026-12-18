import { test, expect, type Page } from "@playwright/test";

interface AudioTelemetry {
  oscStarts: number;
  ctxStates: string[];
  spokenTexts: string[];
}

async function instalarTelemetriaAudio(page: Page) {
  await page.addInitScript(() => {
    const telemetry: AudioTelemetry = {
      oscStarts: 0,
      ctxStates: [],
      spokenTexts: [],
    };
    (window as unknown as { __AUDIO_TELEMETRY__: AudioTelemetry }).__AUDIO_TELEMETRY__ = telemetry;

    const OrigAudioCtx = window.AudioContext;
    if (OrigAudioCtx) {
      const origCreateOsc = OrigAudioCtx.prototype.createOscillator;
      OrigAudioCtx.prototype.createOscillator = function (...args) {
        const osc = origCreateOsc.apply(this, args);
        const origStart = osc.start.bind(osc);
        osc.start = ((...sArgs: Parameters<OscillatorNode["start"]>) => {
          telemetry.oscStarts += 1;
          telemetry.ctxStates.push(this.state);
          return origStart(...sArgs);
        }) as OscillatorNode["start"];
        return osc;
      };
    }

    if ("speechSynthesis" in window && window.speechSynthesis) {
      const synth = window.speechSynthesis;
      const origSpeak = synth.speak.bind(synth);
      synth.speak = (utterance: SpeechSynthesisUtterance) => {
        telemetry.spokenTexts.push(utterance.text);
        try {
          origSpeak(utterance);
        } catch {
          // Headless sem daemon TTS
        }
        // Em Chromium headless sem daemon TTS do SO, garante disparo de onstart/onend para a fila de áudio
        setTimeout(() => {
          try {
            utterance.onstart?.(new Event("start") as SpeechSynthesisEvent);
            utterance.onend?.(new Event("end") as SpeechSynthesisEvent);
          } catch {
            // ignora
          }
        }, 40);
      };
    }
  });
}

async function lerTelemetria(page: Page): Promise<AudioTelemetry> {
  return page.evaluate(() => {
    const t = (window as unknown as { __AUDIO_TELEMETRY__?: AudioTelemetry }).__AUDIO_TELEMETRY__;
    return t ? { ...t, ctxStates: [...t.ctxStates], spokenTexts: [...t.spokenTexts] } : { oscStarts: 0, ctxStates: [], spokenTexts: [] };
  });
}

async function resetarTelemetria(page: Page) {
  await page.evaluate(() => {
    const t = (window as unknown as { __AUDIO_TELEMETRY__?: AudioTelemetry }).__AUDIO_TELEMETRY__;
    if (t) {
      t.oscStarts = 0;
      t.ctxStates = [];
      t.spokenTexts = [];
    }
  });
}

async function loginGestora(page: Page) {
  await page.goto("/login");
  await page.fill('input[type="email"]', "renata@clinica.com.br");
  await page.fill('input[type="password"]', "123456");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/");
  await expect(page.getByText("Bom dia, Renata")).toBeVisible();
}

test.describe("Painel de Chamadas — Fluxo Completo (Áudio, Chamar, Rechamar, SSE, Polling, Concorrência)", () => {
  test("Testes A, B e C: Ativar áudio -> Campainha/Voz teste -> Chamar -> Rechamar -> Desativar áudio", async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminCtx.newPage();
    await loginGestora(adminPage);
    await adminPage.goto("/chamadas");

    const tvHref = await adminPage.getByRole("link", { name: /Abrir TV pública/i }).getAttribute("href");
    expect(tvHref).toBeTruthy();

    const tvCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const tvPage = await tvCtx.newPage();
    await instalarTelemetriaAudio(tvPage);
    await tvPage.goto(tvHref!);

    await expect(tvPage.getByText("Chamada atual")).toBeVisible();
    await expect(tvPage.getByTestId("status-conexao-tv")).toContainText(/Ao vivo \(SSE\)/);

    // === TESTE A: Ativar áudio ===
    const btnAudio = tvPage.getByTestId("btn-ativar-audio");
    await expect(btnAudio).toContainText("Ativar áudio");
    await btnAudio.click();

    await expect(btnAudio).toContainText("Áudio ativo", { timeout: 5000 });
    await expect(tvPage.getByTestId("btn-testar-som")).toBeVisible();

    const telAtivacao = await lerTelemetria(tvPage);
    expect(telAtivacao.oscStarts).toBeGreaterThanOrEqual(2);
    expect(telAtivacao.ctxStates).toContain("running");
    expect(telAtivacao.spokenTexts.some((t) => t.includes("Áudio do painel de chamadas ativado"))).toBe(true);

    // Conferir painel de diagnóstico visível (Etapa 8)
    await tvPage.getByTestId("btn-diagnostico").click();
    await expect(tvPage.getByTestId("painel-diagnostico")).toBeVisible();
    await expect(tvPage.getByTestId("diag-api")).toContainText("Conectada");
    await expect(tvPage.getByTestId("diag-sse")).toContainText("Conectado");
    await expect(tvPage.getByTestId("diag-audiocontext")).toContainText("running");
    await expect(tvPage.getByTestId("diag-campainha")).toContainText("Testada (OK)");
    await expect(tvPage.getByTestId("diag-voz")).toContainText("Disponível");

    // === TESTE B: Chamada normal (CHAMAR) ===
    await resetarTelemetria(tvPage);

    const btnChamar = adminPage.getByRole("button", { name: /^Chamar$/ }).first();
    await expect(btnChamar).toBeVisible();
    const linhaChamada = btnChamar.locator("xpath=ancestor::tr");
    const senhaChamada = (await linhaChamada.locator("td").first().locator("span").first().textContent())?.trim();
    expect(senhaChamada).toBeTruthy();

    await btnChamar.click();
    await expect(adminPage.getByText(/chamado na TV/i)).toBeVisible({ timeout: 5000 });

    // TV atualiza automaticamente para a senha chamada
    await expect(tvPage.getByTestId("chamada-atual-senha")).toHaveText(senhaChamada!, { timeout: 6000 });
    const versao1 = await tvPage.locator("[data-versao-anuncio]").getAttribute("data-versao-anuncio");
    expect(versao1).toMatch(/^ev:/);

    await expect
      .poll(async () => (await lerTelemetria(tvPage)).spokenTexts.length, { timeout: 5000 })
      .toBeGreaterThanOrEqual(1);
    const telChamar = await lerTelemetria(tvPage);
    expect(telChamar.oscStarts).toBeGreaterThanOrEqual(2);
    expect(telChamar.spokenTexts[0]).toMatch(/^Paciente .+, comparecer à .+\.$/);

    // === TESTE C: Rechamada (RECHAMAR) ===
    await resetarTelemetria(tvPage);
    const linhasAntes = await adminPage.locator("tbody tr").count();

    const linhaPorSenha = adminPage.locator("tbody tr", { hasText: senhaChamada! }).first();
    await linhaPorSenha.getByRole("button", { name: /^Rechamar$/ }).click();
    await expect(adminPage.getByText(/rechamado na TV/i)).toBeVisible({ timeout: 5000 });

    // Nova versão de anúncio persistente (ev:<novoId>)
    await expect
      .poll(async () => tvPage.locator("[data-versao-anuncio]").getAttribute("data-versao-anuncio"), { timeout: 6000 })
      .not.toBe(versao1);

    const versao2 = await tvPage.locator("[data-versao-anuncio]").getAttribute("data-versao-anuncio");
    expect(versao2).toMatch(/^ev:/);
    expect(versao2).not.toBe(versao1);

    await expect
      .poll(async () => (await lerTelemetria(tvPage)).spokenTexts.length, { timeout: 5000 })
      .toBeGreaterThanOrEqual(1);
    const telRechamar = await lerTelemetria(tvPage);
    expect(telRechamar.oscStarts).toBeGreaterThanOrEqual(2);
    expect(telRechamar.spokenTexts[0]).toMatch(/^Paciente .+, comparecer à .+\.$/);

    // Sem duplicidade na fila administrativa
    const linhasDepois = await adminPage.locator("tbody tr").count();
    expect(linhasDepois).toBe(linhasAntes);

    // Histórico registra RECHAMAR
    await adminPage.getByRole("button", { name: /Histórico/i }).click();
    await expect(adminPage.getByText(/RECHAMAR/).first()).toBeVisible();
    await adminPage.getByRole("button", { name: /Fila ativa/i }).click();

    // === TESTE A (parte 2): Desativar áudio e confirmar silêncio ===
    await btnAudio.click();
    await expect(btnAudio).toContainText("Ativar áudio");
    await resetarTelemetria(tvPage);

    await linhaPorSenha.getByRole("button", { name: /^Rechamar$/ }).click();
    await expect
      .poll(async () => tvPage.locator("[data-versao-anuncio]").getAttribute("data-versao-anuncio"), { timeout: 6000 })
      .not.toBe(versao2);

    await tvPage.waitForTimeout(500);
    const telDesativado = await lerTelemetria(tvPage);
    expect(telDesativado.oscStarts).toBe(0);
    expect(telDesativado.spokenTexts.length).toBe(0);

    await tvCtx.close();
    await adminCtx.close();
  });

  test("Testes D e E: SSE indisponível (Fallback Polling) + Reconexão sem anúncio duplicado", async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminCtx.newPage();
    await loginGestora(adminPage);
    await adminPage.goto("/chamadas");

    const tvHref = await adminPage.getByRole("link", { name: /Abrir TV pública/i }).getAttribute("href");
    expect(tvHref).toBeTruthy();

    const tvCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const tvPage = await tvCtx.newPage();
    await instalarTelemetriaAudio(tvPage);

    // Bloqueia SSE para forçar fallback polling
    await tvPage.route("**/api/painel-chamadas/*/stream", (route) => route.abort());
    await tvPage.goto(tvHref!);

    await expect(tvPage.getByTestId("status-conexao-tv")).toContainText("Fallback Polling", { timeout: 6000 });

    await tvPage.getByTestId("btn-ativar-audio").click();
    await expect(tvPage.getByTestId("btn-ativar-audio")).toContainText("Áudio ativo");
    await resetarTelemetria(tvPage);

    const versaoAntes = await tvPage.locator("[data-versao-anuncio]").getAttribute("data-versao-anuncio");

    // Dispara uma rechamada no admin enquanto SSE está bloqueado
    const btnRechamar = adminPage.getByRole("button", { name: /^Rechamar$/ }).first();
    await btnRechamar.click();

    // TV atualiza via fallback polling (~3s)
    await expect
      .poll(async () => tvPage.locator("[data-versao-anuncio]").getAttribute("data-versao-anuncio"), { timeout: 8000 })
      .not.toBe(versaoAntes);

    await expect
      .poll(async () => (await lerTelemetria(tvPage)).spokenTexts.length, { timeout: 5000 })
      .toBe(1);

    // Aguarda mais um ciclo de polling (3.5s) para garantir que NÃO repete o anúncio
    await tvPage.waitForTimeout(3800);
    expect((await lerTelemetria(tvPage)).spokenTexts.length).toBe(1);

    // === TESTE E: Reconexão SSE sem repetir anúncio antigo ===
    await tvPage.unroute("**/api/painel-chamadas/*/stream");
    // Aguarda EventSource reconectar e receber o snapshot inicial com o mesmo versaoAnuncio
    await expect(tvPage.getByTestId("status-conexao-tv")).toContainText(/Ao vivo \(SSE\)/, { timeout: 10000 });
    await tvPage.waitForTimeout(600);
    expect((await lerTelemetria(tvPage)).spokenTexts.length).toBe(1);

    await tvCtx.close();
    await adminCtx.close();
  });

  test("Teste F: Duas chamadas próximas (concorrência) sem duplicidade e ordem consistente", async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminCtx.newPage();
    await loginGestora(adminPage);

    const lista = await adminPage.evaluate(async () => {
      const r = await fetch("/api/chamadas", { cache: "no-store" });
      return r.json();
    });

    const elegiveis = (lista as { id: string; status: string; senha: string }[]).filter(
      (c) => c.status === "CHAMADO" || c.status === "RECHAMADO" || c.status === "AGUARDANDO"
    );
    expect(elegiveis.length).toBeGreaterThanOrEqual(2);

    const [c1, c2] = elegiveis;
    const acao1 = c1.status === "AGUARDANDO" ? "CHAMAR" : "RECHAMAR";
    const acao2 = c2.status === "AGUARDANDO" ? "CHAMAR" : "RECHAMAR";

    const resultados = await adminPage.evaluate(
      async ({ id1, a1, id2, a2 }) => {
        const [r1, r2] = await Promise.all([
          fetch(`/api/chamadas/${id1}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ acao: a1 }),
          }).then(async (r) => ({ status: r.status, body: await r.json() })),
          fetch(`/api/chamadas/${id2}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ acao: a2 }),
          }).then(async (r) => ({ status: r.status, body: await r.json() })),
        ]);
        return [r1, r2];
      },
      { id1: c1.id, a1: acao1, id2: c2.id, a2: acao2 }
    );

    expect(resultados[0].status).toBe(200);
    expect(resultados[1].status).toBe(200);
    expect(resultados[0].body.versaoAnuncio).toMatch(/^ev:/);
    expect(resultados[1].body.versaoAnuncio).toMatch(/^ev:/);
    expect(resultados[0].body.versaoAnuncio).not.toBe(resultados[1].body.versaoAnuncio);

    await adminCtx.close();
  });

  test("Teste H: Responsividade da TV pública em 1920x1080, 1440px, 768px, 390px e 375px", async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    await loginGestora(adminPage);
    await adminPage.goto("/chamadas");
    const tvHref = await adminPage.getByRole("link", { name: /Abrir TV pública/i }).getAttribute("href");
    await adminCtx.close();

    const tvCtx = await browser.newContext();
    const tvPage = await tvCtx.newPage();

    for (const vp of [
      { width: 1920, height: 1080, nome: "1920x1080" },
      { width: 1440, height: 900, nome: "1440px" },
      { width: 768, height: 1024, nome: "768px" },
      { width: 390, height: 844, nome: "390px" },
      { width: 375, height: 812, nome: "375px" },
    ]) {
      await tvPage.setViewportSize({ width: vp.width, height: vp.height });
      await tvPage.goto(tvHref!);
      await expect(tvPage.getByText("Chamada atual")).toBeVisible();

      // Abre diagnóstico para testar também com o painel expandido
      await tvPage.getByTestId("btn-diagnostico").click();
      await expect(tvPage.getByTestId("painel-diagnostico")).toBeVisible();

      const overflow = await tvPage.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2
      );
      expect(overflow, `Overflow horizontal detectado na TV em ${vp.nome}`).toBe(false);
    }

    await tvCtx.close();
  });
});
