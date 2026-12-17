import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { exigirPermissao } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";

/**
 * Escapa delimitadores, aspas, quebras de linha e neutraliza CSV Formula Injection (=, +, -, @).
 */
function csvCell(valor: string | number | null | undefined): string {
  let texto = String(valor ?? "").replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(texto)) {
    texto = `'${texto}`;
  }
  if (texto.includes(";") || texto.includes('"')) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

export async function GET(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const { searchParams } = new URL(req.url);
    const tipo = searchParams.get("tipo") ?? "faturamento";

    const permissao =
      tipo === "faturamento" || tipo === "fiscal" ? "relatorios:financeiro" : "relatorios:operacional";
    const sessao = await exigirPermissao(permissao);
    const clinicaId = sessao.clinicaId;

    let linhas: string[] = [];

    if (tipo === "pacientes") {
      const dados = await prisma.paciente.findMany({ where: { clinicaId }, orderBy: { nome: "asc" } });
      linhas = [
        "Nome;CPF;Telefone;Tratamento;Situacao",
        ...dados.map((p) =>
          [p.nome, p.cpf, p.telefone, p.tratamentoResumo, p.situacao].map(csvCell).join(";")
        ),
      ];
    } else if (tipo === "atendimentos") {
      const dados = await prisma.agendamento.findMany({
        where: { clinicaId },
        include: {
          paciente: { select: { nome: true } },
          profissional: { select: { nome: true } },
          sala: { select: { nome: true } },
        },
        orderBy: { dataHoraInicio: "desc" },
      });
      linhas = [
        "DataHora;Paciente;Profissional;Sala;Servico;Status",
        ...dados.map((a) =>
          [
            a.dataHoraInicio.toISOString(),
            a.paciente.nome,
            a.profissional.nome,
            a.sala?.nome ?? "",
            a.servicoNome,
            a.status,
          ]
            .map(csvCell)
            .join(";")
        ),
      ];
    } else if (tipo === "fiscal") {
      const dados = await prisma.documentoFiscal.findMany({
        where: { clinicaId },
        orderBy: { emitidoEm: "desc" },
      });
      linhas = [
        "Data;Tipo;Ambiente;Numero;Tomador;Servico;Status;Protocolo;Valor(R$)",
        ...dados.map((d) =>
          [
            d.emitidoEm.toISOString().slice(0, 10),
            d.tipo,
            d.ambiente,
            d.numero,
            d.tomadorNome,
            d.descricaoServico,
            d.status,
            d.protocolo ?? "",
            (d.valorCentavos / 100).toFixed(2),
          ]
            .map(csvCell)
            .join(";")
        ),
      ];
    } else if (tipo === "estoque") {
      const dados = await prisma.produto.findMany({
        where: { clinicaId, ativo: true },
        orderBy: { nome: "asc" },
      });
      linhas = [
        "Produto;Categoria;Estoque;Minimo;Custo(R$);Preco(R$)",
        ...dados.map((p) =>
          [
            p.nome,
            p.categoria,
            p.estoqueAtual,
            p.estoqueMinimo,
            (p.custoCentavos / 100).toFixed(2),
            (p.precoVendaCentavos / 100).toFixed(2),
          ]
            .map(csvCell)
            .join(";")
        ),
      ];
    } else {
      const dados = await prisma.lancamentoFinanceiro.findMany({
        where: { clinicaId },
        orderBy: { dataVencimento: "desc" },
      });
      linhas = [
        "Data;Descricao;Categoria;Forma;Tipo;Status;Valor(R$)",
        ...dados.map((l) =>
          [
            l.dataVencimento.toISOString().slice(0, 10),
            l.descricao,
            l.categoria,
            l.formaPagamento,
            l.tipo,
            l.status,
            (l.valorCentavos / 100).toFixed(2),
          ]
            .map(csvCell)
            .join(";")
        ),
      ];
    }

    await registrarAuditoria({
      clinicaId,
      unidadeId: sessao.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "RELATORIO_EXPORTAR",
      entidade: "RelatorioCsv",
      ip: ctx.ip,
      detalhes: { tipo, linhas: Math.max(0, linhas.length - 1) },
    });

    return new NextResponse("\uFEFF" + linhas.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="nexoclinica-${tipo}.csv"`,
      },
    });
  });
}
