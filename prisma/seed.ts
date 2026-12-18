import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const prisma = new PrismaClient();

function identificacaoParcial(nome: string): string {
  const p = nome.trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1][0].toUpperCase()}.` : p[0];
}

async function main() {
  const emailGestora = "renata@clinica.com.br";
  const senhaHash = await bcrypt.hash("123456", 10);

  let clinica = await prisma.clinica.findFirst({
    where: { usuarios: { some: { email: emailGestora } } },
  });

  if (!clinica) {
    clinica = await prisma.clinica.create({
      data: {
        nome: "Clínica Movimento & Saúde",
        cnpj: "12.345.678/0001-90",
        telefone: "(83) 3221-4400",
        email: "contato@movimentoesaude.com.br",
        especialidadePrincipal: "Fisioterapia",
        especialidadesAtivas: ["Fisioterapia", "Psicologia", "Nutrição"],
        horarioAbertura: "07:00",
        horarioFechamento: "19:00",
        configuracoes: { metaOcupacaoPercentual: 80, duracaoPadraoMinutos: 60 },
        nexofiscConectado: false,
      },
    });
  }

  // Unidades e Salas
  let unidadeCentro = await prisma.unidade.findFirst({
    where: { clinicaId: clinica.id, nome: "Unidade Centro" },
  });
  if (!unidadeCentro) {
    unidadeCentro = await prisma.unidade.create({
      data: {
        clinicaId: clinica.id,
        nome: "Unidade Centro",
        endereco: "Av. Epitácio Pessoa, 1420 - Centro, João Pessoa - PB",
        telefone: "(83) 3221-4400",
      },
    });
  }

  let unidadeManaira = await prisma.unidade.findFirst({
    where: { clinicaId: clinica.id, nome: "Unidade Manaíra" },
  });
  if (!unidadeManaira) {
    unidadeManaira = await prisma.unidade.create({
      data: {
        clinicaId: clinica.id,
        nome: "Unidade Manaíra",
        endereco: "Av. Edson Ramalho, 840 - Manaíra, João Pessoa - PB",
        telefone: "(83) 3247-8810",
      },
    });
  }

  async function garantirSala(unidadeId: string, nome: string) {
    const s = await prisma.sala.findFirst({ where: { unidadeId, nome } });
    return s ?? prisma.sala.create({ data: { unidadeId, nome } });
  }

  const sala1 = await garantirSala(unidadeCentro.id, "Sala 1");
  const sala2 = await garantirSala(unidadeCentro.id, "Sala 2");
  const sala3 = await garantirSala(unidadeCentro.id, "Sala 3 · Psicologia");
  const ginasio = await garantirSala(unidadeCentro.id, "Ginásio");
  await garantirSala(unidadeManaira.id, "Consultório 01");

  // Profissionais
  const horariosPadrao = {
    manha: { seg: true, ter: true, qua: true, qui: true, sex: true, sab: true },
    tarde: { seg: true, ter: true, qua: true, qui: true, sex: true, sab: false },
  };

  async function garantirProf(nome: string, especialidade: string, registroConselho: string, comissaoPercentual: number) {
    const p = await prisma.profissional.findFirst({ where: { clinicaId: clinica!.id, nome } });
    return (
      p ??
      prisma.profissional.create({
        data: {
          clinicaId: clinica!.id,
          unidadeId: unidadeCentro!.id,
          nome,
          especialidade,
          registroConselho,
          comissaoPercentual,
          horariosJson: horariosPadrao,
        },
      })
    );
  }

  const ana = await garantirProf("Ana Martins", "Fisioterapia", "CREFITO-1 000000-F", 40);
  const carlos = await garantirProf("Carlos Ferreira", "Fisioterapia", "CREFITO-1 000111-F", 40);
  const juliana = await garantirProf("Juliana Costa", "Psicologia", "CRP-13 000222", 45);
  const camila = await garantirProf("Camila Azevedo", "Nutrição", "CRN-6 000333", 35);

  // Usuários de demonstração (todos os 4 papéis RBAC, senha: 123456)
  async function garantirUsuario(
    email: string,
    nome: string,
    papel: "GESTOR" | "PROFISSIONAL" | "RECEPCAO" | "FINANCEIRO",
    profissionalId: string | null = null
  ) {
    const u = await prisma.usuario.findUnique({ where: { email } });
    return (
      u ??
      prisma.usuario.create({
        data: {
          clinicaId: clinica!.id,
          unidadePadraoId: unidadeCentro!.id,
          profissionalId,
          nome,
          email,
          senhaHash,
          papel,
        },
      })
    );
  }

  const gestora = await garantirUsuario(emailGestora, "Renata Souza", "GESTOR");
  await garantirUsuario("ana@clinica.com.br", "Ana Martins", "PROFISSIONAL", ana.id);
  await garantirUsuario("recepcao@clinica.com.br", "Patrícia Lima", "RECEPCAO");
  await garantirUsuario("financeiro@clinica.com.br", "Rodrigo Alves", "FINANCEIRO");

  // Serviços
  const servicosBase = [
    { nome: "Fisioterapia ortopédica", especialidade: "Fisioterapia", duracaoMinutos: 60, valorCentavos: 18000, tipo: "SESSAO_AVULSA" as const },
    { nome: "Reabilitação de joelho", especialidade: "Fisioterapia", duracaoMinutos: 60, valorCentavos: 19000, tipo: "SESSAO_AVULSA" as const },
    { nome: "RPG", especialidade: "Fisioterapia", duracaoMinutos: 50, valorCentavos: 18000, tipo: "SESSAO_AVULSA" as const },
    { nome: "Pilates clínico", especialidade: "Fisioterapia", duracaoMinutos: 50, valorCentavos: 15000, tipo: "SESSAO_AVULSA" as const },
    { nome: "Psicoterapia individual", especialidade: "Psicologia", duracaoMinutos: 50, valorCentavos: 18000, tipo: "SESSAO_AVULSA" as const },
    { nome: "Avaliação nutricional", especialidade: "Nutrição", duracaoMinutos: 60, valorCentavos: 22000, tipo: "AVALIACAO" as const },
  ];
  for (const s of servicosBase) {
    const ex = await prisma.tratamentoServico.findFirst({ where: { clinicaId: clinica.id, nome: s.nome } });
    if (!ex) await prisma.tratamentoServico.create({ data: { clinicaId: clinica.id, ...s } });
  }

  // 15 Pacientes fictícios (espelhando o protótipo NexoClínica)
  const pacientesBase = [
    { nome: "Maria Oliveira", cpf: "526.018.159-36", telefone: "(83) 99876-1201", tratamentoResumo: "Fisioterapia ortopédica", situacao: "EM_TRATAMENTO" as const, profId: ana.id },
    { nome: "João Pereira", cpf: "083.016.613-35", telefone: "(83) 98845-3302", tratamentoResumo: "Reabilitação de joelho", situacao: "EM_TRATAMENTO" as const, profId: carlos.id },
    { nome: "Beatriz Santos", cpf: "186.091.390-64", telefone: "(83) 99102-7788", tratamentoResumo: "RPG", situacao: "EM_TRATAMENTO" as const, profId: carlos.id },
    { nome: "Rafael Lima", cpf: "996.030.824-60", telefone: "(83) 98710-6634", tratamentoResumo: "Pilates clínico", situacao: "EM_TRATAMENTO" as const, profId: ana.id },
    { nome: "Helena Duarte", cpf: "937.865.797-71", telefone: "(83) 99777-1029", tratamentoResumo: "Psicoterapia", situacao: "EM_TRATAMENTO" as const, profId: juliana.id },
    { nome: "Camila Rocha", cpf: "628.194.821-42", telefone: "(83) 99654-0091", tratamentoResumo: "Pilates clínico", situacao: "ATIVO" as const, profId: ana.id },
    { nome: "Pedro Almeida", cpf: "993.518.190-49", telefone: "(83) 98123-4455", tratamentoResumo: "Fisioterapia ortopédica", situacao: "ATIVO" as const, profId: ana.id },
    { nome: "Eduardo Nunes", cpf: "543.231.948-27", telefone: "(83) 98444-9012", tratamentoResumo: "Fisioterapia neurológica", situacao: "EM_TRATAMENTO" as const, profId: ana.id },
    { nome: "Larissa Gomes", cpf: "757.491.186-36", telefone: "(83) 99211-5566", tratamentoResumo: "Fisioterapia respiratória", situacao: "EM_TRATAMENTO" as const, profId: carlos.id },
    { nome: "Fernanda Ribeiro", cpf: "252.760.189-17", telefone: "(83) 98600-7123", tratamentoResumo: "Psicoterapia", situacao: "ATIVO" as const, profId: juliana.id },
    { nome: "Gustavo Moreira", cpf: "555.979.711-45", telefone: "(83) 99345-8870", tratamentoResumo: "Reabilitação pós-cirúrgica", situacao: "EM_TRATAMENTO" as const, profId: carlos.id },
    { nome: "Thiago Barros", cpf: "471.049.746-31", telefone: "(83) 98290-3341", tratamentoResumo: "Fisioterapia ortopédica", situacao: "ATIVO" as const, profId: ana.id },
    { nome: "Sofia Mendes", cpf: "507.529.170-10", telefone: "(83) 99050-6612", tratamentoResumo: "Psicoterapia", situacao: "ATIVO" as const, profId: juliana.id },
    { nome: "Lucas Teixeira", cpf: "342.366.712-85", telefone: "(83) 98777-2290", tratamentoResumo: "Fisioterapia ortopédica", situacao: "ALTA" as const, profId: carlos.id },
    { nome: "Ana Paula Freitas", cpf: "768.426.846-80", telefone: "(83) 99888-0045", tratamentoResumo: "Acompanhamento nutricional", situacao: "INATIVO" as const, profId: camila.id },
  ];

  const mapaPacientes = new Map<string, { id: string; nome: string }>();
  for (const p of pacientesBase) {
    let row = await prisma.paciente.findFirst({ where: { clinicaId: clinica.id, nome: p.nome } });
    if (!row) {
      row = await prisma.paciente.create({
        data: {
          clinicaId: clinica.id,
          unidadeId: unidadeCentro.id,
          profissionalPrincipalId: p.profId,
          nome: p.nome,
          cpf: p.cpf,
          telefone: p.telefone,
          tratamentoResumo: p.tratamentoResumo,
          situacao: p.situacao,
        },
      });
    }
    mapaPacientes.set(p.nome, { id: row.id, nome: row.nome });
  }

  // Pacotes adicionais (total 7 pacotes ricos)
  const pacotesExistentes = await prisma.pacote.count({ where: { clinicaId: clinica.id } });
  if (pacotesExistentes < 5) {
    const pacotesExtras = [
      { pac: "Eduardo Nunes", prof: ana.id, trat: "Fisioterapia neurológica", cont: 20, real: 11, val: 340000, pt: 4, pp: 2, validade: "2027-03-31" },
      { pac: "Gustavo Moreira", prof: carlos.id, trat: "Reabilitação pós-cirúrgica", cont: 20, real: 9, val: 380000, pt: 5, pp: 3, validade: "2027-04-10" },
      { pac: "Beatriz Santos", prof: carlos.id, trat: "RPG", cont: 12, real: 5, val: 216000, pt: 3, pp: 1, validade: "2027-02-28" },
      { pac: "João Pereira", prof: carlos.id, trat: "Reabilitação de joelho", cont: 10, real: 6, val: 190000, pt: 2, pp: 2, validade: "2027-02-15" },
      { pac: "Rafael Lima", prof: ana.id, trat: "Pilates clínico", cont: 10, real: 8, val: 150000, pt: 1, pp: 1, validade: "2027-01-20" },
      { pac: "Larissa Gomes", prof: carlos.id, trat: "Fisioterapia respiratória", cont: 10, real: 7, val: 170000, pt: 2, pp: 2, validade: "2027-02-05" },
    ];
    for (const pk of pacotesExtras) {
      const paciente = mapaPacientes.get(pk.pac);
      if (!paciente) continue;
      const jaTem = await prisma.pacote.findFirst({
        where: { clinicaId: clinica.id, pacienteId: paciente.id, tratamentoNome: pk.trat },
      });
      if (!jaTem) {
        await prisma.pacote.create({
          data: {
            clinicaId: clinica.id,
            unidadeId: unidadeCentro.id,
            pacienteId: paciente.id,
            profissionalId: pk.prof,
            tratamentoNome: pk.trat,
            sessoesContratadas: pk.cont,
            sessoesRealizadas: pk.real,
            validade: new Date(pk.validade),
            valorTotalCentavos: pk.val,
            parcelasTotal: pk.pt,
            parcelasPagas: pk.pp,
            status: "ATIVO",
          },
        });
      }
    }
  }

  // Agendamentos de hoje e da semana (para Agenda, Atendimentos e Painel de Chamadas)
  const hoje = new Date();
  const horario = (diasDelta: number, h: number, m = 0) => {
    const d = new Date(hoje);
    d.setDate(d.getDate() + diasDelta);
    d.setHours(h, m, 0, 0);
    return d;
  };

  async function garantirAgendamento(
    pacNome: string,
    profId: string,
    salaId: string,
    servicoNome: string,
    inicio: Date,
    status: "AGENDADO" | "CONFIRMADO" | "EM_ATENDIMENTO" | "CONCLUIDO" | "FALTA" | "CANCELADO"
  ) {
    const pac = mapaPacientes.get(pacNome)!;
    const ex = await prisma.agendamento.findFirst({
      where: { clinicaId: clinica!.id, pacienteId: pac.id, servicoNome, dataHoraInicio: inicio },
    });
    if (ex) return ex;
    const fim = new Date(inicio.getTime() + 60 * 60_000);
    return prisma.agendamento.create({
      data: {
        clinicaId: clinica!.id,
        unidadeId: unidadeCentro!.id,
        salaId,
        pacienteId: pac.id,
        profissionalId: profId,
        servicoNome,
        dataHoraInicio: inicio,
        dataHoraFim: fim,
        status,
        checkInEm: status === "EM_ATENDIMENTO" || status === "CONCLUIDO" ? inicio : null,
        concluidoEm: status === "CONCLUIDO" ? fim : null,
      },
    });
  }

  const agCamila = await garantirAgendamento("Camila Rocha", carlos.id, sala2.id, "RPG", horario(0, 8, 0), "CONCLUIDO");
  const agEduardo = await garantirAgendamento("Eduardo Nunes", ana.id, sala1.id, "Fisioterapia neurológica", horario(0, 8, 0), "CONCLUIDO");
  const agPedro = await garantirAgendamento("Pedro Almeida", ana.id, sala1.id, "Fisioterapia ortopédica", horario(0, 9, 0), "FALTA");
  const agLarissa = await garantirAgendamento("Larissa Gomes", carlos.id, sala2.id, "Fisioterapia respiratória", horario(0, 9, 0), "CONFIRMADO");
  const agFernanda = await garantirAgendamento("Fernanda Ribeiro", juliana.id, sala3.id, "Psicoterapia", horario(0, 9, 30), "CONFIRMADO");
  const agGustavo = await garantirAgendamento("Gustavo Moreira", carlos.id, ginasio.id, "Reabilitação pós-cirúrgica", horario(0, 10, 0), "EM_ATENDIMENTO");
  const agThiago = await garantirAgendamento("Thiago Barros", ana.id, sala1.id, "Fisioterapia ortopédica", horario(0, 16, 0), "CONFIRMADO");
  const agSofia = await garantirAgendamento("Sofia Mendes", juliana.id, sala3.id, "Psicoterapia", horario(0, 17, 0), "AGENDADO");
  await garantirAgendamento("Maria Oliveira", ana.id, sala1.id, "Fisioterapia ortopédica", horario(1, 8, 0), "CONFIRMADO");
  await garantirAgendamento("Gustavo Moreira", carlos.id, ginasio.id, "Reabilitação pós-cirúrgica", horario(1, 9, 0), "AGENDADO");
  await garantirAgendamento("Beatriz Santos", carlos.id, sala2.id, "RPG", horario(2, 10, 0), "AGENDADO");

  // Massa rica e diversificada de Prontuários (idempotente por paciente + título)
  const prontuariosDemo: {
    pac: string;
    prof: string;
    especialidade: string;
    tipo: "AVALIACAO_INICIAL" | "EVOLUCAO" | "PROCEDIMENTO" | "DOCUMENTO" | "ALTA";
    titulo: string;
    diasAtras: number;
    dadosClinicos: Record<string, unknown>;
  }[] = [
    // === Maria Oliveira (todas as 5 abas preenchidas para demonstração completa) ===
    {
      pac: "Maria Oliveira",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "EVOLUCAO",
      titulo: "Sessão 8 · Cinesioterapia e ganho de amplitude",
      diasAtras: 5,
      dadosClinicos: {
        evolucaoTexto:
          "Paciente refere redução da dor ao subir escadas. Realizado fortalecimento de quadríceps com faixa elástica média, mobilização patelar e treino de propriocepção em disco instável.",
        dorEscala: "4",
        avaliacaoFuncional: [
          { medida: "Flexão ativa de joelho", inicial: "95°", atual: "122°", meta: "130°" },
          { medida: "Força quadríceps (MRC)", inicial: "3+/5", atual: "4+/5", meta: "5/5" },
          { medida: "Escala EVA (dor)", inicial: "7/10", atual: "4/10", meta: "0–1/10" },
        ],
      },
    },
    {
      pac: "Maria Oliveira",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "EVOLUCAO",
      titulo: "Sessão 10 · Treino funcional de marcha e degrau",
      diasAtras: 2,
      dadosClinicos: {
        evolucaoTexto:
          "Excelente tolerância à carga em cadeia cinética fechada (mini-agachamento 45° e step-down controlado). Sem derrame articular após sessão.",
        dorEscala: "2",
      },
    },
    {
      pac: "Maria Oliveira",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "PROCEDIMENTO",
      titulo: "Liberação miofascial + Eletroterapia TENS e Ultrassom",
      diasAtras: 4,
      dadosClinicos: {
        queixaPrincipal: "Tensão residual em trato iliotibial e panturrilha direita.",
        evolucaoTexto:
          "Aplicado ultrassom terapêutico contínuo 1 MHz (0,8 W/cm², 6 min) em região peripatelar + liberação miofascial manual de reto femoral e bandagem funcional Kinesio para estabilidade patelar.",
        dorEscala: "3",
      },
    },
    {
      pac: "Maria Oliveira",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "DOCUMENTO",
      titulo: "Relatório fisioterapêutico evolutivo para ortopedista",
      diasAtras: 3,
      dadosClinicos: {
        historicoClinico:
          "Paciente em acompanhamento há 5 semanas por condromalácia patelar grau II, com adesão integral ao protocolo de 10 sessões.",
        evolucaoTexto:
          "Relatório emitido para retorno médico ortopédico destacando ganho de 27° em flexão ativa, redução da dor de 7 para 2 na escala EVA e liberação progressiva para caminhadas leves.",
      },
    },
    {
      pac: "Maria Oliveira",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "ALTA",
      titulo: "Plano de transição para manutenção em Pilates Clínico",
      diasAtras: 1,
      dadosClinicos: {
        evolucaoTexto:
          "Objetivos funcionais da fase reabilitativa atingidos. Orientada cartilha domiciliar de alongamentos e fortalecimento de glúteo médio 3x/semana, com transição recomendada para Pilates Clínico.",
        dorEscala: "1",
      },
    },

    // === João Pereira (Reabilitação de joelho esportiva) ===
    {
      pac: "João Pereira",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação inicial · Reabilitação de joelho",
      diasAtras: 14,
      dadosClinicos: {
        queixaPrincipal: "Instabilidade leve em joelho esquerdo pós-lesão esportiva em futebol amador.",
        historicoClinico: "Entorse em valgo há 3 semanas, ressonância sem ruptura total ligamentar, edema leve em regressão.",
        evolucaoTexto: "Iniciado protocolo de controle motor, ativação de vasto medial oblíquo e estabilidade articular.",
        dorEscala: "5",
        avaliacaoFuncional: [
          { medida: "Perimetria suprapatelar", inicial: "+2,0 cm", atual: "+1,5 cm", meta: "Simétrica" },
          { medida: "Apoio unipodal (tempo)", inicial: "12 s", atual: "18 s", meta: "45 s" },
        ],
      },
    },
    {
      pac: "João Pereira",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "EVOLUCAO",
      titulo: "Sessão 6 · Pliometria leve e estabilidade unipodal",
      diasAtras: 3,
      dadosClinicos: {
        evolucaoTexto:
          "Executou saltos bilaterais de baixo impacto e deslocamento lateral sem falseio ou dor. Sem edema pós-treino.",
        dorEscala: "1",
      },
    },
    {
      pac: "João Pereira",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "PROCEDIMENTO",
      titulo: "Crioterapia + Bandagem funcional estabilizadora",
      diasAtras: 6,
      dadosClinicos: {
        evolucaoTexto:
          "Aplicada crioterapia por 15 minutos após treino de carga + bandagem elástica de suporte medial para atividades diárias.",
        dorEscala: "2",
      },
    },

    // === Gustavo Moreira (Pós-cirúrgico LCA) ===
    {
      pac: "Gustavo Moreira",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação pós-operatória · Reconstrução de LCA (4ª semana)",
      diasAtras: 20,
      dadosClinicos: {
        queixaPrincipal: "Limitação de flexão e receio ao descarregar peso total no membro operado.",
        historicoClinico: "Reconstrução artroscópica de LCA com enxerto de flexores há 28 dias. Cicatriz limpa, sem sinais flogísticos.",
        evolucaoTexto: "Foco imediato em extensão completa (0°), mobilização patelar e ativação isométrica de quadríceps.",
        dorEscala: "6",
        avaliacaoFuncional: [
          { medida: "Extensão de joelho", inicial: "-8°", atual: "0°", meta: "0°" },
          { medida: "Flexão ativa", inicial: "75°", atual: "110°", meta: "135°" },
          { medida: "Marcha sem muletas", inicial: "Dependente", atual: "Independente", meta: "Padrão normal" },
        ],
      },
    },
    {
      pac: "Gustavo Moreira",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "EVOLUCAO",
      titulo: "Sessão 9 · Bicicleta ergométrica e fortalecimento concêntrico",
      diasAtras: 2,
      dadosClinicos: {
        evolucaoTexto:
          "Realizou 15 minutos em bicicleta ergométrica com carga leve, leg press 0–60° e ponte bilateral. Marcha simétrica sem claudicação.",
        dorEscala: "2",
      },
    },
    {
      pac: "Gustavo Moreira",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "DOCUMENTO",
      titulo: "Laudo de evolução pós-cirúrgica · 8 semanas",
      diasAtras: 1,
      dadosClinicos: {
        evolucaoTexto:
          "Documento encaminhado ao cirurgião atestando extensão plena, flexão de 110°, boa cicatrização e progressão segura para fase de fortalecimento intermediário.",
      },
    },

    // === Eduardo Nunes (Fisioterapia neurológica) ===
    {
      pac: "Eduardo Nunes",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação neurofuncional · Reabilitação pós-AVC isquêmico",
      diasAtras: 25,
      dadosClinicos: {
        queixaPrincipal: "Hemiparesia leve à direita e insegurança para caminhar em pisos irregulares.",
        historicoClinico: "AVC isquêmico há 4 meses, clinicamente estável, em uso regular de medicação prescrita pelo neurologista.",
        evolucaoTexto: "Definido programa de treino de marcha em barras paralelas, transferência de peso e coordenação fina de membro superior.",
        dorEscala: "2",
        avaliacaoFuncional: [
          { medida: "Escala de Equilíbrio de Berg", inicial: "34/56", atual: "44/56", meta: ">= 50/56" },
          { medida: "Teste Timed Up and Go (TUG)", inicial: "21 s", atual: "14 s", meta: "< 12 s" },
        ],
      },
    },
    {
      pac: "Eduardo Nunes",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "EVOLUCAO",
      titulo: "Sessão 11 · Treino de marcha com obstáculos e dupla tarefa",
      diasAtras: 1,
      dadosClinicos: {
        evolucaoTexto:
          "Melhora expressiva na cadência da marcha e no controle de tornozelo direito. Conseguiu transpor 6 cones baixos sem apoio manual.",
        dorEscala: "1",
      },
    },

    // === Beatriz Santos (RPG / Coluna) ===
    {
      pac: "Beatriz Santos",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação postural global · Cervicalgia e escoliose leve",
      diasAtras: 15,
      dadosClinicos: {
        queixaPrincipal: "Dor cervical e cansaço escapular no fim do expediente em computador.",
        historicoClinico: "Jornada de 8h/dia em estação de trabalho, sem cirurgias prévias. Anteriorização de cabeça e retração de cadeia posterior.",
        evolucaoTexto: "Iniciadas posturas de RPG em decúbito dorsal (rã no chão) com ênfase em respiração diafragmática e decoaptação cervical.",
        dorEscala: "6",
      },
    },
    {
      pac: "Beatriz Santos",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "PROCEDIMENTO",
      titulo: "Dry Needling em trapézio superior + Ventosaterapia",
      diasAtras: 4,
      dadosClinicos: {
        queixaPrincipal: "Pontos-gatilho miofasciais ativos em trapézio superior bilateral.",
        evolucaoTexto:
          "Executado agulhamento a seco em 2 pontos-gatilho com resposta de contração local positiva, seguido de alongamento passivo suave e orientação ergonômica.",
        dorEscala: "3",
      },
    },

    // === Larissa Gomes (Fisioterapia respiratória) ===
    {
      pac: "Larissa Gomes",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação respiratória · Expansibilidade e tolerância ao esforço",
      diasAtras: 12,
      dadosClinicos: {
        queixaPrincipal: "Dispneia leve aos médios esforços pós-infecção respiratória.",
        historicoClinico: "Ausculta pulmonar com murmúrio vesicular presente e discretos roncos em bases. SpO2 basal em ar ambiente: 97%.",
        evolucaoTexto: "Prescritos exercícios de reexpansão pulmonar, inspirômetro de incentivo e treino aeróbico monitorado.",
        dorEscala: "0",
        avaliacaoFuncional: [
          { medida: "SpO2 em repouso", inicial: "96%", atual: "98%", meta: ">= 97%" },
          { medida: "Caminhada de 6 minutos", inicial: "380 m", atual: "465 m", meta: "500 m" },
        ],
      },
    },
    {
      pac: "Larissa Gomes",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "EVOLUCAO",
      titulo: "Sessão 7 · Treino muscular inspiratório e ausculta limpa",
      diasAtras: 2,
      dadosClinicos: {
        evolucaoTexto:
          "Ausculta pulmonar limpa bilateralmente, sem ruídos adventícios. Boa progressão de carga no treino inspiratório sem dessaturação.",
        dorEscala: "0",
      },
    },

    // === Rafael Lima (Pilates Clínico / Lombalgia) ===
    {
      pac: "Rafael Lima",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação funcional · Lombalgia mecânica e Pilates Clínico",
      diasAtras: 18,
      dadosClinicos: {
        queixaPrincipal: "Dor lombar baixa ao permanecer sentado por mais de 40 minutos.",
        historicoClinico: "Protusão discal L4-L5 sem déficit neurológico. Encurtamento importante de isquiotibiais e baixa resistência de core.",
        evolucaoTexto: "Estabilização segmentar lombo-pélvica em Reformer e Cadillac, controle respiratório e mobilidade torácica.",
        dorEscala: "5",
      },
    },
    {
      pac: "Rafael Lima",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "ALTA",
      titulo: "Alta terapêutica · Remissão completa da lombalgia",
      diasAtras: 1,
      dadosClinicos: {
        evolucaoTexto:
          "Paciente completou ciclo de 10 sessões sem dor há 3 semanas, com ganho expressivo de estabilidade do core e autonomia para prática esportiva regular.",
        dorEscala: "0",
      },
    },

    // === Helena Duarte e Fernanda Ribeiro (Psicologia / Psicoterapia) ===
    {
      pac: "Helena Duarte",
      prof: juliana.id,
      especialidade: "Psicologia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Entrevista inicial · Acolhimento e mapeamento de ansiedade",
      diasAtras: 16,
      dadosClinicos: {
        queixaPrincipal: "Sobrecarga emocional no trabalho, insônia inicial e preocupação excessiva.",
        historicoClinico: "Sem acompanhamento psicológico prévio. Boa rede de apoio familiar e motivação elevada para psicoterapia.",
        evolucaoTexto: "Estabelecido contrato terapêutico semanal com abordagem cognitivo-comportamental e diário de pensamentos.",
      },
    },
    {
      pac: "Helena Duarte",
      prof: juliana.id,
      especialidade: "Psicologia",
      tipo: "EVOLUCAO",
      titulo: "Sessão terapêutica · Manejo de ansiedade e higiene do sono",
      diasAtras: 3,
      dadosClinicos: {
        evolucaoTexto:
          "Boa evolução nas estratégias de regulação emocional, respiração diafragmática e rotina de higiene do sono. Relata melhora no descanso noturno.",
      },
    },
    {
      pac: "Fernanda Ribeiro",
      prof: juliana.id,
      especialidade: "Psicologia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação psicológica · Estresse ocupacional e limites",
      diasAtras: 10,
      dadosClinicos: {
        queixaPrincipal: "Esgotamento mental e dificuldade de estabelecer limites profissionais.",
        evolucaoTexto: "Definidas metas terapêuticas de assertividade, reorganização de rotina e prevenção de burnout.",
      },
    },
    {
      pac: "Fernanda Ribeiro",
      prof: juliana.id,
      especialidade: "Psicologia",
      tipo: "DOCUMENTO",
      titulo: "Declaração de comparecimento em atendimento psicológico",
      diasAtras: 2,
      dadosClinicos: {
        evolucaoTexto:
          "Emitida declaração de comparecimento referente à sessão realizada na Unidade Centro, conforme solicitação da paciente.",
      },
    },

    // === Camila Rocha (RPG + Alta) ===
    {
      pac: "Camila Rocha",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação postural · Escoliose toracolombar leve",
      diasAtras: 22,
      dadosClinicos: {
        queixaPrincipal: "Desconforto dorsal e assimetria de ombros percebida em atividades diárias.",
        evolucaoTexto: "Iniciadas posturas globais de RPG com foco em cadeia inspiratória e alinhamento escapular.",
        dorEscala: "4",
      },
    },
    {
      pac: "Camila Rocha",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "ALTA",
      titulo: "Alta terapêutica · Conclusão do protocolo postural (RPG)",
      diasAtras: 0,
      dadosClinicos: {
        evolucaoTexto:
          "Alinhamento escapular e simetria de ombros satisfatórios. Paciente assintomática, orientada quanto à ergonomia e pausas ativas.",
        dorEscala: "0",
      },
    },

    // === Demais pacientes demo (garantindo 100% dos pacientes com prontuários preenchidos) ===
    {
      pac: "Pedro Almeida",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação ortopédica · Tendinopatia de ombro direito",
      diasAtras: 14,
      dadosClinicos: {
        queixaPrincipal: "Dor em ombro direito ao elevar o braço acima de 90° e ao dormir de lado.",
        historicoClinico: "Praticante de musculação, sem luxação prévia. Teste de Neer e Hawkins positivos.",
        evolucaoTexto: "Protocolo inicial de analgesia, mobilização escapulotorácica e fortalecimento isométrico de manguito rotador.",
        dorEscala: "6",
        avaliacaoFuncional: [
          { medida: "Abdução ativa de ombro", inicial: "95°", atual: "140°", meta: "175°" },
          { medida: "Escala EVA (dor)", inicial: "6/10", atual: "3/10", meta: "0–1/10" },
        ],
      },
    },
    {
      pac: "Pedro Almeida",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "EVOLUCAO",
      titulo: "Sessão 5 · Fortalecimento excêntrico de manguito rotador",
      diasAtras: 3,
      dadosClinicos: {
        evolucaoTexto: "Boa progressão com faixa elástica leve/média em rotação externa e controle escapular sem compensações.",
        dorEscala: "3",
      },
    },
    {
      pac: "Thiago Barros",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação ortopédica · Entorse de tornozelo esquerdo",
      diasAtras: 9,
      dadosClinicos: {
        queixaPrincipal: "Dor lateral em tornozelo esquerdo e edema residual após entorse em inversão.",
        evolucaoTexto: "Iniciada mobilização articular de talocrural, drenagem manual e treino proprioceptivo progressivo.",
        dorEscala: "5",
      },
    },
    {
      pac: "Thiago Barros",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "PROCEDIMENTO",
      titulo: "Laserterapia + Bandagem funcional de tornozelo",
      diasAtras: 2,
      dadosClinicos: {
        evolucaoTexto: "Aplicação de laser de baixa potência em ligamento talofibular anterior e bandagem funcional para marcha segura.",
        dorEscala: "2",
      },
    },
    {
      pac: "Sofia Mendes",
      prof: juliana.id,
      especialidade: "Psicologia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Entrevista inicial · Acompanhamento psicoterapêutico",
      diasAtras: 8,
      dadosClinicos: {
        queixaPrincipal: "Dificuldade de concentração e ansiedade em período de transição acadêmica.",
        evolucaoTexto: "Definidos objetivos de organização emocional, técnicas de aterramento e rotina semanal.",
      },
    },
    {
      pac: "Sofia Mendes",
      prof: juliana.id,
      especialidade: "Psicologia",
      tipo: "EVOLUCAO",
      titulo: "Sessão 2 · Estratégias de foco e manejo de estresse",
      diasAtras: 1,
      dadosClinicos: {
        evolucaoTexto: "Paciente relatou boa resposta às técnicas de respiração e redução dos episódios de ansiedade vespertina.",
      },
    },
    {
      pac: "Ana Paula Freitas",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação inicial · Fisioterapia ortopédica (Cervical e Ombro)",
      diasAtras: 11,
      dadosClinicos: {
        queixaPrincipal: "Cervicalgia irradiada para região escapular direita com limitação de rotação.",
        historicoClinico: "Dor progressiva há 2 meses associada à postura prolongada em escritório. Sem déficit sensitivo.",
        evolucaoTexto: "Iniciado protocolo com terapia manual cervical, liberação suboccipital e fortalecimento de estabilizadores escapulares.",
        dorEscala: "6",
        avaliacaoFuncional: [
          { medida: "Rotação cervical direita", inicial: "45°", atual: "70°", meta: "80°" },
          { medida: "Escala EVA (dor)", inicial: "6/10", atual: "2/10", meta: "0–1/10" },
        ],
      },
    },
    {
      pac: "Ana Paula Freitas",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "EVOLUCAO",
      titulo: "Sessão 4 · Mobilização neural e fortalecimento escapular",
      diasAtras: 2,
      dadosClinicos: {
        evolucaoTexto: "Redução importante da tensão em trapézio superior e ganho de 25° na rotação cervical sem dor irradiada.",
        dorEscala: "2",
      },
    },
    {
      pac: "Ana Paula Freitas",
      prof: ana.id,
      especialidade: "Fisioterapia",
      tipo: "PROCEDIMENTO",
      titulo: "Terapia manual cervical + Liberação miofascial escapular",
      diasAtras: 5,
      dadosClinicos: {
        evolucaoTexto: "Realizada tração cervical manual suave, liberação de elevador da escápula e orientação ergonômica de estação de trabalho.",
        dorEscala: "3",
      },
    },
    {
      pac: "Lucas Teixeira",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação inicial · Reabilitação de lombalgia esportiva",
      diasAtras: 7,
      dadosClinicos: {
        queixaPrincipal: "Dor lombar baixa após treino de corrida de rua (10 km).",
        historicoClinico: "Sem hérnia discal ou irradiação ciática. Encurtamento de flexores de quadril e fraqueza de glúteo médio.",
        evolucaoTexto: "Estabilização lombar, mobilidade de quadril e reeducação biomecânica da corrida.",
        dorEscala: "5",
      },
    },
    {
      pac: "Lucas Teixeira",
      prof: carlos.id,
      especialidade: "Fisioterapia",
      tipo: "EVOLUCAO",
      titulo: "Sessão 3 · Fortalecimento de core e glúteo médio",
      diasAtras: 1,
      dadosClinicos: {
        evolucaoTexto: "Executou prancha lateral, ponte unilateral e mobilidade toracolombar sem dor. Liberado para trote leve de 20 min.",
        dorEscala: "1",
      },
    },
  ];

  for (const pr of prontuariosDemo) {
    const pac = mapaPacientes.get(pr.pac);
    if (!pac) continue;
    const jaExiste = await prisma.prontuarioRegistro.findFirst({
      where: { clinicaId: clinica.id, pacienteId: pac.id, titulo: pr.titulo },
      select: { id: true },
    });
    if (!jaExiste) {
      const dataReg = horario(-pr.diasAtras, 10, 30);
      await prisma.prontuarioRegistro.create({
        data: {
          clinicaId: clinica.id,
          unidadeId: unidadeCentro.id,
          pacienteId: pac.id,
          profissionalId: pr.prof,
          especialidade: pr.especialidade,
          tipo: pr.tipo,
          titulo: pr.titulo,
          dadosClinicos: pr.dadosClinicos as object,
          assinadoEm: dataReg,
          criadoEm: dataReg,
        },
      });
    }
  }

  // Financeiro (10+ lançamentos com receitas, a receber, vencidos e despesas)
  const finCount = await prisma.lancamentoFinanceiro.count({ where: { clinicaId: clinica.id } });
  if (finCount < 8) {
    const helena = mapaPacientes.get("Helena Duarte")!;
    const beatriz = mapaPacientes.get("Beatriz Santos")!;
    const eduardo = mapaPacientes.get("Eduardo Nunes")!;
    const pedro = mapaPacientes.get("Pedro Almeida")!;
    await prisma.lancamentoFinanceiro.createMany({
      data: [
        { clinicaId: clinica.id, unidadeId: unidadeCentro.id, pacienteId: helena.id, tipo: "RECEITA", categoria: "Sessões avulsas", descricao: "Psicoterapia avulsa · Helena Duarte", formaPagamento: "CARTAO_CREDITO", status: "RECEBIDO", valorCentavos: 18000, dataVencimento: horario(-1, 18), dataPagamento: horario(-1, 18) },
        { clinicaId: clinica.id, unidadeId: unidadeCentro.id, pacienteId: beatriz.id, tipo: "RECEITA", categoria: "Pacotes", descricao: "Pacote RPG 12 sessões · Beatriz Santos (2/3)", formaPagamento: "CARTAO_CREDITO", status: "A_RECEBER", valorCentavos: 72000, dataVencimento: horario(5, 10) },
        { clinicaId: clinica.id, unidadeId: unidadeCentro.id, pacienteId: eduardo.id, tipo: "RECEITA", categoria: "Pacotes", descricao: "Pacote neuro 20 sessões · Eduardo Nunes (3/4)", formaPagamento: "BOLETO", status: "VENCIDO", valorCentavos: 85000, dataVencimento: horario(-4, 10) },
        { clinicaId: clinica.id, unidadeId: unidadeCentro.id, pacienteId: pedro.id, tipo: "RECEITA", categoria: "Pacotes", descricao: "Pacote ortopedia 10 sessões · Pedro Almeida (2/3)", formaPagamento: "BOLETO", status: "VENCIDO", valorCentavos: 39000, dataVencimento: horario(-6, 10) },
        { clinicaId: clinica.id, unidadeId: unidadeCentro.id, tipo: "DESPESA", categoria: "Contas fixas", descricao: "Energia elétrica", formaPagamento: "DEBITO_AUTOMATICO", status: "PAGO", valorCentavos: 61240, dataVencimento: horario(-2, 10), dataPagamento: horario(-2, 10) },
        { clinicaId: clinica.id, unidadeId: unidadeCentro.id, tipo: "DESPESA", categoria: "Estoque", descricao: "Material de consumo (faixas e bolas)", formaPagamento: "PIX", status: "PAGO", valorCentavos: 48600, dataVencimento: horario(-5, 10), dataPagamento: horario(-5, 10) },
        { clinicaId: clinica.id, unidadeId: unidadeCentro.id, tipo: "DESPESA", categoria: "Pessoal", descricao: "Folha de pagamento · recepção", formaPagamento: "TRANSFERENCIA", status: "PAGO", valorCentavos: 320000, dataVencimento: horario(-10, 10), dataPagamento: horario(-10, 10) },
      ],
    });
  }

  // Produtos adicionais (total 7 produtos com 2 abaixo do mínimo)
  const produtosExtras = [
    { nome: "Faixa elástica forte", categoria: "Faixas e elásticos", estoqueAtual: 9, estoqueMinimo: 6, custoCentavos: 2400, precoVendaCentavos: 4990, usoInterno: false },
    { nome: "Bola terapêutica 65 cm", categoria: "Bolas e acessórios", estoqueAtual: 5, estoqueMinimo: 3, custoCentavos: 5800, precoVendaCentavos: 11990, usoInterno: false },
    { nome: "Creme de massagem 200 g", categoria: "Cosméticos terapêuticos", estoqueAtual: 2, estoqueMinimo: 5, custoCentavos: 1600, precoVendaCentavos: 3490, usoInterno: false },
    { nome: "Gel condutor 1 kg", categoria: "Uso interno", estoqueAtual: 3, estoqueMinimo: 2, custoCentavos: 1900, precoVendaCentavos: 0, usoInterno: true },
  ];
  for (const prod of produtosExtras) {
    const ex = await prisma.produto.findFirst({ where: { clinicaId: clinica.id, nome: prod.nome } });
    if (!ex) {
      await prisma.produto.create({ data: { clinicaId: clinica.id, unidadeId: unidadeCentro.id, ...prod } });
    }
  }

  // Documentos Fiscais adicionais
  const docsExtras = [
    { numero: "DEMO-0141", tipo: "NFSE" as const, tomador: "Helena Duarte", desc: "Psicoterapia · sessão avulsa", val: 18000, st: "PENDENTE" as const },
    { numero: "DEMO-0139", tipo: "NFSE" as const, tomador: "Eduardo Nunes", desc: "Fisioterapia neurológica · parcela 3/4", val: 85000, st: "AUTORIZADA" as const },
    { numero: "DEMO-0138", tipo: "NFCE" as const, tomador: "João Pereira", desc: "Venda de joelheira articulada", val: 12990, st: "AUTORIZADA" as const },
  ];
  for (const d of docsExtras) {
    const ex = await prisma.documentoFiscal.findFirst({ where: { clinicaId: clinica.id, numero: d.numero } });
    if (!ex) {
      await prisma.documentoFiscal.create({
        data: {
          clinicaId: clinica.id,
          unidadeId: unidadeCentro.id,
          pacienteId: mapaPacientes.get(d.tomador)?.id ?? null,
          tipo: d.tipo,
          ambiente: "HOMOLOGACAO",
          numero: d.numero,
          tomadorNome: d.tomador,
          descricaoServico: d.desc,
          valorCentavos: d.val,
          status: d.st,
          protocolo: d.st === "AUTORIZADA" ? `DEMO-PROT-${d.numero.slice(-4)}` : null,
          autorizadoEm: d.st === "AUTORIZADA" ? horario(-2, 14) : null,
        },
      });
    }
  }

  // Painéis de Chamadas (TV Recepção Centro + TV Manaíra)
  let painelCentro = await prisma.painelChamadaConfig.findFirst({
    where: { clinicaId: clinica.id, unidadeId: unidadeCentro.id },
  });
  if (!painelCentro) {
    painelCentro = await prisma.painelChamadaConfig.create({
      data: {
        clinicaId: clinica.id,
        unidadeId: unidadeCentro.id,
        nome: "TV Recepção · Unidade Centro",
        slugPublico: crypto.randomBytes(12).toString("hex"),
        modoIdentificacao: "PRIMEIRO_NOME_INICIAL",
        audioAtivo: true,
        volume: 0.9,
        velocidadeVoz: 1.0,
        tempoPermanenciaMinutos: 60,
      },
    });
  }

  const painelManaira = await prisma.painelChamadaConfig.findFirst({
    where: { clinicaId: clinica.id, unidadeId: unidadeManaira.id },
  });
  if (!painelManaira) {
    await prisma.painelChamadaConfig.create({
      data: {
        clinicaId: clinica.id,
        unidadeId: unidadeManaira.id,
        nome: "TV Recepção · Unidade Manaíra",
        slugPublico: crypto.randomBytes(12).toString("hex"),
        modoIdentificacao: "SENHA",
        audioAtivo: true,
        tempoPermanenciaMinutos: 45,
      },
    });
  }

  // Fila populada no Painel de Chamadas para testes completos (Aguardando, Chamado, Rechamado, Ausente, Atendido)
  const chamadasExistentes = await prisma.chamadaPaciente.count({ where: { clinicaId: clinica.id } });
  if (chamadasExistentes === 0) {
    const agora = new Date();
    const minAtras = (m: number) => new Date(agora.getTime() - m * 60_000);

    const filaDemo = [
      // Em destaque na TV (CHAMADO agora)
      {
        ag: agLarissa,
        pacNome: "Larissa Gomes",
        profId: carlos.id,
        salaId: sala2.id,
        senha: "P001",
        status: "CHAMADO" as const,
        prioridade: "PREFERENCIAL" as const,
        criadoEm: minAtras(18),
        chamadoEm: minAtras(1),
        eventos: ["CHECK_IN", "CHAMAR"],
      },
      // Em "Últimas chamadas" na TV (RECHAMADO há 4 min)
      {
        ag: agFernanda,
        pacNome: "Fernanda Ribeiro",
        profId: juliana.id,
        salaId: sala3.id,
        senha: "A002",
        status: "RECHAMADO" as const,
        prioridade: "NORMAL" as const,
        criadoEm: minAtras(25),
        chamadoEm: minAtras(4),
        eventos: ["CHECK_IN", "CHAMAR", "RECHAMAR"],
      },
      // Aguardando na fila (prioridade URGENTE)
      {
        ag: agThiago,
        pacNome: "Thiago Barros",
        profId: ana.id,
        salaId: sala1.id,
        senha: "U003",
        status: "AGUARDANDO" as const,
        prioridade: "URGENTE" as const,
        criadoEm: minAtras(12),
        chamadoEm: null,
        eventos: ["CHECK_IN"],
      },
      // Aguardando na fila (NORMAL)
      {
        ag: agSofia,
        pacNome: "Sofia Mendes",
        profId: juliana.id,
        salaId: sala3.id,
        senha: "A004",
        status: "AGUARDANDO" as const,
        prioridade: "NORMAL" as const,
        criadoEm: minAtras(7),
        chamadoEm: null,
        eventos: ["CHECK_IN"],
      },
      // Ausente (pronto para testar Rechamar)
      {
        ag: agPedro,
        pacNome: "Pedro Almeida",
        profId: ana.id,
        salaId: sala1.id,
        senha: "A005",
        status: "AUSENTE" as const,
        prioridade: "NORMAL" as const,
        criadoEm: minAtras(45),
        chamadoEm: minAtras(35),
        ausenteEm: minAtras(28),
        eventos: ["CHECK_IN", "CHAMAR", "AUSENTE"],
      },
      // Já atendidos (histórico)
      {
        ag: agCamila,
        pacNome: "Camila Rocha",
        profId: carlos.id,
        salaId: sala2.id,
        senha: "A006",
        status: "ATENDIDO" as const,
        prioridade: "NORMAL" as const,
        criadoEm: minAtras(95),
        chamadoEm: minAtras(85),
        atendidoEm: minAtras(80),
        eventos: ["CHECK_IN", "CHAMAR", "INICIAR_ATENDIMENTO"],
      },
      {
        ag: agEduardo,
        pacNome: "Eduardo Nunes",
        profId: ana.id,
        salaId: sala1.id,
        senha: "P007",
        status: "ATENDIDO" as const,
        prioridade: "PREFERENCIAL" as const,
        criadoEm: minAtras(110),
        chamadoEm: minAtras(100),
        atendidoEm: minAtras(96),
        eventos: ["CHECK_IN", "CHAMAR", "INICIAR_ATENDIMENTO"],
      },
      // Em atendimento atual (já saiu da fila ativa)
      {
        ag: agGustavo,
        pacNome: "Gustavo Moreira",
        profId: carlos.id,
        salaId: ginasio.id,
        senha: "A008",
        status: "ATENDIDO" as const,
        prioridade: "NORMAL" as const,
        criadoEm: minAtras(40),
        chamadoEm: minAtras(32),
        atendidoEm: minAtras(30),
        eventos: ["CHECK_IN", "CHAMAR", "INICIAR_ATENDIMENTO"],
      },
    ];

    for (const item of filaDemo) {
      const ch = await prisma.chamadaPaciente.create({
        data: {
          clinicaId: clinica.id,
          unidadeId: unidadeCentro.id,
          agendamentoId: item.ag.id,
          pacienteId: item.ag.pacienteId,
          profissionalId: item.profId,
          salaId: item.salaId,
          senha: item.senha,
          identificacaoPublica: identificacaoParcial(item.pacNome),
          status: item.status,
          prioridade: item.prioridade,
          chamadoEm: item.chamadoEm,
          atendidoEm: item.atendidoEm ?? null,
          ausenteEm: item.ausenteEm ?? null,
          criadoEm: item.criadoEm,
        },
      });

      for (const ev of item.eventos) {
        await prisma.chamadaEvento.create({
          data: {
            clinicaId: clinica.id,
            chamadaId: ch.id,
            tipoEvento: ev,
            usuarioId: gestora.id,
            salaId: item.salaId,
            metadadosJson: { senha: item.senha },
          },
        });
      }
    }
  }

  console.log("Seed demonstração NexoClínica concluído!");
  console.log("Logins (senha 123456): renata@clinica.com.br (GESTOR) | ana@clinica.com.br (PROFISSIONAL) | recepcao@clinica.com.br (RECEPCAO) | financeiro@clinica.com.br (FINANCEIRO)");
  console.log(`URL TV Pública Unidade Centro: /painel-chamadas/${painelCentro.slugPublico}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
