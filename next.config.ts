import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * pdf-parse/pdfjs-dist carregam o worker do PDF.js por caminho de arquivo em
   * tempo de execução. Se o Next empacotar esses pacotes, o worker deixa de ser
   * encontrado ("Setting up fake worker failed"). Mantê-los externos faz o Node
   * resolvê-los direto de node_modules.
   */
  serverExternalPackages: ["pdf-parse", "pdfjs-dist", "@napi-rs/canvas", "tesseract.js", "tesseract.js-core"],
  /**
   * O PDF.js importa o worker dinamicamente (import(workerSrc)), então o
   * rastreamento de arquivos da Vercel não o enxerga e ele fica fora da função
   * serverless (/var/task): "Cannot find module .../pdf.worker.mjs". Inclui os
   * arquivos do worker explicitamente nas rotas que leem PDF.
   */
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
      "./node_modules/pdfjs-dist/build/pdf.worker.mjs",
      // OCR dos recibos escaneados: o worker do tesseract.js é um arquivo à parte (worker_threads) e o rastreio não enxerga o que ele importa.
      // Sem estes arquivos ele morre no início e a leitura fica muda. Fica no "/*" porque a chave da rota específica não pegava na Vercel.
      "./node_modules/tesseract.js/**/*",
      "./node_modules/tesseract.js-core/**/*",
      "./node_modules/@tesseract.js-data/eng/4.0.0_best_int/**/*",
      ...["bmp-js", "idb-keyval", "is-url", "node-fetch", "whatwg-url", "tr46", "webidl-conversions", "opencollective-postinstall", "regenerator-runtime", "wasm-feature-detect", "zlibjs"].map((p) => `./node_modules/${p}/**/*`),
    ],
    // OCR dos recibos escaneados: worker, núcleo WASM e o idioma carregados em tempo de execução.
    "/api/folha-breakdown/separar-recibos": [
      "./node_modules/tesseract.js/**/*",
      "./node_modules/tesseract.js-core/**/*",
      "./node_modules/@tesseract.js-data/eng/4.0.0_best_int/**/*",
    ],
  },
};

export default nextConfig;
