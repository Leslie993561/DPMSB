import "server-only";
import sharp from "sharp";
import { getDb } from "./client";

/** Lado maior da foto guardada — de sobra para o cartão da galeria e para comunicados. */
const LADO_MAX = 640;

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

export async function buscarFoto(colaboradorId: number): Promise<{ dados: Buffer; tipo: string } | null> {
  const db = await getDb();
  const r = await db.execute({
    sql: "SELECT dados, tipo FROM colaborador_fotos WHERE colaborador_id = ? AND dados IS NOT NULL",
    args: [colaboradorId],
  });
  const linha = r.rows[0] as unknown as { dados: Buffer; tipo: string | null } | undefined;
  return linha ? { dados: linha.dados, tipo: linha.tipo ?? "image/jpeg" } : null;
}

/** Converte qualquer imagem (PNG, WebP, JPG...) em JPEG reduzido, já corrigindo a rotação do celular. */
export async function converterFoto(bytes: Buffer): Promise<Buffer> {
  return sharp(bytes)
    .rotate()
    .resize(LADO_MAX, LADO_MAX, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

/** Recebe os bytes originais, converte e grava (troca a foto anterior, se houver). */
export async function salvarFoto(colaboradorId: number, bytesOriginais: Buffer): Promise<void> {
  const jpeg = await converterFoto(bytesOriginais);
  const db = await getDb();
  await db.execute({
    sql: `INSERT INTO colaborador_fotos (colaborador_id, dados, tipo, atualizado_em)
          VALUES (?, ?, 'image/jpeg', to_char(now(), 'YYYY-MM-DD HH24:MI:SS'))
          ON CONFLICT (colaborador_id) DO UPDATE
            SET dados = EXCLUDED.dados, tipo = EXCLUDED.tipo, caminho = NULL, atualizado_em = EXCLUDED.atualizado_em`,
    args: [colaboradorId, jpeg],
  });
}
