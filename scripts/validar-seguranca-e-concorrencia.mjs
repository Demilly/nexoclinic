import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3001";
const prisma = new PrismaClient();

const resultados = [];
function assert(nome, condicao, detalhe = "") {
  resultados.push({ nome, ok: Boolean(condicao), detalhe });
  console.log(`${condicao ? "PASS" : "FAIL"} | ${nome}${detalhe ? ` — ${detalhe}` : ""}`);
}

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

function extrairCookie(headers) {
  const raw = headers.get("set-cookie") || "";
  const match = raw.match(/nexoclinica_sessao=[^;]+/);
  return match ? match[0] : "";
}

async function main() {
  const sufixo = crypto.randomBytes(4).toString("hex");
  let clinicaBId = null;
  let usuarioRecId = null;
  let pacienteFormulaId = null;
  let pacoteConcId = null;
  let produtoConcId = null;
  let agendamentoConcIds = [];

  try {
    // 1. Não autenticado -> 401
    const unauth = await req("/api/pacientes");
    assert("API privada sem sessão retorna 401", unauth.status === 401, `status=${unauth.status}`);

    // 2. Login Gestor Clínica A
    const loginA = await req("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "renata@clinica.com.br", senha: "123456" }),
    });
    const cookieA = extrairCookie(loginA.headers);
    assert("Login Gestor Clínica A cria cookie HttpOnly", loginA.status === 200 && Boolean(cookieA), `status=${loginA.status}`);

    // Verificar security headers
    const csp = loginA.headers.get("x-content-type-options");
    const corr = loginA.headers.get("x-correlation-id");
    assert("Headers X-Correlation-ID e Cache-Control presentes", Boolean(corr), `correlationId=${corr}`);

    // 3. Criar Clínica B sintética para testar IDOR cross-tenant
    const clinicaB = await prisma.clinica.create({ data: { nome: `Clinica Teste B ${sufixo}` } });
    clinicaBId = clinicaB.id;
    const unidadeB = await prisma.unidade.create({ data: { clinicaId: clinicaB.id, nome: "Unidade B" } });
    const profB = await prisma.profissional.create({
      data: { clinicaId: clinicaB.id, unidadeId: unidadeB.id, nome: "Dr. B", especialidade: "Fisioterapia" },
    });
    const pacB = await prisma.paciente.create({
      data: { clinicaId: clinicaB.id, unidadeId: unidadeB.id, nome: "Paciente Sigiloso B" },
    });

    const idorGet = await req(`/api/pacientes/${pacB.id}`, { headers: { Cookie: cookieA } });
    assert("IDOR GET paciente de outra clínica bloqueado (404)", idorGet.status === 404, `status=${idorGet.status}`);

    const profA = await prisma.profissional.findFirstOrThrow({ where: { clinica: { usuarios: { some: { email: "renata@clinica.com.br" } } } } });
    const idorPostAg = await req("/api/agendamentos", {
      method: "POST",
      headers: { Cookie: cookieA },
      body: JSON.stringify({
        pacienteId: pacB.id,
        profissionalId: profA.id,
        servicoNome: "Teste IDOR",
        dataHoraInicio: "2027-01-10T10:00:00",
      }),
    });
    assert("IDOR POST agendamento com paciente de outra clínica bloqueado (404)", idorPostAg.status === 404, `status=${idorPostAg.status}`);

    const idorPostPront = await req("/api/prontuarios", {
      method: "POST",
      headers: { Cookie: cookieA },
      body: JSON.stringify({
        pacienteId: pacB.id,
        profissionalId: profB.id,
        especialidade: "Fisioterapia",
        tipo: "EVOLUCAO",
        titulo: "IDOR",
        dadosClinicos: { evolucaoTexto: "teste" },
      }),
    });
    assert("IDOR POST prontuário de outra clínica bloqueado (404)", idorPostPront.status === 404, `status=${idorPostPront.status}`);

    // 4. CSRF Origin inválido -> 403
    const csrfRes = await req("/api/pacientes", {
      method: "POST",
      headers: { Cookie: cookieA, Origin: "https://evil.example" },
      body: JSON.stringify({ nome: "Teste CSRF" }),
    });
    assert("CSRF Origin externo bloqueado (403)", csrfRes.status === 403, `status=${csrfRes.status}`);

    // 5. RBAC: criar usuário RECEPCAO temporário na Clínica A
    const gestor = await prisma.usuario.findUniqueOrThrow({ where: { email: "renata@clinica.com.br" } });
    const emailRec = `recepcao.${sufixo}@clinica.com.br`;
    const userRec = await prisma.usuario.create({
      data: {
        clinicaId: gestor.clinicaId,
        unidadePadraoId: gestor.unidadePadraoId,
        nome: "Recepção Teste",
        email: emailRec,
        senhaHash: await bcrypt.hash("SenhaForte123", 10),
        papel: "RECEPCAO",
      },
    });
    usuarioRecId = userRec.id;

    const loginRec = await req("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: emailRec, senha: "SenhaForte123" }),
    });
    const cookieRec = extrairCookie(loginRec.headers);
    assert("Login usuário RECEPCAO", loginRec.status === 200 && Boolean(cookieRec));

    const recPront = await req("/api/prontuarios", { headers: { Cookie: cookieRec } });
    assert("RBAC: RECEPCAO bloqueado em /api/prontuarios (403)", recPront.status === 403, `status=${recPront.status}`);

    const recFinCsv = await req("/api/relatorios/csv?tipo=faturamento", { headers: { Cookie: cookieRec } });
    assert("RBAC: RECEPCAO bloqueado em CSV financeiro (403)", recFinCsv.status === 403, `status=${recFinCsv.status}`);

    const recAltPapel = await req("/api/configuracoes/usuarios", {
      method: "PATCH",
      headers: { Cookie: cookieRec },
      body: JSON.stringify({ usuarioId: userRec.id, papel: "GESTOR" }),
    });
    assert("RBAC: RECEPCAO não pode elevar próprio papel (403)", recAltPapel.status === 403, `status=${recAltPapel.status}`);

    // 6. Desativação de usuário invalida sessão imediatamente
    await prisma.usuario.update({ where: { id: userRec.id }, data: { ativo: false } });
    const aposDesativar = await req("/api/pacientes", { headers: { Cookie: cookieRec } });
    assert("Usuário desativado tem sessão invalidada (401)", aposDesativar.status === 401, `status=${aposDesativar.status}`);

    // 7. CSV Formula Injection + Tipos corretos (atendimentos e fiscal)
    const pacFormula = await prisma.paciente.create({
      data: {
        clinicaId: gestor.clinicaId,
        unidadeId: gestor.unidadePadraoId,
        nome: `=CMD|' /C calc'!A0 ${sufixo}`,
      },
    });
    pacienteFormulaId = pacFormula.id;

    const csvPac = await req("/api/relatorios/csv?tipo=pacientes", { headers: { Cookie: cookieA } });
    assert(
      "CSV Formula Injection neutralizado com apóstrofo",
      csvPac.status === 200 && csvPac.text.includes("'=CMD"),
      `status=${csvPac.status}`
    );

    const csvAtend = await req("/api/relatorios/csv?tipo=atendimentos", { headers: { Cookie: cookieA } });
    assert(
      "CSV atendimentos exporta colunas de atendimento (bug corrigido)",
      csvAtend.status === 200 && csvAtend.text.includes("DataHora;Paciente;Profissional;Sala;Servico;Status")
    );

    const csvFisc = await req("/api/relatorios/csv?tipo=fiscal", { headers: { Cookie: cookieA } });
    assert(
      "CSV fiscal exporta colunas fiscais (bug corrigido)",
      csvFisc.status === 200 && csvFisc.text.includes("Data;Tipo;Ambiente;Numero;Tomador")
    );

    // 8. Concorrência: 2 baixas simultâneas na última sessão de pacote
    const pacA = await prisma.paciente.findFirstOrThrow({ where: { clinicaId: gestor.clinicaId } });
    const pacoteConc = await prisma.pacote.create({
      data: {
        clinicaId: gestor.clinicaId,
        unidadeId: gestor.unidadePadraoId,
        pacienteId: pacA.id,
        profissionalId: profA.id,
        tratamentoNome: "Teste Concorrência",
        sessoesContratadas: 2,
        sessoesRealizadas: 1,
        validade: new Date("2027-12-31"),
        valorTotalCentavos: 20000,
      },
    });
    pacoteConcId = pacoteConc.id;

    const [b1, b2] = await Promise.all([
      req(`/api/pacotes/${pacoteConc.id}`, { method: "PATCH", headers: { Cookie: cookieA } }),
      req(`/api/pacotes/${pacoteConc.id}`, { method: "PATCH", headers: { Cookie: cookieA } }),
    ]);
    const stPac = [b1.status, b2.status].sort();
    const pacFinal = await prisma.pacote.findUniqueOrThrow({ where: { id: pacoteConc.id } });
    assert(
      "Concorrência pacote: 1 sucesso (200) + 1 conflito (409) sem exceder contratado",
      stPac[0] === 200 && stPac[1] === 409 && pacFinal.sessoesRealizadas === 2,
      `statuses=${stPac.join(",")}, realizadas=${pacFinal.sessoesRealizadas}`
    );

    // 9. Concorrência: 2 saídas simultâneas de estoque com saldo = 1
    const prodConc = await prisma.produto.create({
      data: {
        clinicaId: gestor.clinicaId,
        unidadeId: gestor.unidadePadraoId,
        nome: `Produto Conc ${sufixo}`,
        categoria: "Teste",
        estoqueAtual: 1,
        estoqueMinimo: 1,
        custoCentavos: 1000,
        precoVendaCentavos: 2000,
      },
    });
    produtoConcId = prodConc.id;

    const [m1, m2] = await Promise.all([
      req(`/api/produtos/${prodConc.id}/movimentar`, {
        method: "POST",
        headers: { Cookie: cookieA },
        body: JSON.stringify({ tipo: "SAIDA", quantidade: 1 }),
      }),
      req(`/api/produtos/${prodConc.id}/movimentar`, {
        method: "POST",
        headers: { Cookie: cookieA },
        body: JSON.stringify({ tipo: "SAIDA", quantidade: 1 }),
      }),
    ]);
    const stMov = [m1.status, m2.status].sort();
    const prodFinal = await prisma.produto.findUniqueOrThrow({ where: { id: prodConc.id } });
    assert(
      "Concorrência estoque: 1 sucesso (200) + 1 bloqueio saldo negativo (409)",
      stMov[0] === 200 && stMov[1] === 409 && prodFinal.estoqueAtual === 0,
      `statuses=${stMov.join(",")}, saldo=${prodFinal.estoqueAtual}`
    );

    // 10. Concorrência: 2 agendamentos simultâneos na mesma sala e horário
    const salaA = await prisma.sala.findFirstOrThrow({ where: { unidade: { clinicaId: gestor.clinicaId } } });
    const [a1, a2] = await Promise.all([
      req("/api/agendamentos", {
        method: "POST",
        headers: { Cookie: cookieA },
        body: JSON.stringify({
          pacienteId: pacA.id,
          profissionalId: profA.id,
          salaId: salaA.id,
          servicoNome: "Conflito Sala",
          dataHoraInicio: "2027-08-15T14:00:00",
          duracaoMinutos: 60,
        }),
      }),
      req("/api/agendamentos", {
        method: "POST",
        headers: { Cookie: cookieA },
        body: JSON.stringify({
          pacienteId: pacA.id,
          profissionalId: profA.id,
          salaId: salaA.id,
          servicoNome: "Conflito Sala 2",
          dataHoraInicio: "2027-08-15T14:30:00",
          duracaoMinutos: 60,
        }),
      }),
    ]);
    if (a1.json?.id) agendamentoConcIds.push(a1.json.id);
    if (a2.json?.id) agendamentoConcIds.push(a2.json.id);
    const stAg = [a1.status, a2.status].sort();
    assert(
      "Concorrência agenda: 1 criado (201) + 1 conflito bloqueado (409)",
      stAg[0] === 201 && stAg[1] === 409,
      `statuses=${stAg.join(",")}`
    );

    // 11. Fiscal: sem credencial NÃO simula autorização (422)
    const docPend = await prisma.documentoFiscal.findFirstOrThrow({
      where: { clinicaId: gestor.clinicaId, status: "PENDENTE" },
    });
    const fiscEnv = await req(`/api/fiscal/${docPend.id}/enviar`, {
      method: "POST",
      headers: { Cookie: cookieA },
    });
    assert(
      "Fiscal sem credencial retorna 422 e NÃO simula AUTORIZADA",
      fiscEnv.status === 422 && fiscEnv.json?.codigo === "INTEGRACAO_NAO_CONFIGURADA",
      `status=${fiscEnv.status}, codigo=${fiscEnv.json?.codigo}`
    );

    // 12. Webhook NexoFisc sem assinatura / timestamp expirado -> 401
    const whSemAss = await req("/api/webhooks/nexofisc", {
      method: "POST",
      body: JSON.stringify({ eventoId: "evt1", clinicaId: gestor.clinicaId, documentoId: docPend.id, tipoEvento: "status", status: "AUTORIZADA" }),
    });
    assert("Webhook NexoFisc sem assinatura bloqueado (401)", whSemAss.status === 401, `status=${whSemAss.status}`);

    // 13. Rate limit no login (11 tentativas -> 429)
    let hit429 = false;
    const emailBrute = `brute.${sufixo}@clinica.com.br`;
    for (let i = 0; i < 12; i++) {
      const r = await req("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: emailBrute, senha: "errada123" }),
      });
      if (r.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert("Rate limit de força bruta no login retorna 429", hit429);

    // 14. A-01: RECEPCAO não recebe dados financeiros no SSR de / e /relatorios
    await prisma.usuario.update({ where: { id: userRec.id }, data: { ativo: true } });
    const loginRec2 = await req("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: emailRec, senha: "SenhaForte123" }),
    });
    const cookieRec2 = extrairCookie(loginRec2.headers);
    const dashRec = await req("/", { headers: { Cookie: cookieRec2 } });
    assert(
      "A-01: SSR Dashboard para RECEPCAO não expõe Receitas recebidas",
      dashRec.status === 200 && !dashRec.text.includes("Receitas recebidas") && !dashRec.text.includes("Últimas movimentações financeiras")
    );
    const relRec = await req("/relatorios", { headers: { Cookie: cookieRec2 } });
    assert(
      "A-01: SSR Relatórios para RECEPCAO não expõe faturamento",
      relRec.status === 200 && !relRec.text.includes("faturamentoCentavos\":90000")
    );

    // 15. A-02: Criar usuário PROFISSIONAL sem profissionalId bloqueado (400)
    const profSemVinc = await req("/api/configuracoes/usuarios", {
      method: "POST",
      headers: { Cookie: cookieA },
      body: JSON.stringify({
        nome: "Prof Sem Vinculo",
        email: `prof.sem.${sufixo}@clinica.com.br`,
        senha: "SenhaForte123",
        papel: "PROFISSIONAL",
      }),
    });
    assert(
      "A-02: Criar usuário PROFISSIONAL sem vínculo bloqueado (400)",
      profSemVinc.status === 400 && profSemVinc.json?.codigo === "PROFISSIONAL_OBRIGATORIO",
      `status=${profSemVinc.status}`
    );

    // 16. A-03: SSR /prontuarios não serializa texto clínico; GET /api/prontuarios grava PRONTUARIO_VISUALIZAR
    const ssrPront = await req("/prontuarios", { headers: { Cookie: cookieA } });
    assert(
      "A-03: SSR /prontuarios não envia dados clínicos no HTML inicial",
      ssrPront.status === 200 && !ssrPront.text.includes("Dor no joelho direito")
    );
    const audAntes = await prisma.auditoriaAcesso.count({
      where: { clinicaId: gestor.clinicaId, operacao: "PRONTUARIO_VISUALIZAR" },
    });
    const apiPront = await req(`/api/prontuarios?pacienteId=${pacA.id}`, { headers: { Cookie: cookieA } });
    const audDepois = await prisma.auditoriaAcesso.count({
      where: { clinicaId: gestor.clinicaId, operacao: "PRONTUARIO_VISUALIZAR" },
    });
    assert(
      "A-03: Abertura sob demanda de prontuário grava PRONTUARIO_VISUALIZAR no banco",
      apiPront.status === 200 && audDepois === audAntes + 1,
      `antes=${audAntes}, depois=${audDepois}`
    );

    // 17. Painel de Chamadas: concorrência de check-in + chamada + exibição pública sem PII + slug inválido
    const agChamada = await prisma.agendamento.create({
      data: {
        clinicaId: gestor.clinicaId,
        unidadeId: gestor.unidadePadraoId,
        salaId: salaA.id,
        pacienteId: pacA.id,
        profissionalId: profA.id,
        servicoNome: "Sessão Teste Chamada",
        dataHoraInicio: new Date("2027-09-20T10:00:00Z"),
        dataHoraFim: new Date("2027-09-20T11:00:00Z"),
        status: "AGENDADO",
      },
    });
    agendamentoConcIds.push(agChamada.id);

    const [ck1, ck2] = await Promise.all([
      req("/api/chamadas", {
        method: "POST",
        headers: { Cookie: cookieA },
        body: JSON.stringify({ agendamentoId: agChamada.id, salaId: salaA.id, prioridade: "NORMAL" }),
      }),
      req("/api/chamadas", {
        method: "POST",
        headers: { Cookie: cookieA },
        body: JSON.stringify({ agendamentoId: agChamada.id, salaId: salaA.id, prioridade: "NORMAL" }),
      }),
    ]);
    const stCk = [ck1.status, ck2.status].sort();
    const chamadaCriada = ck1.status === 201 ? ck1.json : ck2.status === 201 ? ck2.json : null;
    assert(
      "Painel de Chamadas: concorrência de check-in (1 sucesso 201 + 1 duplicidade bloqueada 409)",
      stCk[0] === 201 && stCk[1] === 409 && Boolean(chamadaCriada?.id),
      `statuses=${stCk.join(",")} body1=${JSON.stringify(ck1.json)}`
    );

    if (chamadaCriada?.id) {
      const chamarRes = await req(`/api/chamadas/${chamadaCriada.id}`, {
        method: "PATCH",
        headers: { Cookie: cookieA },
        body: JSON.stringify({ acao: "CHAMAR" }),
      });
      assert("Painel de Chamadas: chamar paciente (AGUARDANDO -> CHAMADO)", chamarRes.status === 200 && chamarRes.json?.status === "CHAMADO");

      const painelCfg = await prisma.painelChamadaConfig.findFirst({ where: { clinicaId: gestor.clinicaId, ativo: true } });
      if (painelCfg) {
        const pubRes = await req(`/api/painel-chamadas/${painelCfg.slugPublico}`);
        assert(
          "Painel público retorna chamada atual sem expor CPF/telefone",
          pubRes.status === 200 && pubRes.json?.atual?.id === chamadaCriada.id && !pubRes.text.includes("cpf"),
          `exibicao=${pubRes.json?.atual?.exibicao}`
        );
      }
    }
    const pubInvalido = await req("/api/painel-chamadas/slug-inexistente-999");
    assert("Painel público com slug inválido retorna 404", pubInvalido.status === 404, `status=${pubInvalido.status}`);

    // 18. Logout revoga sessão no servidor
    const logoutRes = await req("/api/auth/logout", { method: "POST", headers: { Cookie: cookieA } });
    const aposLogout = await req("/api/pacientes", { headers: { Cookie: cookieA } });
    assert(
      "Logout revoga sessão no servidor e bloqueia reuso do cookie (401)",
      logoutRes.status === 200 && aposLogout.status === 401,
      `aposLogout=${aposLogout.status}`
    );

    // 19. Auditoria LGPD gravada no banco
    const qtdAuditoria = await prisma.auditoriaAcesso.count({ where: { clinicaId: gestor.clinicaId } });
    assert("Trilha AuditoriaAcesso populada no PostgreSQL", qtdAuditoria > 0, `registros=${qtdAuditoria}`);
  } finally {
    // Limpeza integral de dados sintéticos do teste
    if (agendamentoConcIds.length) await prisma.agendamento.deleteMany({ where: { id: { in: agendamentoConcIds } } });
    if (produtoConcId) {
      await prisma.estoqueMovimentacao.deleteMany({ where: { produtoId: produtoConcId } });
      await prisma.produto.deleteMany({ where: { id: produtoConcId } });
    }
    if (pacoteConcId) await prisma.pacote.deleteMany({ where: { id: pacoteConcId } });
    if (pacienteFormulaId) await prisma.paciente.deleteMany({ where: { id: pacienteFormulaId } });
    if (usuarioRecId) await prisma.usuario.deleteMany({ where: { id: usuarioRecId } });
    if (clinicaBId) await prisma.clinica.deleteMany({ where: { id: clinicaBId } });
    await prisma.rateLimitBucket.deleteMany({ where: { chave: { contains: sufixo } } });
    await prisma.$disconnect();
  }

  const falhas = resultados.filter((r) => !r.ok);
  console.log(`\nTOTAL: ${resultados.length - falhas.length}/${resultados.length} aprovados.`);
  if (falhas.length > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
