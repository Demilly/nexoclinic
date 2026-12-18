import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { temPermissao } from "@/lib/autorizacao";
import { ProntuariosClient } from "@/components/prontuarios/ProntuariosClient";

export default async function ProntuariosPage() {
  const sessao = await obterSessaoObrigatoria();
  if (!temPermissao(sessao.papel, "prontuarios:ler")) redirect("/");

  const isProf = sessao.papel === "PROFISSIONAL";
  const profId = isProf ? sessao.profissionalId : null;
  const profSemVinculo = isProf && !profId;

  // A-03: Não envia prontuários clínicos no SSR; carrega apenas lista autorizada de pacientes/profissionais.
  // Cada abertura de prontuário dispara GET /api/prontuarios?pacienteId=... com auditoria LGPD no servidor.
  const [pacientes, profissionais] = await Promise.all([
    profSemVinculo
      ? Promise.resolve([])
      : prisma.paciente.findMany({
          where: {
            clinicaId: sessao.clinicaId,
            ...(profId
              ? {
                  OR: [
                    { profissionalPrincipalId: profId },
                    { agendamentos: { some: { profissionalId: profId } } },
                  ],
                }
              : {}),
          },
          select: {
            id: true,
            nome: true,
            tratamentoResumo: true,
            _count: { select: { prontuarios: { where: { excluidoEm: null } } } },
          },
          orderBy: { nome: "asc" },
        }),
    prisma.profissional.findMany({
      where: { clinicaId: sessao.clinicaId, ativo: true, ...(profId ? { id: profId } : {}) },
      select: { id: true, nome: true, especialidade: true, registroConselho: true },
      orderBy: { nome: "asc" },
    }),
  ]);

  return <ProntuariosClient pacientes={pacientes} profissionais={profissionais} />;
}
