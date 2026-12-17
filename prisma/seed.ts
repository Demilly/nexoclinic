import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const emailGestora = "renata@clinica.com.br";
  const existente = await prisma.usuario.findUnique({ where: { email: emailGestora } });
  if (existente) {
    console.log("Seed já aplicado anteriormente (renata@clinica.com.br).");
    return;
  }

  const clinica = await prisma.clinica.create({
    data: {
      nome: "Clínica Movimento & Saúde",
      cnpj: "12.345.678/0001-90",
      telefone: "(83) 3221-4400",
      email: "contato@movimentoesaude.com.br",
      especialidadePrincipal: "Fisioterapia",
      especialidadesAtivas: ["Fisioterapia", "Psicologia"],
      configuracoes: {
        metaOcupacaoPercentual: 80,
        duracaoPadraoMinutos: 60,
      },
      nexofiscConectado: false,
    },
  });

  const unidade = await prisma.unidade.create({
    data: {
      clinicaId: clinica.id,
      nome: "Unidade Centro",
      endereco: "Av. Epitácio Pessoa, 1420 - Centro, João Pessoa - PB",
      telefone: "(83) 3221-4400",
    },
  });

  const [sala1, , ginasio] = await Promise.all([
    prisma.sala.create({ data: { unidadeId: unidade.id, nome: "Sala 1" } }),
    prisma.sala.create({ data: { unidadeId: unidade.id, nome: "Sala 2" } }),
    prisma.sala.create({ data: { unidadeId: unidade.id, nome: "Ginásio" } }),
  ]);

  const senhaHash = await bcrypt.hash("123456", 10);
  await prisma.usuario.create({
    data: {
      clinicaId: clinica.id,
      unidadePadraoId: unidade.id,
      nome: "Renata Souza",
      email: emailGestora,
      senhaHash,
      papel: "GESTOR",
    },
  });

  const horariosPadrao = {
    manha: { seg: true, ter: true, qua: true, qui: true, sex: true, sab: true },
    tarde: { seg: true, ter: true, qua: true, qui: true, sex: true, sab: false },
  };

  const [ana, carlos, juliana] = await Promise.all([
    prisma.profissional.create({
      data: {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        nome: "Ana Martins",
        especialidade: "Fisioterapia",
        registroConselho: "CREFITO-1 000000-F",
        comissaoPercentual: 40,
        horariosJson: horariosPadrao,
      },
    }),
    prisma.profissional.create({
      data: {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        nome: "Carlos Ferreira",
        especialidade: "Fisioterapia",
        registroConselho: "CREFITO-1 000111-F",
        comissaoPercentual: 40,
        horariosJson: horariosPadrao,
      },
    }),
    prisma.profissional.create({
      data: {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        nome: "Juliana Costa",
        especialidade: "Psicologia",
        registroConselho: "CRP-13 000222",
        comissaoPercentual: 45,
        horariosJson: horariosPadrao,
      },
    }),
  ]);

  const [maria, joao, beatriz, rafael, helena] = await Promise.all([
    prisma.paciente.create({
      data: {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        profissionalPrincipalId: ana.id,
        nome: "Maria Oliveira",
        cpf: "526.018.159-36",
        telefone: "(83) 99876-1201",
        tratamentoResumo: "Fisioterapia ortopédica",
        situacao: "EM_TRATAMENTO",
      },
    }),
    prisma.paciente.create({
      data: {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        profissionalPrincipalId: carlos.id,
        nome: "João Pereira",
        cpf: "083.016.613-35",
        telefone: "(83) 98845-3302",
        tratamentoResumo: "Reabilitação de joelho",
        situacao: "EM_TRATAMENTO",
      },
    }),
    prisma.paciente.create({
      data: {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        profissionalPrincipalId: carlos.id,
        nome: "Beatriz Santos",
        cpf: "186.091.390-64",
        telefone: "(83) 99102-7788",
        tratamentoResumo: "RPG",
        situacao: "EM_TRATAMENTO",
      },
    }),
    prisma.paciente.create({
      data: {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        profissionalPrincipalId: ana.id,
        nome: "Rafael Lima",
        cpf: "996.030.824-60",
        telefone: "(83) 98710-6634",
        tratamentoResumo: "Pilates clínico",
        situacao: "EM_TRATAMENTO",
      },
    }),
    prisma.paciente.create({
      data: {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        profissionalPrincipalId: juliana.id,
        nome: "Helena Duarte",
        cpf: "937.865.797-71",
        telefone: "(83) 99777-1029",
        tratamentoResumo: "Psicoterapia",
        situacao: "EM_TRATAMENTO",
      },
    }),
  ]);

  const pacoteMaria = await prisma.pacote.create({
    data: {
      clinicaId: clinica.id,
      unidadeId: unidade.id,
      pacienteId: maria.id,
      profissionalId: ana.id,
      tratamentoNome: "Fisioterapia ortopédica",
      sessoesContratadas: 20,
      sessoesRealizadas: 8,
      validade: new Date("2027-04-30"),
      valorTotalCentavos: 360000,
      parcelasTotal: 4,
      parcelasPagas: 2,
      status: "ATIVO",
    },
  });

  const hoje = new Date();
  const hora = (h: number, m = 0) => {
    const d = new Date(hoje);
    d.setHours(h, m, 0, 0);
    return d;
  };

  await prisma.agendamento.createMany({
    data: [
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        salaId: sala1.id,
        pacienteId: maria.id,
        profissionalId: ana.id,
        pacoteId: pacoteMaria.id,
        servicoNome: "Fisioterapia ortopédica",
        dataHoraInicio: hora(10, 30),
        dataHoraFim: hora(11, 30),
        status: "CONFIRMADO",
      },
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        salaId: sala1.id,
        pacienteId: joao.id,
        profissionalId: carlos.id,
        servicoNome: "Reabilitação de joelho",
        dataHoraInicio: hora(11, 30),
        dataHoraFim: hora(12, 30),
        status: "AGENDADO",
      },
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        salaId: sala1.id,
        pacienteId: helena.id,
        profissionalId: juliana.id,
        servicoNome: "Psicoterapia",
        dataHoraInicio: hora(13, 30),
        dataHoraFim: hora(14, 30),
        status: "CONFIRMADO",
      },
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        salaId: ginasio.id,
        pacienteId: rafael.id,
        profissionalId: ana.id,
        servicoNome: "Pilates clínico",
        dataHoraInicio: hora(14, 0),
        dataHoraFim: hora(15, 0),
        status: "AGENDADO",
      },
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        salaId: sala1.id,
        pacienteId: beatriz.id,
        profissionalId: carlos.id,
        servicoNome: "RPG",
        dataHoraInicio: hora(15, 0),
        dataHoraFim: hora(16, 0),
        status: "CONFIRMADO",
      },
    ],
  });

  await prisma.prontuarioRegistro.create({
    data: {
      clinicaId: clinica.id,
      unidadeId: unidade.id,
      pacienteId: maria.id,
      profissionalId: ana.id,
      especialidade: "Fisioterapia",
      tipo: "AVALIACAO_INICIAL",
      titulo: "Avaliação inicial",
      dadosClinicos: {
        queixaPrincipal: "Dor no joelho direito ao subir e descer escadas há cerca de 4 meses.",
        historicoClinico: "Entorse do joelho direito em julho/2026. Sem cirurgias prévias.",
        avaliacaoFuncional: [
          { medida: "Dor (escala 0 a 10)", inicial: "7", atual: "4", meta: "≤ 2" },
          { medida: "Flexão ativa do joelho D", inicial: "95°", atual: "112°", meta: "130°" },
          { medida: "Força de quadríceps D", inicial: "Grau 3", atual: "Grau 4", meta: "Grau 5" },
        ],
      },
      assinadoEm: new Date(),
    },
  });

  await prisma.lancamentoFinanceiro.createMany({
    data: [
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        pacienteId: maria.id,
        pacoteId: pacoteMaria.id,
        tipo: "RECEITA",
        categoria: "Pacotes",
        descricao: "Pacote 20 sessões · Maria Oliveira (parcela 2 de 4)",
        formaPagamento: "PIX",
        status: "RECEBIDO",
        valorCentavos: 90000,
        dataVencimento: hoje,
        dataPagamento: hoje,
        parcelaNumero: 2,
        parcelaTotal: 4,
      },
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        pacienteId: joao.id,
        tipo: "RECEITA",
        categoria: "Produtos",
        descricao: "Venda de joelheira · João Pereira",
        formaPagamento: "CARTAO_DEBITO",
        status: "RECEBIDO",
        valorCentavos: 12990,
        dataVencimento: hoje,
        dataPagamento: hoje,
      },
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        tipo: "DESPESA",
        categoria: "Ocupação",
        descricao: "Aluguel da sala 2",
        formaPagamento: "BOLETO",
        status: "PAGO",
        valorCentavos: 240000,
        dataVencimento: hoje,
        dataPagamento: hoje,
      },
    ],
  });

  await prisma.produto.createMany({
    data: [
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        nome: "Faixa elástica leve",
        categoria: "Faixas e elásticos",
        estoqueAtual: 18,
        estoqueMinimo: 6,
        custoCentavos: 1800,
        precoVendaCentavos: 3990,
      },
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        nome: "Faixa elástica média",
        categoria: "Faixas e elásticos",
        estoqueAtual: 4,
        estoqueMinimo: 6,
        custoCentavos: 2100,
        precoVendaCentavos: 4490,
      },
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        nome: "Joelheira articulada",
        categoria: "Órteses",
        estoqueAtual: 7,
        estoqueMinimo: 4,
        custoCentavos: 6500,
        precoVendaCentavos: 12990,
      },
    ],
  });

  await prisma.documentoFiscal.createMany({
    data: [
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        pacienteId: maria.id,
        tipo: "NFSE",
        numero: "DEMO-0142",
        tomadorNome: "Maria Oliveira",
        descricaoServico: "Fisioterapia · pacote 20 sessões (parcela 2/4)",
        valorCentavos: 90000,
        status: "PENDENTE",
      },
      {
        clinicaId: clinica.id,
        unidadeId: unidade.id,
        pacienteId: beatriz.id,
        tipo: "NFSE",
        numero: "DEMO-0140",
        tomadorNome: "Beatriz Santos",
        descricaoServico: "RPG · pacote 12 sessões (parcela 2/3)",
        valorCentavos: 72000,
        status: "REJEITADA",
        erroMensagem: "Código do serviço não informado no cadastro",
      },
    ],
  });

  console.log("Seed NexoClínica concluído: renata@clinica.com.br / 123456");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
