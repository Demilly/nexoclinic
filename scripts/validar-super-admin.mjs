import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3002";
const prisma = new PrismaClient();

let passed = 0;
let failed = 0;

function assert(cond, msg, detail = "") {
  if (cond) {
    passed++;
    console.log(`PASS | ${msg}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed++;
    console.error(`FAIL | ${msg}${detail ? ` — ${detail}` : ""}`);
  }
}

function extrairCookie(res) {
  const raw = res.headers.get("set-cookie") || "";
  const m = raw.match(/nexoclinica_sessao=[^;]+/);
  return m ? m[0] : "";
}

async function req(path, opts = {}) {
  const headers = {
    Origin: BASE,
    ...(opts.cookie ? { Cookie: opts.cookie } : {}),
    ...(opts.body && !(opts.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
    ...(opts.headers || {}),
  };
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body
      ? opts.body instanceof FormData
        ? opts.body
        : JSON.stringify(opts.body)
      : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text, cookie: extrairCookie(res) };
}

// PNG 1x1 válido em memória (sem arquivo fixo)
const PNG_1X1 = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082",
  "hex"
);

async function run() {
  const senhaProv = `Tmp${crypto.randomBytes(4).toString("hex")}9`;
  const senhaDef = `Def${crypto.randomBytes(4).toString("hex")}8`;
  const senhaReset = `Rst${crypto.randomBytes(4).toString("hex")}7`;
  const cnpjTeste = `48${String(Date.now()).slice(-10)}01`;
  const adminEmail = `admin.${Date.now()}@clinicateste.com.br`;

  let clinicaTesteId = null;
  let superAdminCriadoAqui = false;

  try {
    // Limpa eventual rate limit local para testes determinísticos
    await prisma.rateLimitBucket.deleteMany({});

    // Garante ambiente limpo de SUPER_ADMIN antes de testar bootstrap
    const jaExiste = await prisma.usuario.findFirst({ where: { papel: "SUPER_ADMIN" } });
    if (!jaExiste) {
      // 1. Bootstrap inicial via CLI
      const boot1 = spawnSync("npx", ["tsx", "scripts/admin-bootstrap.ts"], {
        input: `${senhaProv}\n`,
        encoding: "utf8",
      });
      assert(boot1.status === 0, "Bootstrap CLI provisiona primeiro SUPER_ADMIN", `exit=${boot1.status}`);
      superAdminCriadoAqui = boot1.status === 0;

      // 2. Bloqueio de bootstrap duplicado
      const boot2 = spawnSync("npx", ["tsx", "scripts/admin-bootstrap.ts"], {
        input: `${senhaProv}\n`,
        encoding: "utf8",
      });
      assert(boot2.status !== 0, "Bootstrap duplicado bloqueado com segurança", `exit=${boot2.status}`);
    } else {
      console.log("INFO | SUPER_ADMIN já existia; pulando criação inicial.");
    }

    // 3. Login com senha provisória -> redireciona para /trocar-senha
    const login1 = await req("/api/auth/login", {
      method: "POST",
      body: { email: "demilly_@hotmail.com", senha: senhaProv },
    });
    assert(
      login1.status === 200 && login1.json?.redirectTo === "/trocar-senha",
      "Login inicial do SUPER_ADMIN exige troca de senha",
      `status=${login1.status}, redirectTo=${login1.json?.redirectTo}`
    );
    const cookieProv = login1.cookie;

    // 4. Enquanto não trocar a senha, APIs administrativas ficam bloqueadas
    const bloqAntes = await req("/api/super-admin/dashboard", { cookie: cookieProv });
    assert(
      bloqAntes.status === 403 && bloqAntes.json?.codigo === "TROCA_SENHA_OBRIGATORIA",
      "Acesso ao /api/super-admin bloqueado antes da troca obrigatória de senha",
      `status=${bloqAntes.status}, codigo=${bloqAntes.json?.codigo}`
    );

    // 5. Troca obrigatória de senha
    const troca = await req("/api/auth/trocar-senha", {
      method: "POST",
      cookie: cookieProv,
      body: { senhaAtual: senhaProv, novaSenha: senhaDef, confirmarSenha: senhaDef },
    });
    assert(
      troca.status === 200 && troca.json?.redirectTo === "/super-admin",
      "Troca obrigatória de senha concluída e redireciona para /super-admin",
      `status=${troca.status}`
    );
    const cookieSuper = troca.cookie;

    // 6. Senha provisória invalidada
    const loginAntiga = await req("/api/auth/login", {
      method: "POST",
      body: { email: "demilly_@hotmail.com", senha: senhaProv },
    });
    assert(loginAntiga.status === 401, "Senha provisória invalidada após troca", `status=${loginAntiga.status}`);

    // 7. Acesso ao dashboard SUPER_ADMIN liberado
    const dash = await req("/api/super-admin/dashboard", { cookie: cookieSuper });
    assert(dash.status === 200 && typeof dash.json?.indicadores?.totalClinicas === "number", "Dashboard SUPER_ADMIN retorna KPIs reais");

    // 8. Bloqueio de usuário comum (GESTOR) nas rotas /api/super-admin
    const loginGestor = await req("/api/auth/login", {
      method: "POST",
      body: { email: "renata@clinica.com.br", senha: "123456" },
    });
    const bloqGestor = await req("/api/super-admin/empresas", { cookie: loginGestor.cookie });
    assert(bloqGestor.status === 403, "Usuário comum (GESTOR) bloqueado em /api/super-admin", `status=${bloqGestor.status}`);

    // 9. Cadastro completo de clínica + primeiro administrador
    const criar = await req("/api/super-admin/empresas", {
      method: "POST",
      cookie: cookieSuper,
      body: {
        razaoSocial: "Clínica Piloto Validação Ltda",
        nome: "Clínica Piloto Validação",
        cnpj: cnpjTeste,
        especialidadePrincipal: "Fisioterapia",
        tipoEstabelecimento: "Clínica",
        corPrimaria: "#146C53",
        corSecundaria: "#0B241E",
        email: "contato@clinicapiloto.com.br",
        telefone: "(83) 99999-0000",
        cidade: "João Pessoa",
        uf: "PB",
        planoCodigo: "CLINICA_PLUS",
        limiteUsuarios: 25,
        limiteUnidades: 5,
        situacao: "ATIVA",
        adminNome: "Gestor Piloto",
        adminEmail,
      },
    });
    assert(
      criar.status === 201 && criar.json?.clinica?.id && criar.json?.senhaTemporariaGerada,
      "Cadastro completo de clínica + primeiro administrador (GESTOR)",
      `status=${criar.status}`
    );
    clinicaTesteId = criar.json?.clinica?.id;
    const senhaTempAdmin = criar.json?.senhaTemporariaGerada;

    // 10. Unicidade de CNPJ
    const cnpjDup = await req("/api/super-admin/empresas", {
      method: "POST",
      cookie: cookieSuper,
      body: {
        razaoSocial: "Outra Razão Ltda",
        nome: "Outra Clínica",
        cnpj: cnpjTeste,
        email: "outra@clinica.com.br",
        adminNome: "Outro Admin",
        adminEmail: `outro.${Date.now()}@clinica.com.br`,
      },
    });
    assert(cnpjDup.status === 409 && cnpjDup.json?.codigo === "CNPJ_DUPLICADO", "Unicidade de CNPJ bloqueia duplicidade (409)");

    // 11. Upload de logo PNG válido + servir arquivo
    const fdPng = new FormData();
    fdPng.append("tipo", "logo");
    fdPng.append("arquivo", new Blob([PNG_1X1], { type: "image/png" }), "logo.png");
    const upPng = await req(`/api/super-admin/empresas/${clinicaTesteId}/upload`, {
      method: "POST",
      cookie: cookieSuper,
      body: fdPng,
    });
    assert(upPng.status === 200 && upPng.json?.url?.startsWith("/api/arquivos/clinicas/"), "Upload de logo PNG válido aceito e salvo fora do banco");

    const getLogo = await fetch(`${BASE}${upPng.json.url}`);
    assert(getLogo.status === 200 && getLogo.headers.get("content-type") === "image/png", "Logo servida com Content-Type correto e isolamento por clínica");

    // 12. Bloqueio de SVG malicioso (<script>)
    const fdSvgMal = new FormData();
    fdSvgMal.append("tipo", "logo");
    fdSvgMal.append("arquivo", new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], { type: "image/svg+xml" }), "x.svg");
    const upMal = await req(`/api/super-admin/empresas/${clinicaTesteId}/upload`, {
      method: "POST",
      cookie: cookieSuper,
      body: fdSvgMal,
    });
    assert(upMal.status === 400 && upMal.json?.codigo === "SVG_INSEGURO", "Upload de SVG com <script> bloqueado (400)");

    // 13. Primeiro administrador entra, troca senha e só vê sua própria clínica (isolamento)
    const loginAdmin1 = await req("/api/auth/login", {
      method: "POST",
      body: { email: adminEmail, senha: senhaTempAdmin },
    });
    assert(loginAdmin1.status === 200 && loginAdmin1.json?.redirectTo === "/trocar-senha", "Primeiro administrador da clínica precisa trocar senha provisória");

    const novaSenhaAdmin = `Adm${crypto.randomBytes(4).toString("hex")}5`;
    const trocaAdmin = await req("/api/auth/trocar-senha", {
      method: "POST",
      cookie: loginAdmin1.cookie,
      body: { senhaAtual: senhaTempAdmin, novaSenha: novaSenhaAdmin, confirmarSenha: novaSenhaAdmin },
    });
    assert(trocaAdmin.status === 200 && trocaAdmin.json?.redirectTo === "/", "Troca de senha do administrador da clínica concluída");

    const pacientesNovaClinica = await req("/api/pacientes", { cookie: trocaAdmin.cookie });
    assert(
      pacientesNovaClinica.status === 200 && Array.isArray(pacientesNovaClinica.json) && pacientesNovaClinica.json.length === 0,
      "Isolamento multi-tenant: nova clínica não vê pacientes de outras clínicas"
    );

    // 14. Suspensão da clínica bloqueia acesso operacional, preserva dados e mantém acesso SUPER_ADMIN
    const susp = await req(`/api/super-admin/empresas/${clinicaTesteId}`, {
      method: "PATCH",
      cookie: cookieSuper,
      body: { acao: "SUSPENDER", motivoSuspensao: "Teste automatizado de suspensão" },
    });
    assert(susp.status === 200 && susp.json?.situacao === "SUSPENSA", "Clínica suspensa pelo SUPER_ADMIN");

    const apiAposSusp = await req("/api/pacientes", { cookie: trocaAdmin.cookie });
    assert(apiAposSusp.status === 401 || apiAposSusp.status === 403, "Sessão operacional da clínica suspensa bloqueada imediatamente", `status=${apiAposSusp.status}`);

    const loginSusp = await req("/api/auth/login", {
      method: "POST",
      body: { email: adminEmail, senha: novaSenhaAdmin },
    });
    assert(loginSusp.status === 403 && loginSusp.json?.codigo === "CLINICA_SUSPENSA", "Novo login de clínica suspensa bloqueado (403)");

    const superVeSuspensa = await req(`/api/super-admin/empresas/${clinicaTesteId}`, { cookie: cookieSuper });
    assert(superVeSuspensa.status === 200 && superVeSuspensa.json?.situacao === "SUSPENSA", "SUPER_ADMIN mantém acesso completo à clínica suspensa");

    // 15. Reativação da clínica
    const reat = await req(`/api/super-admin/empresas/${clinicaTesteId}`, {
      method: "PATCH",
      cookie: cookieSuper,
      body: { acao: "REATIVAR" },
    });
    assert(reat.status === 200 && reat.json?.situacao === "ATIVA", "Clínica reativada pelo SUPER_ADMIN");

    const loginReat = await req("/api/auth/login", {
      method: "POST",
      body: { email: adminEmail, senha: novaSenhaAdmin },
    });
    assert(loginReat.status === 200, "Login da clínica volta a funcionar após reativação");

    // 16. Recuperação de senha via CLI (admin:reset-password)
    const resetCli = spawnSync("npx", ["tsx", "scripts/admin-reset-password.ts"], {
      input: `${senhaReset}\n`,
      encoding: "utf8",
    });
    assert(resetCli.status === 0, "Recuperação CLI (admin:reset-password) redefine senha e revoga sessões");

    const aposReset = await req("/api/super-admin/dashboard", { cookie: cookieSuper });
    assert(aposReset.status === 401, "Sessão anterior do SUPER_ADMIN revogada após admin:reset-password");

    // 17. Auditoria administrativa gravada no banco
    const eventos = await prisma.auditoriaAcesso.findMany({
      where: {
        operacao: {
          in: [
            "SUPER_ADMIN_PROVISIONADO",
            "LOGIN_ADMINISTRATIVO",
            "CLINICA_CRIADA",
            "LOGO_ALTERADA",
            "ADMINISTRADOR_CRIADO",
            "CLINICA_SUSPENSA",
            "CLINICA_REATIVADA",
          ],
        },
      },
      select: { operacao: true },
    });
    const ops = new Set(eventos.map((e) => e.operacao));
    assert(
      ops.has("CLINICA_CRIADA") && ops.has("LOGO_ALTERADA") && ops.has("CLINICA_SUSPENSA") && ops.has("CLINICA_REATIVADA"),
      "Trilha de auditoria administrativa gravada no PostgreSQL",
      `ops=${Array.from(ops).join(",")}`
    );
  } finally {
    // Limpeza dos dados efêmeros do teste para deixar o ambiente pronto para o bootstrap real do proprietário
    if (clinicaTesteId) {
      await prisma.auditoriaAcesso.deleteMany({ where: { clinicaId: clinicaTesteId } });
      await prisma.clinica.deleteMany({ where: { id: clinicaTesteId } });
    }
    if (superAdminCriadoAqui) {
      await prisma.auditoriaAcesso.deleteMany({ where: { clinicaId: null } });
      await prisma.usuario.deleteMany({ where: { email: "demilly_@hotmail.com", papel: "SUPER_ADMIN" } });
    }
    await prisma.$disconnect();
  }

  console.log(`\nTOTAL SUPER_ADMIN: ${passed}/${passed + failed} aprovados.`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
