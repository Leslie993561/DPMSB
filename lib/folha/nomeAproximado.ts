/** Remove acentos, deixa só A-Z e espaços simples, em caixa alta. */
export function normalizarNome(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function distancia(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/** 1 = idêntico; 0 = nada a ver. */
export function similaridade(a: string, b: string): number {
  const x = normalizarNome(a);
  const y = normalizarNome(b);
  if (!x || !y) return 0;
  return 1 - distancia(x, y) / Math.max(x.length, y.length);
}

/**
 * Casa um nome lido por OCR (com letras trocadas) com o cadastro. Só devolve
 * quando o melhor candidato é claramente melhor que o segundo — na dúvida,
 * devolve null e a página fica como "SEM CPF" em vez de ir para a pessoa errada.
 */
export function nomeMaisParecido<T extends { nome: string }>(lido: string, candidatos: T[], minimo = 0.78, folga = 0.04): T | null {
  const pontuados = candidatos
    .map((c) => ({ c, s: similaridade(lido, c.nome) }))
    .sort((p, q) => q.s - p.s);
  const [melhor, segundo] = pontuados;
  if (!melhor || melhor.s < minimo) return null;
  if (segundo && melhor.s - segundo.s < folga) return null;
  return melhor.c;
}
