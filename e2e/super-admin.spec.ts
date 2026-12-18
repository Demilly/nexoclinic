import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const PNG_1X1 = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082",
  "hex"
);

test.describe("SUPER_ADMIN — Primeiro Acesso, Troca de Senha e Cadastro de Clínica E2E", () => {
  test("Fluxo completo no navegador: Bootstrap -> Login -> Troca obrigatória -> /super-admin -> Cadastro de clínica com logo -> Bloqueio de usuário comum", async ({
    browser,
  }) => {
    const senhaProv = `E2eProv${crypto.randomBytes(3).toString("hex")}9`;
    const senhaDef = `E2eDef${crypto.randomBytes(3).toString("hex")}8`;
    const cnpj = `59${String(Date.now()).slice(-10)}01`;
    const adminEmail = `gestor.e2e.${Date.now()}@clinicae2e.com.br`;

    await prisma.rateLimitBucket.deleteMany({});
    const jaExiste = await prisma.usuario.findFirst({ where: { papel: "SUPER_ADMIN" } });
    let criadoAqui = false;
    if (!jaExiste) {
      const boot = spawnSync("npx", ["tsx", "scripts/admin-bootstrap.ts"], {
        input: `${senhaProv}\n`,
        encoding: "utf8",
      });
      expect(boot.status).toBe(0);
      criadoAqui = true;
    }

    let clinicaCriadaId: string | null = null;

    try {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();

      // 1. Login com senha provisória -> /trocar-senha
      await page.goto("/login");
      await page.fill('input[type="email"]', "demilly_@hotmail.com");
      await page.fill('input[type="password"]', senhaProv);
      await page.click('button[type="submit"]');
      await page.waitForURL("**/trocar-senha");
      await expect(page.getByText("Troca obrigatória de senha")).toBeVisible();

      // 2. Troca obrigatória de senha -> /super-admin
      await page.fill("#senhaAtual", senhaProv);
      await page.fill("#novaSenha", senhaDef);
      await page.fill("#confirmarSenha", senhaDef);
      await page.click('button[type="submit"]');
      await page.waitForURL("**/super-admin");
      await expect(page.getByText("Bem-vindo, Demilly")).toBeVisible();

      // 3. Navegação pelas áreas administrativas
      for (const [rota, titulo] of [
        ["/super-admin/empresas", "Empresas / Clínicas"],
        ["/super-admin/usuarios", "Usuários da Plataforma"],
        ["/super-admin/planos", "Planos e Assinaturas"],
        ["/super-admin/configuracoes", "Configurações da Plataforma"],
        ["/super-admin/auditoria", "Auditoria da Plataforma"],
        ["/super-admin/seguranca", "Segurança e Sessões Ativas"],
      ]) {
        await page.goto(rota);
        await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
      }

      // 4. Cadastro completo de clínica pelo Wizard de 6 etapas com upload de logo
      await page.goto("/super-admin/empresas");
      await page.getByTestId("btn-nova-clinica").click();
      const modal = page.getByRole("dialog");

      // Etapa 1
      await modal.locator("input").nth(0).fill("Clínica E2E Saúde Integrada Ltda");
      await modal.locator("input").nth(1).fill("Clínica E2E Saúde");
      await modal.locator("input").nth(2).fill(cnpj);
      await modal.getByRole("button", { name: "Próxima etapa" }).click();

      // Etapa 2 (Upload logo PNG)
      await modal.locator('input[type="file"]').first().setInputFiles({
        name: "logo-e2e.png",
        mimeType: "image/png",
        buffer: PNG_1X1,
      });
      await expect(modal.getByText("Pré-visualização pronta para envio")).toBeVisible();
      await modal.getByRole("button", { name: "Próxima etapa" }).click();

      // Etapa 3 (Contato)
      await modal.locator('input[type="email"]').first().fill("contato@clinicae2e.com.br");
      await modal.getByRole("button", { name: "Próxima etapa" }).click();

      // Etapa 4 (Responsável)
      await modal.getByRole("button", { name: "Próxima etapa" }).click();

      // Etapa 5 (Plano)
      await modal.getByRole("button", { name: "Próxima etapa" }).click();

      // Etapa 6 (Primeiro administrador)
      await modal.locator("input").nth(0).fill("Gestora E2E");
      await modal.locator('input[type="email"]').first().fill(adminEmail);
      await modal.getByRole("button", { name: "Concluir cadastro" }).click();

      await expect(page.getByTestId("box-credencial-admin")).toBeVisible({ timeout: 10000 });
      await expect(page.getByTestId("senha-temp-gerada")).toBeVisible();

      const clinicaDb = await prisma.clinica.findUnique({ where: { cnpj } });
      expect(clinicaDb).toBeTruthy();
      expect(clinicaDb?.logoUrl).toMatch(/^\/api\/arquivos\/clinicas\//);
      clinicaCriadaId = clinicaDb?.id ?? null;

      await ctx.close();

      // 5. Bloqueio de usuário comum tentando acessar /super-admin
      const userCtx = await browser.newContext();
      const userPage = await userCtx.newPage();
      await userPage.goto("/login");
      await userPage.fill('input[type="email"]', "renata@clinica.com.br");
      await userPage.fill('input[type="password"]', "123456");
      await userPage.click('button[type="submit"]');
      await userPage.waitForURL("**/");

      await userPage.goto("/super-admin");
      await userPage.waitForURL((url) => !url.pathname.startsWith("/super-admin"));
      await userCtx.close();
    } finally {
      if (clinicaCriadaId) {
        await prisma.auditoriaAcesso.deleteMany({ where: { clinicaId: clinicaCriadaId } });
        await prisma.clinica.deleteMany({ where: { id: clinicaCriadaId } });
      }
      if (criadoAqui) {
        await prisma.auditoriaAcesso.deleteMany({ where: { clinicaId: null } });
        await prisma.usuario.deleteMany({ where: { email: "demilly_@hotmail.com", papel: "SUPER_ADMIN" } });
      }
      await prisma.$disconnect();
    }
  });
});
