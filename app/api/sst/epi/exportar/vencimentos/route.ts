import ExcelJS from "exceljs";
import { obterSessaoAtual } from "@/lib/auth/sessao";
import { acessaSst } from "@/lib/auth/perfil";
import { escopoColaboradoresDoGestor } from "@/lib/acesso/equipeGestor";
import { listarEpisVencidos } from "@/lib/sst/epi";

export const runtime = "nodejs";

/** "DD/MM/AAAA" → dias de atraso até hoje (positivo = já passou). */
function diasEmAtraso(dataBr: string): number | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dataBr.trim());
  if (!m) return null;
  const hoje = new Date();
  const base = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((base - Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]))) / 86_400_000);
}

/** Exporta todos os EPIs vencidos neste momento (troca prevista já passou) — botão "Vencidos" do menu de exportar. */
export async function GET() {
  const sessao = await obterSessaoAtual();
  if (!acessaSst(sessao)) {
    return Response.json({ erro: "Sem permissão." }, { status: 403 });
  }

  const vencidos = await listarEpisVencidos(await escopoColaboradoresDoGestor());

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Vencidos");
  sheet.columns = [
    { header: "Colaborador", key: "nome", width: 32 },
    { header: "Cargo", key: "cargo", width: 22 },
    { header: "Departamento", key: "departamento", width: 22 },
    { header: "EPI", key: "epi", width: 26 },
    { header: "Troca prevista", key: "dataTroca", width: 15 },
    { header: "Dias em atraso", key: "atraso", width: 15 },
  ];
  sheet.getRow(1).font = { bold: true };

  for (const l of vencidos) {
    sheet.addRow({
      nome: l.nome,
      cargo: l.cargo ?? "",
      departamento: l.departamento ?? "",
      epi: l.epi,
      dataTroca: l.dataTroca,
      atraso: diasEmAtraso(l.dataTroca) ?? "",
    });
  }

  const hoje = new Date();
  const dataArquivo = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  const buffer = await workbook.xlsx.writeBuffer();
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="epi-vencidos-${dataArquivo}.xlsx"`,
    },
  });
}
