import { z } from "zod";
import { buscarConvitePorToken, convitePodeAbrir } from "@/lib/db/convites";
import { concederAcesso, linkDoEmailValido } from "@/lib/convite/liberacao";

export const runtime = "nodejs";

const schema = z.object({ liberar: z.string().min(10).max(300) });

/**
 * Passo 2: o clique no e-mail abre a página do link com `?liberar=…`; a tela chama esta
 * rota (POST, para scanners de e-mail que abrem links não "gastarem" a liberação) e o
 * navegador ganha o cookie que abre o conteúdo.
 */
export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const convite = await buscarConvitePorToken(token);
  if (!convite || !convitePodeAbrir(convite)) {
    return Response.json({ erro: "Link inválido, expirado ou já usado." }, { status: 404 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !linkDoEmailValido(convite, parsed.data.liberar)) {
    return Response.json({ erro: "Link de liberação inválido ou expirado. Peça um novo." }, { status: 400 });
  }

  await concederAcesso(convite);
  return Response.json({ ok: true });
}
