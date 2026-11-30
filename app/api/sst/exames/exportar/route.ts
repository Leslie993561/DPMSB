import ExcelJS from "exceljs";
import { obterSessaoAtual } from "@/lib/auth/sessao";
import { acessaSst } from "@/lib/auth/perfil";
import { escopoColaboradoresDoGestor } from "@/lib/acesso/equipeGestor";
import { listarHistoricoExamesParaExportar, listarSituacaoExamesParaExportar, type SituacaoExame } from "@/lib/sst/exames";

export const runtime = "nodejs";

const FILTROS: Record<string, { rotulo: string; situacoes: SituacaoExame[] }> = {
  ativos: { rotulo: "Ativos (em dia)", situacoes: ["Em dia", "A vencer"] },
  vencidos: { rotulo: "Vencidos", situacoes: ["Vencido"] },
  pendentes: { rotulo: "Pendentes", situacoes: ["Pendente"] },
  avencer: { rotulo: "A vencer em 30 dias", situacoes: ["A vencer"] },
};

function estilizar(sheet: ExcelJS.Worksheet) {
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };
}

/** ?tipo=completo (todo o histórico + situação atual) | ativos | vencidos | pendentes | avencer */
export async function GET(request: Request) {
  const sessao = await obterSessaoAtual();
  if (!acessaSst(sessao)) return Response.json({ erro: "Sem permissão." }, { status: 403 });

  const tipo = new URL(request.url).searchParams.get("tipo") ?? "completo";
  if (tipo !== "completo" && !FILTROS[tipo]) return Response.json({ erro: "Tipo inválido." }, { status: 400 });

  const escopo = await escopoColaboradoresDoGestor();
  const workbook = new ExcelJS.Workbook();

  const situacao = await listarSituacaoExamesParaExportar(escopo);
  const filtradas = tipo === "completo" ? situacao : situacao.filter((l) => FILTROS[tipo].situacoes.includes(l.situacao));

  const sheetSit = workbook.addWorksheet(tipo === "completo" ? "Situação atual" : FILTROS[tipo].rotulo);
  sheetSit.columns = [
    { header: "Colaborador", key: "colaborador", width: 38 },
    { header: "Cargo", key: "cargo", width: 28 },
    { header: "Departamento", key: "departamento", width: 24 },
    { header: "Vínculo", key: "vinculo", width: 10 },
    { header: "Função (matriz)", key: "funcao", width: 28 },
    { header: "Exame", key: "exame", width: 34 },
    { header: "Situação", key: "situacao", width: 12 },
    { header: "Última realização", key: "ultimaRealizacao", width: 17 },
    { header: "Vencimento", key: "vencimento", width: 14 },
  ];
  filtradas.forEach((l) => sheetSit.addRow(l));
  estilizar(sheetSit);

  if (tipo === "completo") {
    const historico = await listarHistoricoExamesParaExportar(escopo);
    const sheetHist = workbook.addWorksheet("Histórico completo");
    sheetHist.columns = [
      { header: "Colaborador", key: "colaborador", width: 38 },
      { header: "Cargo", key: "cargo", width: 28 },
      { header: "Departamento", key: "departamento", width: 24 },
      { header: "Status", key: "status", width: 11 },
      { header: "Tipo de ASO", key: "tipoAso", width: 20 },
      { header: "Exame", key: "exame", width: 34 },
      { header: "Data de realização", key: "dataRealizacao", width: 18 },
      { header: "Próxima data prevista", key: "dataPrevista", width: 20 },
      { header: "Anexo", key: "anexo", width: 30 },
    ];
    historico.forEach((l) => sheetHist.addRow(l));
    estilizar(sheetHist);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const hoje = new Date().toISOString().slice(0, 10);
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="exames-${tipo}-${hoje}.xlsx"`,
    },
  });
}
