import { abreviarNome } from "@/lib/format";

/** Quem aparece no cartão. `fotoVersao` vazio = ainda sem foto (desenha as iniciais). */
export interface ItemCartao {
  id: number;
  nome: string;
  cargo: string | null;
  /** AAAA-MM-DD */
  dataNascimento: string | null;
  fotoVersao?: string;
}

/** Largura lógica do cartão; o canvas é desenhado em ESC× para sair nítido. */
export const LARGURA_CARTAO = 967;
const ESC = 2;
const POR_LINHA = 4;

const COR = {
  faixa: "#a9d4df",
  painel: "rgba(160,190,205,0.88)",
  caixa: "#e8edf1",
  nome: "#a9bccb",
  data: "#d4dde4",
  dataTexto: "#6b9db3",
  rodape: "#6499ac",
  texto: "#1f2a33",
};

function carregarImagem(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function iniciais(nome: string): string {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? (p[p.length - 1][0] ?? "") : "")).toUpperCase();
}

function diaEMes(d: string | null): string {
  return d && d.length >= 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "";
}

/** Logo do portal em branco (o arquivo é azul-petróleo sobre transparente e sumiria na faixa azul). */
function logoBranco(img: HTMLImageElement, largura: number): HTMLCanvasElement {
  const altura = (img.height / img.width) * largura;
  const c = document.createElement("canvas");
  c.width = Math.round(largura * ESC);
  c.height = Math.round(altura * ESC);
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, c.width, c.height);
  // O PNG não tem transparência (fundo branco opaco): a opacidade de cada pixel vem do quanto ele é
  // "tinta" (canal vermelho baixo = azul-petróleo), e a cor final é sempre branca.
  const dados = g.getImageData(0, 0, c.width, c.height);
  const px = dados.data;
  const TINTA = 110; // vermelho do azul-petróleo do logo
  for (let i = 0; i < px.length; i += 4) {
    const alfa = Math.min(1, Math.max(0, (255 - px[i]) / (255 - TINTA))) * (px[i + 3] / 255);
    px[i] = px[i + 1] = px[i + 2] = 255;
    px[i + 3] = Math.round(alfa * 255);
  }
  g.putImageData(dados, 0, 0);
  return c;
}

export async function gerarCartaoAniversario(mes: string, itensBrutos: ItemCartao[]): Promise<HTMLCanvasElement> {
  const itens = [...itensBrutos].sort((a, z) => diaEMes(a.dataNascimento).localeCompare(diaEMes(z.dataNascimento)) || a.nome.localeCompare(z.nome, "pt-BR"));

  // Mesma fonte do portal (Poppins, carregada pelo next/font) — vale também no arquivo baixado.
  const familia = getComputedStyle(document.body).fontFamily || "Arial, sans-serif";
  await Promise.all(["400", "500", "700"].map((p) => document.fonts.load(`${p} 16px ${familia}`).catch(() => [])));

  const [logo, ...fotos] = await Promise.all([
    carregarImagem("/logo-msb.png"),
    ...itens.map((i) => (i.fotoVersao ? carregarImagem(`/api/colaboradores/${i.id}/foto?v=${encodeURIComponent(i.fotoVersao)}`) : Promise.resolve(null))),
  ]);

  const linhas = Math.max(1, Math.ceil(itens.length / POR_LINHA));
  const H = 690 + (linhas - 1) * 300;
  const canvas = document.createElement("canvas");
  canvas.width = LARGURA_CARTAO * ESC;
  canvas.height = H * ESC;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(ESC, ESC);
  ctx.textBaseline = "middle";

  const fonte = (peso: number, tam: number) => `${peso} ${tam}px ${familia}`;
  const texto = (t: string, x: number, y: number, peso: number, tam: number, cor: string, alinhar: CanvasTextAlign, maxLarg?: number) => {
    let tamanho = tam;
    ctx.font = fonte(peso, tamanho);
    while (maxLarg && ctx.measureText(t).width > maxLarg && tamanho > 8) {
      tamanho -= 0.5;
      ctx.font = fonte(peso, tamanho);
    }
    ctx.fillStyle = cor;
    ctx.textAlign = alinhar;
    ctx.fillText(t, x, y);
  };

  // Fundo
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, LARGURA_CARTAO, H);

  // Linhas decorativas à direita (atrás de tudo)
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "rgba(120,180,200,0.35)";
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(850 + i * 5, 137);
    ctx.bezierCurveTo(930 + i * 4, 300, 740 - i * 9, 420, 900 + i * 3, H - 70);
    ctx.stroke();
  }

  // Faixa do título + painel do mês
  ctx.fillStyle = COR.faixa;
  ctx.fillRect(0, 3, LARGURA_CARTAO, 134);
  ctx.fillStyle = COR.painel;
  ctx.fillRect(16, 8, 200, 269);
  if (logo) ctx.drawImage(logoBranco(logo, 120), 40, 30, 120, (logo.height / logo.width) * 120);
  texto("Celebrando com você", 583, 75, 700, 42, "#fff", "center", 640);
  const nomeMes = mes.charAt(0).toUpperCase() + mes.slice(1).toLowerCase();
  texto(nomeMes, 22, 205, 700, 38, "#fff", "left", 188);

  // Caixa de mensagem
  ctx.fillStyle = COR.caixa;
  ctx.fillRect(297, 176, 504, 76);
  desenharCalendario(ctx, 320, 190, 50, 46);
  texto("Parabéns aos aniversariantes de", 598, 189, 400, 12.5, COR.texto, "center");
  texto(nomeMes, 598, 205, 700, 12.5, COR.texto, "center");
  texto("Desejamos um novo ano repleto de saúde, conquistas e aprendizados.", 598, 222, 400, 12.5, COR.texto, "center", 470);
  texto("É um prazer ter vocês fazendo parte do nosso time!", 598, 239, 400, 12.5, COR.texto, "center");

  // Cartões
  const LC = 202;
  const GAP = 40;
  itens.forEach((item, i) => {
    const linha = Math.floor(i / POR_LINHA);
    const naLinha = Math.min(POR_LINHA, itens.length - linha * POR_LINHA);
    const larguraLinha = naLinha * LC + (naLinha - 1) * GAP;
    const x = (LARGURA_CARTAO - larguraLinha) / 2 + (i % POR_LINHA) * (LC + GAP);
    const y = 299 + linha * 300;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, LC, 288, 14);
    ctx.clip();

    // foto (recorte "cover")
    const foto = fotos[i];
    if (foto) {
      const alvoL = LC;
      const alvoA = 199;
      const r = Math.max(alvoL / foto.width, alvoA / foto.height);
      const sw = alvoL / r;
      const sh = alvoA / r;
      ctx.drawImage(foto, (foto.width - sw) / 2, Math.max(0, (foto.height - sh) / 3), sw, sh, x, y, alvoL, alvoA);
    } else {
      ctx.fillStyle = "#cfdde5";
      ctx.fillRect(x, y, LC, 199);
      texto(iniciais(item.nome), x + LC / 2, y + 100, 700, 56, "#6b9db3", "center");
    }

    ctx.fillStyle = COR.nome;
    ctx.fillRect(x, y + 199, LC, 52);
    texto(abreviarNome(item.nome), x + LC / 2, y + 199 + 16, 700, 15.5, COR.texto, "center", LC - 16);
    texto(item.cargo ?? "", x + LC / 2, y + 199 + 38, 400, 15, COR.texto, "center", LC - 16);

    ctx.fillStyle = COR.data;
    ctx.fillRect(x, y + 251, LC, 37);
    texto(diaEMes(item.dataNascimento), x + LC / 2, y + 251 + 20, 700, 18, COR.dataTexto, "center");
    ctx.restore();
  });

  // Rodapé
  ctx.fillStyle = COR.rodape;
  ctx.fillRect(16, H - 57, 935, 47);
  texto("#DiaDeCelebrar#DiaEspecial#Parabéns#FelizAniversário#MaisUmAnoDeConquistas", 483, H - 33, 700, 14, "#fff", "center", 900);

  return canvas;
}

