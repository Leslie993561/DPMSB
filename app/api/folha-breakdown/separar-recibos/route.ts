import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { carregarPdfParse } from "@/lib/parsing/carregarPdfParse";
import { obterSessaoAtual } from "@/lib/auth/sessao";
import { veEmpresaInteira } from "@/lib/acesso/equipeGestor";
import { listarColaboradores } from "@/lib/db/colaboradores";
import { comLimite } from "@/lib/comLimite";
import { lerNomesPorOcr } from "@/lib/ocr/nomesRecibos";
import { nomeMaisParecido } from "@/lib/folha/nomeAproximado";

export const runtime = "nodejs";
// O OCR de PDF escaneado leva ~1s por página.
export const maxDuration = 60;

const TAMANHO_MAX = 50 * 1024 * 1024;

function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function nomeParaArquivo(s: string): string {
  return s.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Recebe o PDF do Recibo de Pagamento (um holerite por página), identifica o
 * colaborador de cada página e devolve um ZIP com um PDF por pessoa, nomeado
 * "CPF_NOME - Recibo de Pagamento.pdf" (CPF só com números).
 */
export async function POST(request: Request) {
  try {
    return await separar(request);
  } catch (e) {
    console.error("separar-recibos: falha", e);
    const detalhe = e instanceof Error ? e.message.slice(0, 300) : String(e).slice(0, 300);
    return Response.json({ erro: `Falha ao separar o PDF: ${detalhe}` }, { status: 500 });
  }
}

async function separar(request: Request): Promise<Response> {
  const sessao = await comLimite(obterSessaoAtual(), 10000, "verificar sessão");
  if (!sessao) return Response.json({ erro: "Sem permissão." }, { status: 403 });
  if (!(await comLimite(veEmpresaInteira(), 10000, "verificar permissão"))) return Response.json({ erro: "Sem permissão." }, { status: 403 });

  const form = await request.formData();
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File)) return Response.json({ erro: "Envie o PDF." }, { status: 400 });
  if (arquivo.type !== "application/pdf") return Response.json({ erro: "Só é permitido PDF." }, { status: 400 });
  if (arquivo.size > TAMANHO_MAX) return Response.json({ erro: "O PDF não pode passar de 50MB." }, { status: 400 });

  // "pagamento" (padrão) ou "ferias": muda só como o nome é lido na página e o sufixo do arquivo.
  const ehFerias = form.get("tipo") === "ferias";
  const sufixo = ehFerias ? "Recibo de Férias" : "Recibo de Pagamento";

  const bytes = new Uint8Array(await arquivo.arrayBuffer());

  const { PDFParse } = await comLimite(carregarPdfParse(), 10000, "carregar leitor de PDF");
  const parser = new PDFParse({ data: bytes.slice() });
  let paginas: string[];
  try {
    const r = await comLimite(parser.getText(), 15000, "ler texto do PDF");
    paginas = (r.pages ?? []).map((p: { text: string }) => p.text ?? "");
  } finally {
    await comLimite(parser.destroy(), 5000, "fechar leitor de PDF").catch(() => {});
  }
  if (!ehFerias && paginas.join("").trim().length < 20) {
    return Response.json({ erro: "Este PDF não tem camada de texto (parece digitalizado) — não dá para ler automaticamente." }, { status: 422 });
  }

  const colaboradores = (await comLimite(listarColaboradores(), 15000, "consultar colaboradores")).map((c) => ({
    nome: c.nome,
    chave: normalizar(c.nome),
    cpf: (c.cpf ?? "").replace(/\D/g, ""),
  }));
  const porNome = new Map<string, (typeof colaboradores)[number][]>();
  for (const c of colaboradores) porNome.set(c.chave, [...(porNome.get(c.chave) ?? []), c]);

  // Recibo de férias escaneado (imagem, sem texto): lê o nome por OCR e casa com o cadastro.
  const ocr = new Map<number, string>();
  if (ehFerias) {
    const semTexto = paginas.map((t, i) => (t.trim().length < 20 ? i : -1)).filter((i) => i >= 0);
    try {
      for (const [i, nome] of await lerNomesPorOcr(bytes, semTexto)) ocr.set(i, nome);
    } catch (e) {
      console.error("separar-recibos: OCR falhou", e);
      const motivo = e instanceof Error ? e.message.slice(0, 200) : "erro desconhecido";
      return Response.json({ erro: `Não foi possível ler o PDF escaneado (${motivo}).` }, { status: 422 });
    }
  }

  // Grupo = páginas consecutivas da mesma pessoa (ex.: reprocessamento no meio do mês).
  const grupos: { chave: string; nomeLido: string; paginas: number[] }[] = [];
  const naoLidas: number[] = [];

  paginas.forEach((texto, idx) => {
    const linhas = texto.split("\n").map((l) => l.trim()).filter(Boolean);
    let nomeLido: string | null = null;
    if (ehFerias && ocr.has(idx)) {
      const lido = ocr.get(idx)!;
      nomeLido = nomeMaisParecido(lido, colaboradores)?.nome ?? lido;
    } else if (ehFerias) {
      // No recibo de férias a ordem do texto é embaralhada: usa o colaborador cujo
      // nome aparece inteiro na página (o mais longo vence, p.ex. "ANA SILVA" x "MARIA ANA SILVA").
      const textoNorm = normalizar(texto);
      const achados = colaboradores
        .filter((c) => c.chave.length > 8 && textoNorm.includes(c.chave))
        .sort((a, b) => b.chave.length - a.chave.length);
      if (achados[0]) nomeLido = achados[0].nome;
      else {
        // Fora do cadastro: o nome do empregado (campo "Nome do empregado") se repete na
        // página como linha só de letras; pega o que mais aparece, ignorando empresa/rótulos.
        const cont = new Map<string, number>();
        for (const l of linhas) {
          if (/^[A-ZÀ-Ú][A-ZÀ-Ú ]+$/.test(l) && l.includes(" ") && !/MSB|LTDA|RECIBO|AVISO|FÉRIAS|FERIAS|NOTIFICA|PER[IÍ]ODO|BASE|PROVENTOS|TOTAL|CIENTE|LAURO/.test(l))
            cont.set(l, (cont.get(l) ?? 0) + 1);
        }
        const melhor = [...cont.entries()].filter(([, n]) => n >= 2).sort((x, y) => y[1] - x[1])[0];
        if (melhor) nomeLido = melhor[0];
      }
    }
    for (let i = 0; !ehFerias && i < linhas.length; i++) {
      if (linhas[i] === "Código" && /^\d+$/.test(linhas[i - 1] ?? "") && linhas[i + 1]) {
        nomeLido = linhas[i + 1];
        break;
      }
    }
    if (!nomeLido && !ehFerias) {
      // Plano B: algum colaborador cujo nome aparece inteiro na página.
      const textoNorm = normalizar(texto);
      const achados = colaboradores.filter((c) => c.chave.length > 8 && textoNorm.includes(c.chave));
      if (achados.length === 1) nomeLido = achados[0].nome;
    }
    if (!nomeLido) {
      naoLidas.push(idx);
      return;
    }
    const chave = normalizar(nomeLido);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.chave === chave && ultimo.paginas[ultimo.paginas.length - 1] === idx - 1) ultimo.paginas.push(idx);
    else grupos.push({ chave, nomeLido, paginas: [idx] });
  });

  const origem = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const zip = new JSZip();
  const usados = new Set<string>();
  const semCpf: string[] = [];

  const unico = (base: string) => {
    let nome = `${base}.pdf`;
    let n = 2;
    while (usados.has(nome.toLowerCase())) nome = `${base} (${n++}).pdf`;
    usados.add(nome.toLowerCase());
    return nome;
  };

  const gerar = async (indices: number[]) => {
    const doc = await PDFDocument.create();
    const copiadas = await doc.copyPages(origem, indices);
    copiadas.forEach((p) => doc.addPage(p));
    return doc.save();
  };

  let gerados = 0;
  for (const g of grupos) {
    const candidatos = porNome.get(g.chave) ?? [];
    const cpf = candidatos.length === 1 ? candidatos[0].cpf : "";
    const nomeFinal = nomeParaArquivo(candidatos[0]?.nome ?? g.nomeLido);
    if (!cpf) semCpf.push(g.nomeLido);
    const base = `${cpf || "SEM CPF"}_${nomeFinal} - ${sufixo}`;
    zip.file(unico(base), await gerar(g.paginas));
    gerados++;
  }
  for (const idx of naoLidas) {
    zip.file(unico(`NAO IDENTIFICADO_pagina ${idx + 1}`), await gerar([idx]));
  }

  const conteudo = await zip.generateAsync({ type: "uint8array" });
  const resumo = encodeURIComponent(JSON.stringify({ gerados, semCpf, naoIdentificadas: naoLidas.map((i) => i + 1), paginas: paginas.length }));
  return new Response(conteudo as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="recibos-separados.zip"',
      "X-Resumo": resumo,
    },
  });
}
