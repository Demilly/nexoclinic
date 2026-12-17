import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { temPermissao } from "@/lib/autorizacao";
import { gerarSlugPublico } from "@/lib/chamadas";
import { ChamadasClient } from "@/components/chamadas/ChamadasClient";

export default async function ChamadasPage() {
  const sessao = await obterSessaoObrigatoria();
  if (!temPermissao(sessao.papel, "chamadas:ler")) redirect("/");

  const isProf = sessao.papel === "PROFISSIONAL";
  const profId = isProf ? sessao.profissionalId : null;
  const profSemVinculo = isProf && !profId;

  const [unidades, profissionais, salas, chamadas, agendamentosElegiveis] = await Promise.all([
    prisma.unidade.findMany({
      where: { clinicaId: sessao.clinicaId, ativo: true },
      select: { id: true, nome: true },
      orderBy: { nome: "asc" },
    }),
    prisma.profissional.findMany({
      where: { clinicaId: sessao.clinicaId, ativo: true, ...(profId ? { id: profId } : {}) },
      select: { id: true, nome: true },
      orderBy: { nome: "asc" },
    }),
    prisma.sala.findMany({
      where: { unidade: { clinicaId: sessao.clinicaId }, ativo: true },
      select: { id: true, nome: true },
      orderBy: { nome: "asc" },
    }),
    profSemVinculo
      ? Promise.resolve([])
      : prisma.chamadaPaciente.findMany({
          where: {
            clinicaId: sessao.clinicaId,
            ...(profId ? { profissionalId: profId } : {}),
          },
          include: {
            paciente: { select: { id: true, nome: true } },
            profissional: { select: { id: true, nome: true } },
            sala: { select: { id: true, nome: true } },
            agendamento: { select: { id: true, dataHoraInicio: true, servicoNome: true, status: true } },
            eventos: { orderBy: { criadoEm: "desc" }, take: 5 },
          },
          orderBy: [{ prioridade: "desc" }, { criadoEm: "asc" }],
        }),
    profSemVinculo
      ? Promise.resolve([])
      : prisma.agendamento.findMany({
          where: {
            clinicaId: sessao.clinicaId,
            status: { in: ["AGENDADO", "CONFIRMADO"] },
            ...(profId ? { profissionalId: profId } : {}),
          },
          include: {
            paciente: { select: { id: true, nome: true } },
            profissional: { select: { id: true, nome: true } },
            sala: { select: { id: true, nome: true } },
          },
          orderBy: { dataHoraInicio: "asc" },
          take: 40,
        }),
  ]);

  let paineis = await prisma.painelChamadaConfig.findMany({
    where: { clinicaId: sessao.clinicaId },
    include: { unidade: { select: { id: true, nome: true } } },
    orderBy: { criadoEm: "asc" },
  });

  if (paineis.length === 0 && unidades[0]) {
    const padrao = await prisma.painelChamadaConfig.create({
      data: {
        clinicaId: sessao.clinicaId,
        unidadeId: unidades[0].id,
        nome: `Recepção · ${unidades[0].nome}`,
        slugPublico: gerarSlugPublico(),
      },
      include: { unidade: { select: { id: true, nome: true } } },
    });
    paineis = [padrao];
  }

  return (
    <ChamadasClient
      podeConfigurar={temPermissao(sessao.papel, "chamadas:configurar")}
      unidades={unidades}
      profissionais={profissionais}
      salas={salas}
      paineisIniciais={paineis.map((p) => ({
        id: p.id,
        nome: p.nome,
        slugPublico: p.slugPublico,
        ativo: p.ativo,
        modoIdentificacao: p.modoIdentificacao,
        audioAtivo: p.audioAtivo,
        volume: p.volume,
        velocidadeVoz: p.velocidadeVoz,
        tempoPermanenciaMinutos: p.tempoPermanenciaMinutos,
        unidade: p.unidade,
      }))}
      chamadasIniciais={chamadas.map((c) => ({
        id: c.id,
        senha: c.senha,
        identificacaoPublica: c.identificacaoPublica,
        status: c.status,
        prioridade: c.prioridade,
        chamadoEm: c.chamadoEm?.toISOString() ?? null,
        criadoEm: c.criadoEm.toISOString(),
        paciente: c.paciente,
        profissional: c.profissional,
        sala: c.sala,
        agendamento: {
          id: c.agendamento.id,
          servicoNome: c.agendamento.servicoNome,
          status: c.agendamento.status,
          dataHoraInicio: c.agendamento.dataHoraInicio.toISOString(),
        },
        eventos: c.eventos.map((e) => ({
          id: e.id,
          tipoEvento: e.tipoEvento,
          criadoEm: e.criadoEm.toISOString(),
        })),
      }))}
      agendamentosElegiveis={agendamentosElegiveis.map((a) => ({
        id: a.id,
        servicoNome: a.servicoNome,
        dataHoraInicio: a.dataHoraInicio.toISOString(),
        paciente: a.paciente,
        profissional: a.profissional,
        sala: a.sala,
      }))}
    />
  );
}