function desenharCalendario(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.strokeStyle = "#3a4650";
  ctx.fillStyle = "#3a4650";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x, y + 5, w, h - 5, 3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y + 15);
  ctx.lineTo(x + w, y + 15);
  ctx.stroke();
  for (const ax of [x + w * 0.28, x + w * 0.72]) {
    ctx.beginPath();
    ctx.moveTo(ax, y);
    ctx.lineTo(ax, y + 10);
    ctx.stroke();
  }
  const cel = 5;
  const gx = (w - 10 - cel * 5) / 4;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) ctx.fillRect(x + 5 + c * (cel + gx), y + 21 + r * 8, cel, 4.5);
  }
  ctx.restore();
}

export type FormatoCartao = "pdf" | "jpg" | "png";

function paraBlob(canvas: HTMLCanvasElement, tipo: string, qualidade?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao gerar a imagem."))), tipo, qualidade));
}

/** PDF de uma página com o cartão inteiro (JPEG embutido) — sem depender de biblioteca. */
function montarPdf(jpeg: Uint8Array, pxL: number, pxA: number): Blob {
  const enc = new TextEncoder();
  const partes: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const add = (b: string | Uint8Array) => {
    const u = typeof b === "string" ? enc.encode(b) : b;
    partes.push(u);
    pos += u.length;
  };
  const W = 842; // A4 paisagem em pontos
  const Hp = Math.round((pxA / pxL) * W);
  const conteudo = `q ${W} 0 0 ${Hp} 0 0 cm /Im0 Do Q`;

  add("%PDF-1.4\n");
  offsets[1] = pos;
  add("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  offsets[2] = pos;
  add("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  offsets[3] = pos;
  add(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${Hp}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
  offsets[4] = pos;
  add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxL} /Height ${pxA} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  add(jpeg);
  add("\nendstream\nendobj\n");
  offsets[5] = pos;
  add(`5 0 obj\n<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream\nendobj\n`);
  const xref = pos;
  add("xref\n0 6\n0000000000 65535 f \n");
  for (let n = 1; n <= 5; n++) add(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
  add(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(partes as BlobPart[], { type: "application/pdf" });
}

export async function baixarCartao(canvas: HTMLCanvasElement, formato: FormatoCartao, nomeBase: string): Promise<void> {
  let blob: Blob;
  if (formato === "png") blob = await paraBlob(canvas, "image/png");
  else {
    const jpg = await paraBlob(canvas, "image/jpeg", 0.95);
    blob = formato === "jpg" ? jpg : montarPdf(new Uint8Array(await jpg.arrayBuffer()), canvas.width, canvas.height);
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${nomeBase}.${formato}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
