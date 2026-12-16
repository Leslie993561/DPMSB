import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { ConviteCadastro } from "@/lib/db/convites";

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function dataExtensa(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

function dataBr(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

function moeda(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function quebrar(texto: string, fonte: PDFFont, tamanho: number, largura: number): string[] {
  const linhas: string[] = [];
  let atual = "";
  for (const palavra of texto.split(/\s+/)) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (fonte.widthOfTextAtSize(tentativa, tamanho) > largura && atual) {
      linhas.push(atual);
      atual = palavra;
    } else {
      atual = tentativa;
    }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/**
 * Carta proposta de trabalho em PDF, com os dados que o RH informou ao gerar o
 * link. A data é a do envio do link (criação do convite). Termina com a linha
 * de assinatura da pessoa — ela assina pelo Gov.br e devolve na 3ª etapa.
 *
 * Layout provisório: quando o RH enviar o modelo oficial em PDF, o texto e o
 * cabeçalho daqui são trocados por ele; os dados (cargo, setor etc.) seguem os mesmos.
 */
export async function gerarCartaProposta(convite: ConviteCadastro): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const pagina = pdf.addPage([595, 842]); // A4
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const margem = 64;
  const largura = 595 - margem * 2;
  let y = 842 - 80;

  const escreve = (texto: string, opcoes: { fonte?: PDFFont; tamanho?: number; espaco?: number } = {}) => {
    const fonte = opcoes.fonte ?? normal;
    const tamanho = opcoes.tamanho ?? 11;
    for (const linha of quebrar(texto, fonte, tamanho, largura)) {
      pagina.drawText(linha, { x: margem, y, size: tamanho, font: fonte, color: rgb(0.1, 0.15, 0.2) });
      y -= tamanho * 1.5;
    }
    y -= opcoes.espaco ?? 0;
  };

  escreve("MSB", { fonte: negrito, tamanho: 16, espaco: 6 });
  escreve("PROPOSTA DE TRABALHO", { fonte: negrito, tamanho: 14, espaco: 14 });
  escreve(`Lauro de Freitas, ${dataExtensa(convite.criadoEm)}`, { espaco: 14 });

  const nome = convite.nomeCandidato?.trim();
  escreve(nome ? `Prezado(a) ${nome},` : "Prezado(a) candidato(a),", { espaco: 8 });
  escreve("É com satisfação que apresentamos a proposta de trabalho abaixo, nas seguintes condições:", { espaco: 10 });

  const linhas: [string, string][] = [
    ["Cargo", convite.cargo ?? ""],
    ["Setor", convite.setor ?? ""],
    ["Local base de atuação", convite.localBase ?? ""],
    ["Data de admissão", convite.dataAdmissao ? dataBr(convite.dataAdmissao) : ""],
    ["Salário fixo mensal", convite.salarioMensal !== null ? moeda(convite.salarioMensal) : ""],
  ];
  for (const [rotulo, valor] of linhas) {
    pagina.drawText(`${rotulo}:`, { x: margem, y, size: 11, font: negrito, color: rgb(0.1, 0.15, 0.2) });
    pagina.drawText(valor, { x: margem + 160, y, size: 11, font: normal, color: rgb(0.1, 0.15, 0.2) });
    y -= 20;
  }
  y -= 14;

  escreve("Caso esteja de acordo com as condições acima, assine esta carta e devolva-a ao RH pelo portal.", { espaco: 70 });

  pagina.drawLine({
    start: { x: margem, y },
    end: { x: margem + 280, y },
    thickness: 0.8,
    color: rgb(0.1, 0.15, 0.2),
  });
  y -= 14;
  escreve(nome || "Assinatura do(a) candidato(a)", { tamanho: 10 });

  return pdf.save();
}
