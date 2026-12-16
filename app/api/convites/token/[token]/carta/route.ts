import { exigirLiberacao } from "@/lib/convite/liberacao";
import { gerarCartaProposta } from "@/lib/convite/cartaProposta";
import {
  buscarConvitePorToken,
  conviteTemCarta,
  convitePodeAbrir,
  marcarCartaBaixada,
} from "@/lib/db/convites";

export const runtime = "nodejs";

const ERRO_INVALIDO = { erro: "Link inválido, expirado ou já usado." };

/** Rota pública (o token é a credencial), como as demais de /api/convites/token. */
async function conviteDaRequisicao(token: string) {
  const convite = await buscarConvitePorToken(token);
  if (!convite || !convitePodeAbrir(convite) || !conviteTemCarta(convite)) {
    return { resposta: Response.json(ERRO_INVALIDO, { status: 404 }) };
  }
  const bloqueio = await exigirLiberacao(convite);
  if (bloqueio) return { resposta: bloqueio };
  return { convite };
}

/** Baixa a carta proposta em PDF. */
export async function GET(_request: Request, ctx: RouteContext<"/api/convites/token/[token]/carta">) {
  const { token } = await ctx.params;
  const { convite, resposta } = await conviteDaRequisicao(token);
  if (!convite) return resposta;

  const pdf = await gerarCartaProposta(convite);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="Carta-Proposta-MSB.pdf"',
      "Cache-Control": "no-store",
    },
  });
}

/** "Já baixei, continuar": fecha a 1ª etapa e libera o preenchimento dos dados. */
export async function POST(_request: Request, ctx: RouteContext<"/api/convites/token/[token]/carta">) {
  const { token } = await ctx.params;
  const { convite, resposta } = await conviteDaRequisicao(token);
  if (!convite) return resposta;

  await marcarCartaBaixada(convite.id);
  return Response.json({ ok: true });
}
