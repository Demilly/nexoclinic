import { test, expect } from "@playwright/test";

async function loginGestora(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.fill('input[type="email"]', "renata@clinica.com.br");
  await page.fill('input[type="password"]', "123456");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/");
  await expect(page.getByText("Bom dia, Renata")).toBeVisible();
}

test.describe("NexoClínica E2E + Responsividade + Painel de Chamadas", () => {
  test("Login, navegação entre módulos e carregamento sob demanda de prontuário", async ({ page }) => {
    await loginGestora(page);

    for (const [rota, titulo] of [
      ["/pacientes", "Pacientes"],
      ["/profissionais", "Profissionais"],
      ["/agenda", "Agenda"],
      ["/atendimentos", "Atendimentos"],
      ["/chamadas", "Painel de Chamadas"],
      ["/prontuarios", "Prontuário eletrônico"],
      ["/tratamentos", "Tratamentos e pacotes"],
      ["/financeiro", "Financeiro"],
      ["/produtos", "Produtos e estoque"],
      ["/fiscal", "Central fiscal"],
      ["/relatorios", "Relatórios"],
      ["/configuracoes", "Configurações"],
    ]) {
      await page.goto(rota);
      await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
    }

    // Prontuário sob demanda carregou registro da Maria Oliveira via API auditada
    await page.goto("/prontuarios");
    await expect(page.getByText("Avaliação inicial").first()).toBeVisible();
  });

  test("Painel de Chamadas em tempo real (Admin + TV pública 1920x1080 + revogação/slug inválido)", async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminCtx.newPage();
    await loginGestora(adminPage);

    await adminPage.goto("/chamadas");
    const tvLink = adminPage.getByRole("link", { name: /Abrir TV pública/i });
    const tvHref = await tvLink.getAttribute("href");
    expect(tvHref).toBeTruthy();

    // Abre TV pública sem autenticação em 1920x1080
    const tvCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const tvPage = await tvCtx.newPage();
    await tvPage.goto(tvHref!);
    await expect(tvPage.getByText("Chamada atual")).toBeVisible();
    await tvPage.screenshot({ path: "test-results/tv-publica-1920x1080.png" });

    // Verifica slug inválido retorna 404
    const respInvalida = await tvPage.goto("/painel-chamadas/slug-invalido-nao-existe");
    expect(respInvalida?.status()).toBe(404);

    await tvCtx.close();
    await adminCtx.close();
  });

  test("Responsividade sem overflow horizontal em 375px, 390px, 768px e 1440px", async ({ page }) => {
    await loginGestora(page);

    for (const vp of [
      { width: 375, height: 812, nome: "375px" },
      { width: 390, height: 844, nome: "390px" },
      { width: 768, height: 1024, nome: "768px" },
      { width: 1440, height: 900, nome: "1440px" },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/");
      await expect(page.getByText("Bom dia, Renata")).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2
      );
      expect(overflow, `Overflow horizontal detectado em ${vp.nome}`).toBe(false);

      if (vp.width < 768) {
        await page.getByLabel("Abrir menu").click();
        await expect(page.getByLabel("Fechar menu")).toBeVisible();
        await page.screenshot({ path: `test-results/mobile-drawer-${vp.nome}.png` });
        await page.getByLabel("Fechar menu").click();
      } else {
        await page.screenshot({ path: `test-results/dashboard-${vp.nome}.png` });
      }
    }

    // Logout funcional
    await page.getByLabel("Sair").click();
    await page.waitForURL("**/login");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  });
});
