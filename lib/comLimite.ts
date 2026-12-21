/** Rejeita com o nome da etapa se ela não terminar a tempo (etapa que trava fica muda e pendura a requisição). */
export function comLimite<T>(p: Promise<T>, ms: number, etapa: string): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const limite = new Promise<never>((_, rej) => {
    t = setTimeout(() => rej(new Error(`Travou na etapa "${etapa}" (>${ms / 1000}s)`)), ms);
  });
  return Promise.race([p, limite]).finally(() => clearTimeout(t));
}
