import "server-only";
import path from "node:path";
import { carregarPdfjs } from "@/lib/parsing/carregarPdfParse";

/**
 * Lê, por OCR, o nome do campo "Nome do empregado" de cada página indicada de um
 * PDF escaneado (recibo/aviso de férias). Só recorta a faixa do nome, em alta
 * resolução, e lê como uma linha — rápido (<1s por página) e bem mais preciso que
 * ler a página inteira. O resultado pode ter letras trocadas: quem chama deve
 * casar com o cadastro por semelhança.
 */
/** Rejeita com o nome da etapa se ela não terminar a tempo (worker que não sobe fica mudo e pendura a requisição). */
function comLimite<T>(p: Promise<T>, ms: number, etapa: string): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const limite = new Promise<never>((_, rej) => {
    t = setTimeout(() => rej(new Error(`OCR travou na etapa "${etapa}" (>${ms / 1000}s)`)), ms);
  });
  return Promise.race([p, limite]).finally(() => clearTimeout(t));
}

export async function lerNomesPorOcr(bytes: Uint8Array, paginas: number[]): Promise<Map<number, string>> {
  const resultado = new Map<number, string>();
  if (paginas.length === 0) return resultado;

  const { createCanvas } = await import("@napi-rs/canvas");
  const { createWorker, PSM } = await import("tesseract.js");
  const pdfjs = await carregarPdfjs();
  const doc = await comLimite(pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise, 15000, "abrir PDF");

  const worker = await comLimite(createWorker("eng", 1, {
    errorHandler: (e: unknown) => console.error("ocr worker erro", e),
    langPath: path.join(process.cwd(), "node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int"),
    gzip: true,
    cacheMethod: "none",
  }), 20000, "iniciar OCR");
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
      tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ ",
    });
    for (const idx of paginas) {
      const page = await comLimite(doc.getPage(idx + 1), 10000, "ler página");
      const vp = page.getViewport({ scale: 3 });
      const canvas = createCanvas(vp.width, vp.height);
      await comLimite(page.render({ canvasContext: canvas.getContext("2d") as unknown as CanvasRenderingContext2D, viewport: vp, canvas: canvas as unknown as HTMLCanvasElement }).promise, 15000, "desenhar página");
      const y0 = Math.round(vp.height * 0.1);
      const h = Math.round(vp.height * 0.03);
      const w = Math.round(vp.width * 0.68);
      const faixa = createCanvas(w, h);
      faixa.getContext("2d").drawImage(canvas, 0, y0, w, h, 0, 0, w, h);
      const { data } = await comLimite(worker.recognize(faixa.toBuffer("image/png")), 15000, "reconhecer texto");
      const texto = data.text.replace(/\s+/g, " ").trim();
      if (texto) resultado.set(idx, texto);
    }
  } finally {
    await comLimite(worker.terminate(), 5000, "encerrar OCR").catch(() => {});
    await doc.destroy();
  }
  return resultado;
}
