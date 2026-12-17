export interface EspecialidadeDef {
  nome: string;
  recursosClinicos: string[];
}

export const CATALOGO_ESPECIALIDADES: EspecialidadeDef[] = [
  {
    nome: "Fisioterapia",
    recursosClinicos: [
      "Avaliação funcional e goniometria",
      "Escala de dor por sessão",
      "Evolução por sessão com procedimentos",
      "Pacotes de sessões e alta terapêutica",
    ],
  },
  {
    nome: "Psicologia",
    recursosClinicos: [
      "Anamnese psicológica sigilosa",
      "Evolução por sessão terapêutica",
      "Plano terapêutico individual",
      "Encaminhamentos e relatórios clínicos",
    ],
  },
  {
    nome: "Odontologia",
    recursosClinicos: [
      "Odontograma interativo",
      "Plano de tratamento por procedimento",
      "Orçamentos e aprovações",
      "Atestados e receituários",
    ],
  },
  {
    nome: "Nutrição",
    recursosClinicos: [
      "Avaliação antropométrica",
      "Plano alimentar estruturado",
      "Evolução de medidas e metas",
      "Retornos e acompanhamentos",
    ],
  },
  {
    nome: "Fonoaudiologia",
    recursosClinicos: [
      "Avaliação fonoaudiológica",
      "Exercícios e metas por sessão",
      "Evolução terapêutica",
      "Relatórios escolares e médicos",
    ],
  },
  {
    nome: "Medicina",
    recursosClinicos: [
      "Anamnese e exame físico",
      "Prescrição e solicitação de exames",
      "CID-10 e evolução clínica",
      "Atestados e laudos",
    ],
  },
  {
    nome: "Terapia ocupacional",
    recursosClinicos: [
      "Avaliação de atividades de vida diária",
      "Plano de intervenção funcional",
      "Evolução por sessão",
      "Alta e orientações domiciliares",
    ],
  },
];
