import "server-only";
import { getDb } from "./client";

/** Ids dos colaboradores que já têm foto, com a data da última troca (usada para invalidar o cache do navegador). */
export async function listarFotos(): Promise<Record<number, string>> {
  const db = await getDb();
  const r = await db.execute("SELECT colaborador_id, atualizado_em FROM colaborador_fotos");
  const saida: Record<number, string> = {};
  for (const l of r.rows as unknown as { colaborador_id: number; atualizado_em: string }[]) {
    saida[Number(l.colaborador_id)] = l.atualizado_em;
  }
  return saida;
}

export async function buscarCaminhoFoto(colaboradorId: number): Promise<string | null> {
  const db = await getDb();
  const r = await db.execute({ sql: "SELECT caminho FROM colaborador_fotos WHERE colaborador_id = ?", args: [colaboradorId] });
  const linha = r.rows[0] as unknown as { caminho: string } | undefined;
  return linha?.caminho ?? null;
}

export async function salvarFoto(colaboradorId: number, caminho: string): Promise<void> {
  const db = await getDb();
  await db.execute({
    sql: `INSERT INTO colaborador_fotos (colaborador_id, caminho, atualizado_em)
          VALUES (?, ?, to_char(now(), 'YYYY-MM-DD HH24:MI:SS'))
          ON CONFLICT (colaborador_id) DO UPDATE SET caminho = EXCLUDED.caminho, atualizado_em = EXCLUDED.atualizado_em`,
    args: [colaboradorId, caminho],
  });
}
