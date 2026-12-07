import { z } from "zod";
import { buscarConvitePorToken, convitePodeAbrir } from "@/lib/db/convites";
import { emailConfigurado, enviarEmail } from "@/lib/email";
import { tokenParaEmail } from "@/lib/convite/liberacao";
import { emailConfereComConvite } from "@/lib/convite/tokenLiberacao";

export const runtime = "nodejs";

const schema = z.object({ email: z.string().email("Informe um e-mail válido.") });

/** Um pedido por convite a cada 60 s: evita que quem tem o link encha a caixa do destinatário. */
const INTERVALO_MS = 60_000;
const ultimoPedido = new Map<number, number>();

function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * Passo 1 da liberação: a pessoa digita o e-mail. Se for o e-mail para o qual o RH gerou
 * o link, ele recebe uma mensagem com o botão de liberação. A resposta é sempre a mesma —
 * não revela se o e-mail digitado confere (quem só tem o link não descobre o e-mail certo).
 */
export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const convite = await buscarConvitePorToken(token);
  if (!convite || !convitePodeAbrir(convite)) {
    return Response.json({ erro: "Link inválido, expirado ou já usado." }, { status: 404 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ erro: parsed.error.issues[0]?.message ?? "E-mail inválido." }, { status: 400 });
  }
  // Sem e-mail configurado NÃO há liberação direta: isso anularia a verificação.
  if (!emailConfigurado()) {
    return Response.json(
      { erro: "O envio do e-mail de liberação ainda não está configurado no portal. Fale com o RH." },
      { status: 503 },
    );
  }

  const resposta = { ok: true };
  if (!emailConfereComConvite(parsed.data.email, convite.email)) return Response.json(resposta);

  const ultimo = ultimoPedido.get(convite.id) ?? 0;
  if (Date.now() - ultimo < INTERVALO_MS) {
    return Response.json({ erro: "Aguarde 1 minuto para pedir um novo e-mail." }, { status: 429 });
  }
  ultimoPedido.set(convite.id, Date.now());

  const origem = process.env.PORTAL_URL?.replace(/\/$/, "") ?? new URL(request.url).origin;
  const link = `${origem}/convite/${convite.token}?liberar=${tokenParaEmail(convite)}`;
  try {
    await enviarEmail({
      para: convite.email,
      assunto: "Libere seu link de cadastro — Portal Recursos Humanos MSB",
      texto: `Olá!\n\nPara abrir seu link de cadastro, confirme este e-mail pelo link abaixo (vale por 30 minutos):\n${link}\n\nSe não foi você quem pediu, ignore esta mensagem.\n\nRH · MSB`,
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2d3d;max-width:520px">
  <p>Olá!</p>
  <p>Para abrir seu link de cadastro no Portal Recursos Humanos, confirme este e-mail. O link vale por 30 minutos.</p>
  <p style="margin:24px 0"><a href="${escaparHtml(link)}" style="background:#56a4bb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Liberar meu cadastro</a></p>
  <p style="font-size:12px;color:#6b7c8f">Se não foi você quem pediu, ignore esta mensagem.</p>
  <p>RH · MSB</p>
</div>`,
    });
  } catch {
    ultimoPedido.delete(convite.id);
    return Response.json({ erro: "Não foi possível enviar o e-mail agora. Tente novamente." }, { status: 502 });
  }
  return Response.json(resposta);
}
