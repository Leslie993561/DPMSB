import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ConviteCadastro } from "@/lib/db/convites";
import { reaisPorExtenso } from "./extenso";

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
  return `R$${valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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

const COR = rgb(0.1, 0.15, 0.2);

/**
 * Carta "Proposta de Trabalho" no modelo do RH (Word → PDF): cabeçalho com
 * endereço e site, data do envio do link, os itens da proposta, prazo de
 * 3 dias (art. 427 do Código Civil), condição do ASO e linha de assinatura com
 * o nome completo. A pessoa assina pelo Gov.br e devolve na 3ª etapa do link.
 *
 * O setor entra só no cadastro — o modelo da carta não o traz.
 */
export async function gerarCartaProposta(convite: ConviteCadastro): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const pagina: PDFPage = pdf.addPage([595, 842]); // A4
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const margem = 72;
  const largura = 595 - margem * 2;
  let y = 842 - 56;

  // Logo no topo (se o arquivo não estiver disponível no servidor, a carta sai só com o texto).
  try {
    const logo = await pdf.embedPng(await readFile(path.join(process.cwd(), "public", "logo-msb.png")));
    const escala = 120 / logo.width;
    pagina.drawImage(logo, {
      x: margem,
      y: y - logo.height * escala + 10,
      width: logo.width * escala,
      height: logo.height * escala,
    });
  } catch {
    pagina.drawText("MSB", { x: margem, y, size: 18, font: negrito, color: COR });
  }
  const cabecalho = [
    "Rua Araponga, 364, Qd 01, Lote 19, Lot. Varandas Topicais,",
    "Pitangueiras – Lauro de Freitas/BA",
    "CEP: 42.701-330",
    "www.msbbrasil.com",
  ];
  let yc = y + 4;
  for (const linha of cabecalho) {
    const w = normal.widthOfTextAtSize(linha, 8.5);
    pagina.drawText(linha, { x: 595 - margem - w, y: yc, size: 8.5, font: normal, color: COR });
    yc -= 11;
  }
  y -= 90;

  const escreve = (
    texto: string,
    opcoes: { fonte?: PDFFont; tamanho?: number; espaco?: number; centro?: boolean } = {},
  ) => {
    const fonte = opcoes.fonte ?? normal;
    const tamanho = opcoes.tamanho ?? 11;
    for (const linha of quebrar(texto, fonte, tamanho, largura)) {
      const x = opcoes.centro ? margem + (largura - fonte.widthOfTextAtSize(linha, tamanho)) / 2 : margem;
      pagina.drawText(linha, { x, y, size: tamanho, font: fonte, color: COR });
      y -= tamanho * 1.55;
    }
    y -= opcoes.espaco ?? 0;
  };

  escreve("PROPOSTA DE TRABALHO", { fonte: negrito, tamanho: 13, espaco: 16, centro: true });
  escreve(`Lauro de Freitas/BA, ${dataExtensa(convite.criadoEm)}`, { espaco: 12 });

  const nomeCompleto = convite.nomeCandidato?.trim() ?? "";
  const primeiroNome = nomeCompleto.split(/\s+/)[0];
  escreve(primeiroNome ? `Prezado(a) Sr(a). ${primeiroNome}` : "Prezado(a) Sr(a).", { espaco: 10 });
  escreve(
    "Tem esta por objetivo reiterar o interesse da MSB Medical System do Brasil na sua contratação como colaborador.",
    { espaco: 8 },
  );
  escreve("Nossa proposta compõe-se dos seguintes aspectos:", { espaco: 6 });

  const item = (rotulo: string, valor: string) => escreve(`${rotulo}: ${valor}`, { espaco: 2 });
  item("Cargo", convite.cargo ?? "");
  item("Local base de atuação", convite.localBase ?? "");
  item(
    "Data de Admissão",
    `${convite.dataAdmissao ? dataBr(convite.dataAdmissao) : ""} condicionado ao envio e conferência dos documentos.`,
  );
  item(
    "Salário fixo mensal",
    convite.salarioMensal !== null ? `${moeda(convite.salarioMensal)} (${reaisPorExtenso(convite.salarioMensal)})` : "",
  );
  item(
    "Transporte",
    "Subsidiado pela empresa em cartão de benefícios flexíveis, referente ao valor na localização onde reside (por mês).",
  );
  y -= 8;

  escreve(
    "Ressaltamos que a essa proposta tem prazo de validade de 03 dias para vossa aceitação, caso contrário perderá todos os seus efeitos, não subsistindo qualquer obrigatoriedade da empresa em seu cumprimento, nos termos do art. 427 do Código Civil.",
    { espaco: 8 },
  );
  escreve(
    "A admissão pela MSB somente será confirmada após o recebimento do resultado “apto” no Atestado de Saúde Ocupacional – exame médico admissional e conferência da documentação exigida.",
    { espaco: 60 },
  );

  const larguraLinha = 250;
  const xLinha = margem + (largura - larguraLinha) / 2;
  pagina.drawLine({ start: { x: xLinha, y }, end: { x: xLinha + larguraLinha, y }, thickness: 0.8, color: COR });
  y -= 15;
  const legenda = nomeCompleto || "Assinatura do(a) candidato(a)";
  pagina.drawText(legenda, {
    x: margem + (largura - normal.widthOfTextAtSize(legenda, 10.5)) / 2,
    y,
    size: 10.5,
    font: normal,
    color: COR,
  });

  return pdf.save();
}
