import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Liberação do conteúdo interno do link de auto-cadastro. Sem estado no banco:
 * o token é `<exp>.<hmac>`, assinado com o segredo do portal e preso a UM
 * convite e a UMA finalidade, então não serve para outro convite nem para
 * trocar um token por outro.
 *
 *  - "link":   vai no e-mail de liberação (vale poucos minutos);
 *  - "acesso": fica no cookie do navegador depois de clicar no e-mail (vale
 *              até o convite expirar).
 */
export type FinalidadeLiberacao = "link" | "acesso";

export const VALIDADE_LINK_EMAIL_SEGUNDOS = 30 * 60;

function assinatura(finalidade: FinalidadeLiberacao, conviteId: number, exp: number, segredo: string): string {
  return createHmac("sha256", segredo).update(`${finalidade}:${conviteId}:${exp}`).digest("base64url");
}

export function criarTokenLiberacao(
  finalidade: FinalidadeLiberacao,
  conviteId: number,
  expiraEmSegundos: number,
  segredo: string,
): string {
  return `${expiraEmSegundos}.${assinatura(finalidade, conviteId, expiraEmSegundos, segredo)}`;
}

export function tokenLiberacaoValido(
  finalidade: FinalidadeLiberacao,
  conviteId: number,
  token: string | undefined | null,
  segredo: string,
  agoraSegundos = Math.floor(Date.now() / 1000),
): boolean {
  if (!token) return false;
  const [expTexto, recebida, resto] = token.split(".");
  if (!expTexto || !recebida || resto !== undefined) return false;
  const exp = Number(expTexto);
  if (!Number.isInteger(exp) || exp < agoraSegundos) return false;

  const esperada = Buffer.from(assinatura(finalidade, conviteId, exp, segredo));
  const informada = Buffer.from(recebida);
  return esperada.length === informada.length && timingSafeEqual(esperada, informada);
}

/** O e-mail digitado precisa ser o mesmo para o qual o RH gerou o link (sem diferenciar maiúsculas/espaços). */
export function emailConfereComConvite(digitado: string, emailDoConvite: string): boolean {
  return digitado.trim().toLowerCase() === emailDoConvite.trim().toLowerCase();
}
