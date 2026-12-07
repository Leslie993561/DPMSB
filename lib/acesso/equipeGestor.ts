import "server-only";
import { obterSessaoAtual } from "@/lib/auth/sessao";
import { listarColaboradores } from "@/lib/db/colaboradores";
import { editaColaboradores } from "@/lib/auth/perfil";
import { idsDaEquipe } from "@/lib/db/acessoGestores";

/**
 * `null` = sem restrição (administrador — vê todo mundo). Um `Set` = só esses
 * `colaboradores.id` — a própria equipe de um gestor no Quadro de
 * Colaboradores. Conjunto vazio (nunca `null`) quando não dá pra saber quem é
 * o gestor, pra falhar fechado em vez de mostrar tudo por engano.
 */
export async function escopoColaboradoresDoGestor(): Promise<Set<number> | null> {
  const sessao = await obterSessaoAtual();
  if (!sessao) return new Set();
  if (editaColaboradores(sessao)) return null;
  if (!sessao.colaboradorId) return new Set();

  const todos = await listarColaboradores();
  return idsDaEquipe(sessao.colaboradorId, todos);
}

/** Atalho pras rotas de UM colaborador específico (`/api/colaboradores/[id]/...`): admin sempre pode, gestor só na própria equipe. */
export async function dentroDoEscopo(colaboradorId: number): Promise<boolean> {
  const escopo = await escopoColaboradoresDoGestor();
  return escopo === null || escopo.has(colaboradorId);
}

/**
 * Mantém só os itens de colaboradores da equipe do gestor logado. Administrador
 * e gestor-editor do RH (escopo `null`) veem tudo; gestor comum só a própria
 * liderança.
 */
export async function filtrarPorEquipe<T>(itens: T[], idDe: (item: T) => number): Promise<T[]> {
  const escopo = await escopoColaboradoresDoGestor();
  return escopo === null ? itens : itens.filter((i) => escopo.has(idDe(i)));
}

/**
 * Escopo do Planejamento de Férias: a equipe do gestor MAIS ele mesmo — o
 * gestor se autoagenda, então precisa ver a própria programação. `null` = sem restrição.
 */
export async function escopoFeriasDoGestor(): Promise<Set<number> | null> {
  const escopo = await escopoColaboradoresDoGestor();
  if (escopo === null) return null;
  const sessao = await obterSessaoAtual();
  return sessao?.colaboradorId ? new Set([...escopo, sessao.colaboradorId]) : escopo;
}

/**
 * Quem pode lançar/programar férias de um colaborador: RH (administrador ou
 * gestor-editor) lança de qualquer um; gestor comum lança da própria equipe e do próprio período.
 */
export async function podeLancarFeriasDe(colaboradorId: number): Promise<boolean> {
  const escopo = await escopoFeriasDoGestor();
  return escopo === null || escopo.has(colaboradorId);
}

/** Como `filtrarPorEquipe`, mas no escopo de Férias: equipe do gestor MAIS ele mesmo. */
export async function filtrarPorEquipeFerias<T>(itens: T[], idDe: (item: T) => number): Promise<T[]> {
  const escopo = await escopoFeriasDoGestor();
  return escopo === null ? itens : itens.filter((i) => escopo.has(idDe(i)));
}

/**
 * Pode mexer num lançamento existente (baixa, cancelar, reverter)? Admin e
 * gestor-editor do RH sempre; gestor comum só se o dono for da equipe dele ou ele mesmo.
 * Lançamento inexistente passa: a própria operação responde com o erro de "não encontrado".
 */
export async function podeMexerNoLancamento(
  lancamentoId: number,
  donoDoLancamento: (id: number) => Promise<{ colaboradorId: number } | null>,
): Promise<boolean> {
  const escopo = await escopoFeriasDoGestor();
  if (escopo === null) return true;
  const dono = await donoDoLancamento(lancamentoId);
  return dono === null || escopo.has(dono.colaboradorId);
}

/** true = vê a empresa inteira (administrador ou gestor-editor do RH); false = só a própria equipe. */
export async function veEmpresaInteira(): Promise<boolean> {
  return (await escopoColaboradoresDoGestor()) === null;
}
