import "server-only";
import { cookies } from "next/headers";
import type { ConviteCadastro } from "@/lib/db/convites";
import { criarTokenLiberacao, tokenLiberacaoValido, VALIDADE_LINK_EMAIL_SEGUNDOS } from "./tokenLiberacao";

function segredo(): string {
  const valor = process.env.AUTH_SECRET;
  if (!valor) throw new Error("Defina AUTH_SECRET para habilitar a liberação dos links de cadastro.");
  return valor;
}

const nomeCookie = (conviteId: number) => `convite_acesso_${conviteId}`;
const agora = () => Math.floor(Date.now() / 1000);

/** Token que vai no e-mail de liberação (vale 30 min). */
export function tokenParaEmail(convite: ConviteCadastro): string {
  return criarTokenLiberacao("link", convite.id, agora() + VALIDADE_LINK_EMAIL_SEGUNDOS, segredo());
}

/**
 * Código embutido no e-mail que o próprio RH dispara pelo perfil: como só a pessoa
 * recebe a mensagem, o clique já libera o acesso (sem pedir o e-mail de novo).
 * Vale até o convite expirar.
 */
export function tokenParaEnvioDoRH(convite: ConviteCadastro): string {
  const exp = Math.floor(new Date(convite.expiraEm).getTime() / 1000);
  return criarTokenLiberacao("link", convite.id, exp, segredo());
}

export function linkDoEmailValido(convite: ConviteCadastro, token: string): boolean {
  return tokenLiberacaoValido("link", convite.id, token, segredo());
}

/** Depois de clicar no e-mail: este navegador passa a abrir o conteúdo do link até o convite expirar. */
export async function concederAcesso(convite: ConviteCadastro): Promise<void> {
  const exp = Math.floor(new Date(convite.expiraEm).getTime() / 1000);
  const store = await cookies();
  store.set(nomeCookie(convite.id), criarTokenLiberacao("acesso", convite.id, exp, segredo()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.max(exp - agora(), 1),
  });
}

export async function acessoLiberado(convite: ConviteCadastro): Promise<boolean> {
  const store = await cookies();
  return tokenLiberacaoValido("acesso", convite.id, store.get(nomeCookie(convite.id))?.value, segredo());
}

/** `null` = liberado, pode seguir. Senão devolve a resposta 401 que faz a tela pedir o e-mail. */
export async function exigirLiberacao(convite: ConviteCadastro): Promise<Response | null> {
  if (await acessoLiberado(convite)) return null;
  return Response.json({ erro: "Confirme seu e-mail para abrir este link.", requerLiberacao: true }, { status: 401 });
}
