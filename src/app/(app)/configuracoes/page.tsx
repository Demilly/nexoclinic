import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { PageHeader } from "@/components/ui/primitives";
import { ConfiguracoesClient } from "@/components/configuracoes/ConfiguracoesClient";

export default async function ConfiguracoesPage() {
  const sessao = await obterSessaoObrigatoria();
  if (sessao.papel !== "GESTOR") redirect("/");

  const [clinica, unidades, usuarios, servicos, credenciais, profissionais] = await Promise.all([
    prisma.clinica.findUnique({ where: { id: sessao.clinicaId } }),
    prisma.unidade.findMany({
      where: { clinicaId: sessao.clinicaId },
      include: { salas: { orderBy: { nome: "asc" } } },
      orderBy: { nome: "asc" },
    }),
    prisma.usuario.findMany({
      where: { clinicaId: sessao.clinicaId },
      select: { id: true, nome: true, email: true, papel: true, profissionalId: true, ativo: true },
      orderBy: { nome: "asc" },
    }),
    prisma.tratamentoServico.findMany({
      where: { clinicaId: sessao.clinicaId },
      orderBy: { nome: "asc" },
    }),
    prisma.credencialFiscal.findMany({
      where: { clinicaId: sessao.clinicaId },
      select: { id: true, ambiente: true, apiUrl: true, apiKeyMascara: true, ativo: true },
    }),
    prisma.profissional.findMany({
      where: { clinicaId: sessao.clinicaId, ativo: true },
      select: { id: true, nome: true },
      orderBy: { nome: "asc" },
    }),
  ]);

  if (!clinica) redirect("/");

  return (
    <div>
      <PageHeader
        titulo="Configurações"
        subtitulo="Clínica, unidades, salas, usuários, especialidades, serviços, integrações e preferências"
      />
      <ConfiguracoesClient
        clinicaInicial={{
          nome: clinica.nome,
          cnpj: clinica.cnpj ?? "",
          telefone: clinica.telefone ?? "",
          email: clinica.email ?? "",
          horarioAbertura: clinica.horarioAbertura,
          horarioFechamento: clinica.horarioFechamento,
          permiteEstoqueNegativo: clinica.permiteEstoqueNegativo,
          especialidadePrincipal: clinica.especialidadePrincipal,
          especialidadesAtivas: Array.isArray(clinica.especialidadesAtivas)
            ? (clinica.especialidadesAtivas as string[])
            : ["Fisioterapia"],
          formasPagamentoAtivas: Array.isArray(clinica.formasPagamentoAtivas)
            ? (clinica.formasPagamentoAtivas as string[])
            : ["PIX", "CARTAO_CREDITO", "CARTAO_DEBITO", "BOLETO", "DINHEIRO"],
        }}
        unidadesIniciais={unidades}
        usuariosIniciais={usuarios}
        servicosIniciais={servicos}
        credenciaisIniciais={credenciais}
        profissionais={profissionais}
      />
    </div>
  );
}
