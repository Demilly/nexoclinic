import "dotenv/config";
import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import { SignJWT } from "jose";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const PNG_VALIDO = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082",
  "hex"
);
// SVG válido 32x32 limpo (sem scripts) para testar substituição e renderização real no navegador
const SVG_VALIDO = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#0F7659"/><circle cx="16" cy="16" r="8" fill="#ffffff"/></svg>',
  "utf8"
);

async function criarCookieSuperAdmin() {
  const superAdmin = await prisma.usuario.findFirst({ where: { papel: "SUPER_ADMIN" } });
  if (!superAdmin) throw new Error("SUPER_ADMIN não encontrado no banco local.");

  const sessao = await prisma.sessao.create({
    data: {
      usuarioId: superAdmin.id,
      clinicaId: null,
      expiraEm: new Date(Date.now() + 15 * 60_000),
    },
  });

  const segredo = new TextEncoder().encode(process.env.SESSION_SECRET!.trim());
  const token = await new SignJWT({
    sid: sessao.id,
    uid: superAdmin.id,
    cid: null,
    role: "SUPER_ADMIN",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(segredo);

  return { sessaoId: sessao.id, token };
}

test.describe("Upload de Logo da Clínica — Cadastro, Substituição, Reload e Segurança", () => {
  test("Cadastro com logo PNG -> Substituição por JPG -> Persistência após reload -> Bloqueio de usuário comum", async ({
    browser,
  }) => {
    const baseURL = process.env.TEST_BASE_URL || "http://127.0.0.1:3001";
    const { sessaoId, token } = await criarCookieSuperAdmin();
    const cnpj = `63${String(Date.now()).slice(-10)}01`;
    const adminEmail = `logo.e2e.${Date.now()}@clinica.test`;
    let clinicaId: string | null = null;

    try {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addCookies([
        {
          name: "nexoclinica_sessao",
          value: token,
          url: baseURL,
          httpOnly: true,
          sameSite: "Lax",
        },
      ]);
      const page = await ctx.newPage();

      // 1. Cadastro de clínica com upload de logo PNG
      await page.goto(`${baseURL}/super-admin/empresas`);
      await page.getByTestId("btn-nova-clinica").click();
      const modal = page.getByRole("dialog");

      await modal.locator("input").nth(0).fill("Clínica Logo Teste Ltda");
      await modal.locator("input").nth(1).fill("Clínica Logo Teste");
      await modal.locator("input").nth(2).fill(cnpj);
      await modal.getByRole("button", { name: "Próxima etapa" }).click();

      await modal.locator('input[type="file"]').first().setInputFiles({
        name: "logo-inicial.png",
        mimeType: "image/png",
        buffer: PNG_VALIDO,
      });
      await expect(modal.getByText("Pré-visualização pronta para envio")).toBeVisible();
      await modal.getByRole("button", { name: "Próxima etapa" }).click();

      await modal.locator('input[type="email"]').first().fill("contato@clinicalogo.test");
      await modal.getByRole("button", { name: "Próxima etapa" }).click();
      await modal.getByRole("button", { name: "Próxima etapa" }).click();
      await modal.getByRole("button", { name: "Próxima etapa" }).click();

      await modal.locator("input").nth(0).fill("Admin Logo");
      await modal.locator('input[type="email"]').first().fill(adminEmail);
      await modal.getByRole("button", { name: "Concluir cadastro" }).click();

      await expect(page.getByTestId("box-credencial-admin")).toBeVisible({ timeout: 10000 });

      const clinicaDb = await prisma.clinica.findUnique({ where: { cnpj } });
      expect(clinicaDb?.id).toBeTruthy();
      expect(clinicaDb?.logoUrl).toMatch(/^\/api\/arquivos\/clinicas\/.+\.png$/);
      clinicaId = clinicaDb!.id;

      // 2. Edição e substituição da logo por JPG em /super-admin/empresas/[id]
      await page.goto(`${baseURL}/super-admin/empresas/${clinicaId}`);
      await page.getByRole("button", { name: "Identidade visual" }).click();

      const imgLogo = page.getByTestId("img-logo");
      await expect(imgLogo).toBeVisible();
      const srcAntes = await imgLogo.getAttribute("src");
      expect(srcAntes).toMatch(/\.png$/);

      // Seleciona nova imagem SVG -> preview -> Salvar imagem
      await page.getByTestId("input-logo").setInputFiles({
        name: "logo-nova.svg",
        mimeType: "image/svg+xml",
        buffer: SVG_VALIDO,
      });
      await expect(page.getByText(/Pré-visualização: logo-nova\.svg/)).toBeVisible();
      await page.getByTestId("btn-enviar-logo").click();
      await expect(page.getByText("Imagem enviada e atualizada com sucesso.")).toBeVisible({ timeout: 8000 });

      await expect
        .poll(async () => page.getByTestId("img-logo").getAttribute("src"), { timeout: 5000 })
        .toMatch(/\.svg$/);

      // Aguarda o navegador concluir o carregamento real da imagem (naturalWidth > 0)
      await expect
        .poll(
          async () =>
            page.getByTestId("img-logo").evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
          { timeout: 5000 }
        )
        .toBe(true);

      // 3. Recarrega a página e confirma persistência real da logo
      await page.reload();
      await page.getByRole("button", { name: "Identidade visual" }).click();
      await expect(page.getByTestId("img-logo")).toBeVisible();
      expect(await page.getByTestId("img-logo").getAttribute("src")).toMatch(/\.svg$/);
      await expect
        .poll(
          async () =>
            page.getByTestId("img-logo").evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
          { timeout: 5000 }
        )
        .toBe(true);

      await ctx.close();

      // 4. Usuário comum continua bloqueado no upload (403)
      const userCtx = await browser.newContext();
      const userPage = await userCtx.newPage();
      await userPage.goto(`${baseURL}/login`);
      await userPage.fill('input[type="email"]', "renata@clinica.com.br");
      await userPage.fill('input[type="password"]', "123456");
      await userPage.click('button[type="submit"]');
      await userPage.waitForURL("**/");

      const statusBloq = await userPage.evaluate(async (cid) => {
        const fd = new FormData();
        fd.append("tipo", "logo");
        fd.append("arquivo", new Blob(["fake"], { type: "image/png" }), "x.png");
        const r = await fetch(`/api/super-admin/empresas/${cid}/upload`, { method: "POST", body: fd });
        return r.status;
      }, clinicaId);
      expect(statusBloq).toBe(403);
      await userCtx.close();
    } finally {
      if (clinicaId) {
        const pasta = path.resolve(process.cwd(), "storage", "uploads", "clinicas", clinicaId);
        await fs.rm(pasta, { recursive: true, force: true }).catch(() => undefined);
        await prisma.auditoriaAcesso.deleteMany({ where: { clinicaId } });
        await prisma.clinica.deleteMany({ where: { id: clinicaId } });
      }
      await prisma.sessao.deleteMany({ where: { id: sessaoId } });
      await prisma.$disconnect();
    }
  });
});
