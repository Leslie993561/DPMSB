import { exigirLiberacao } from "@/lib/convite/liberacao";
import { z } from "zod";
import { buscarColaborador, atualizarColaborador, criarColaborador } from "@/lib/db/colaboradores";
import { substituirDependentes } from "@/lib/db/colaboradorDependentes";
import {
  buscarConvitePorToken,
  convitePodeAbrir,
  convitePodeSubmeter,
  conviteTemCarta,
  type ConviteCadastro,
  marcarConviteAberto,
  marcarDadosEnviados,
  vincularConviteAoColaborador,
} from "@/lib/db/convites";
import { buscarEstrangeiro, listarDocumentosEnviados } from "@/lib/db/conviteDocumentos";

export const runtime = "nodejs";

const ERRO_INVALIDO = { erro: "Link inválido, expirado ou já usado." };

/** Formulário em branco para o convite de pré-cadastro (colaborador ainda não existe). */
const DADOS_VAZIOS = {
  vinculo: null,
  cpf: null,
  pis: null,
  dataNascimento: null,
  cidadeNascimento: null,
  ufNascimento: null,
  nomePai: null,
  nomeMae: null,
  telefone: null,
  sexo: null,
  emailPessoal: null,
  banco: null,
  agencia: null,
  conta: null,
  cep: null,
  estado: null,
  cidade: null,
  bairro: null,
  rua: null,
  numero: null,
  conjugeNome: null,
  conjugeCpf: null,
  conjugeNascimento: null,
  conjugeSexo: null,
  rg: null,
  rgEmissao: null,
  cpfEmissao: null,
  pisEmissao: null,
  tituloEleitor: null,
  tituloEleitorZona: null,
  tituloEleitorSecao: null,
  tituloEleitorEmissao: null,
  ctpsNumero: null,
  ctpsSerie: null,
  ctpsUf: null,
  ctpsEmissao: null,
  cnhCategoria: null,
  cnhNumero: null,
  cnhValidade: null,
  cnhEmissao: null,
  possuiVeiculoProprio: null,
  reservistaSerie: null,
  reservistaEmissao: null,
  deficiente: null,
  deficienciaTipo: null,
  nacionalidadePai: null,
  nacionalidadeMae: null,
  escolaridade: null,
  tamanhoCamisa: null,
  tamanhoCalca: null,
  tamanhoSapato: null,
  contatoEmergencia1Nome: null,
  contatoEmergencia1Parentesco: null,
  contatoEmergencia2Nome: null,
  contatoEmergencia2Parentesco: null,
  contatoEmergencia1Telefone: null,
  contatoEmergencia2Telefone: null,
};

/** Resumo da carta proposta para a 1ª etapa da tela (nulo em convite sem carta). */
function resumoCarta(convite: ConviteCadastro) {
  if (!conviteTemCarta(convite)) return null;
  return {
    cargo: convite.cargo,
    setor: convite.setor,
    localBase: convite.localBase,
    dataAdmissao: convite.dataAdmissao,
    salarioMensal: convite.salarioMensal,
  };
}

/**
 * Rota pública de propósito — quem preenche não tem login no portal, o token
 * na URL é a própria credencial (como um link de redefinir senha). Por isso
 * fica de fora do gate de sessão do Proxy (ver proxy.ts).
 *
 * O link vale 72h e tem duas etapas (dados pessoais → documentos). Reabrir é
 * permitido até finalizar ou expirar; se os dados já foram enviados ao RH,
 * `etapa` volta "documentos" e a tela pula direto para os anexos.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/convites/token/[token]">) {
  const { token } = await ctx.params;
  const convite = await buscarConvitePorToken(token);
  if (!convite || !convitePodeAbrir(convite)) {
    return Response.json(ERRO_INVALIDO, { status: 404 });
  }

  const bloqueio = await exigirLiberacao(convite);
  if (bloqueio) return bloqueio;

  // Pré-cadastro: ainda não existe colaborador — devolve um formulário em branco (a pessoa preenche tudo, inclusive o nome).
  if (convite.colaboradorId === null) {
    await marcarConviteAberto(convite.id);
    return Response.json({
      nome: convite.nomeCandidato ?? "",
      novo: true,
      etapa: conviteTemCarta(convite) && !convite.cartaBaixadaEm ? "carta" : "dados",
      carta: resumoCarta(convite),
      expiraEm: convite.expiraEm,
      dados: DADOS_VAZIOS,
    });
  }

  const colaborador = await buscarColaborador(convite.colaboradorId);
  if (!colaborador) return Response.json(ERRO_INVALIDO, { status: 404 });

  await marcarConviteAberto(convite.id);

  const etapa = convite.dadosEnviadosEm
    ? "documentos"
    : conviteTemCarta(convite) && !convite.cartaBaixadaEm
      ? "carta"
      : "dados";
  return Response.json({
    carta: resumoCarta(convite),
    nome: colaborador.nome,
    novo: false,
    etapa,
    expiraEm: convite.expiraEm,
    documentos: etapa === "documentos" ? await listarDocumentosEnviados(colaborador.id) : [],
    estrangeiro: etapa === "documentos" ? await buscarEstrangeiro(colaborador.id) : null,
    dados: {
      vinculo: colaborador.vinculo,
      cpf: colaborador.cpf,
      pis: colaborador.pis,
      dataNascimento: colaborador.dataNascimento,
      cidadeNascimento: colaborador.cidadeNascimento,
      ufNascimento: colaborador.ufNascimento,
      nomePai: colaborador.nomePai,
      nomeMae: colaborador.nomeMae,
      telefone: colaborador.telefone,
      sexo: colaborador.sexo,
      emailPessoal: colaborador.emailPessoal,
      banco: colaborador.banco,
      agencia: colaborador.agencia,
      conta: colaborador.conta,
      cep: colaborador.cep,
      estado: colaborador.estado,
      cidade: colaborador.cidade,
      bairro: colaborador.bairro,
      rua: colaborador.rua,
      numero: colaborador.numero,
      conjugeNome: colaborador.conjugeNome,
      conjugeCpf: colaborador.conjugeCpf,
      conjugeNascimento: colaborador.conjugeNascimento,
      conjugeSexo: colaborador.conjugeSexo,
      rg: colaborador.rg,
      rgEmissao: colaborador.rgEmissao,
      cpfEmissao: colaborador.cpfEmissao,
      pisEmissao: colaborador.pisEmissao,
      tituloEleitor: colaborador.tituloEleitor,
      tituloEleitorZona: colaborador.tituloEleitorZona,
      tituloEleitorSecao: colaborador.tituloEleitorSecao,
      tituloEleitorEmissao: colaborador.tituloEleitorEmissao,
      ctpsNumero: colaborador.ctpsNumero,
      ctpsSerie: colaborador.ctpsSerie,
      ctpsUf: colaborador.ctpsUf,
      ctpsEmissao: colaborador.ctpsEmissao,
      cnhCategoria: colaborador.cnhCategoria,
      cnhNumero: colaborador.cnhNumero,
      cnhValidade: colaborador.cnhValidade,
      cnhEmissao: colaborador.cnhEmissao,
      possuiVeiculoProprio: colaborador.possuiVeiculoProprio,
      reservistaSerie: colaborador.reservistaSerie,
      reservistaEmissao: colaborador.reservistaEmissao,
      deficiente: colaborador.deficiente,
      deficienciaTipo: colaborador.deficienciaTipo,
      nacionalidadePai: colaborador.nacionalidadePai,
      nacionalidadeMae: colaborador.nacionalidadeMae,
      escolaridade: colaborador.escolaridade,
      tamanhoCamisa: colaborador.tamanhoCamisa,
      tamanhoCalca: colaborador.tamanhoCalca,
      tamanhoSapato: colaborador.tamanhoSapato,
      contatoEmergencia1Nome: colaborador.contatoEmergencia1Nome,
      contatoEmergencia1Parentesco: colaborador.contatoEmergencia1Parentesco,
      contatoEmergencia2Nome: colaborador.contatoEmergencia2Nome,
      contatoEmergencia2Parentesco: colaborador.contatoEmergencia2Parentesco,
      contatoEmergencia1Telefone: colaborador.contatoEmergencia1Telefone,
      contatoEmergencia2Telefone: colaborador.contatoEmergencia2Telefone,
    },
  });
}

const schemaDependente = z.object({
  nome: z.string().min(1),
  cpf: z.string().nullable().optional(),
  sexo: z.enum(["M", "F"]).nullable().optional(),
  dataNascimento: z.iso.date().nullable().optional(),
  certidaoLivro: z.string().nullable().optional(),
  certidaoFolha: z.string().nullable().optional(),
  certidaoMatricula: z.string().nullable().optional(),
  certidaoDataEmissao: z.iso.date().nullable().optional(),
});

/**
 * Só campos PESSOAIS — de propósito não tem salário, cargo, admissão nem
 * gestor aqui: quem preenche o próprio cadastro nunca decide isso.
 */
const schema = z.object({
  // Só CLT ou PJ: a pessoa escolhe no topo do link; os demais vínculos (estágio, jovem aprendiz) são do RH.
  vinculo: z.enum(["CLT", "PJ"]).optional(),
  // Só obrigatório (e só usado) quando o convite é de pré-cadastro (colaboradorId null).
  nome: z.string().trim().min(1).optional(),
  cpf: z.string().nullable().optional(),
  pis: z.string().nullable().optional(),
  dataNascimento: z.iso.date().nullable().optional(),
  cidadeNascimento: z.string().nullable().optional(),
  ufNascimento: z.string().nullable().optional(),
  nomePai: z.string().nullable().optional(),
  nomeMae: z.string().nullable().optional(),
  telefone: z.string().nullable().optional(),
  sexo: z.enum(["M", "F"]).nullable().optional(),
  emailPessoal: z.string().nullable().optional(),
  banco: z.string().nullable().optional(),
  agencia: z.string().nullable().optional(),
  conta: z.string().nullable().optional(),
  cep: z.string().nullable().optional(),
  estado: z.string().nullable().optional(),
  cidade: z.string().nullable().optional(),
  bairro: z.string().nullable().optional(),
  rua: z.string().nullable().optional(),
  numero: z.string().nullable().optional(),
  conjugeNome: z.string().nullable().optional(),
  conjugeCpf: z.string().nullable().optional(),
  conjugeNascimento: z.iso.date().nullable().optional(),
  conjugeSexo: z.enum(["M", "F"]).nullable().optional(),
  rg: z.string().nullable().optional(),
  rgEmissao: z.iso.date().nullable().optional(),
  cpfEmissao: z.iso.date().nullable().optional(),
  pisEmissao: z.iso.date().nullable().optional(),
  tituloEleitor: z.string().nullable().optional(),
  tituloEleitorZona: z.string().nullable().optional(),
  tituloEleitorSecao: z.string().nullable().optional(),
  tituloEleitorEmissao: z.iso.date().nullable().optional(),
  ctpsNumero: z.string().nullable().optional(),
  ctpsSerie: z.string().nullable().optional(),
  ctpsUf: z.string().nullable().optional(),
  ctpsEmissao: z.iso.date().nullable().optional(),
  cnhCategoria: z.string().nullable().optional(),
  cnhNumero: z.string().nullable().optional(),
  cnhValidade: z.iso.date().nullable().optional(),
  cnhEmissao: z.iso.date().nullable().optional(),
  possuiVeiculoProprio: z.enum(["sim", "nao"]).nullable().optional(),
  reservistaSerie: z.string().nullable().optional(),
  reservistaEmissao: z.iso.date().nullable().optional(),
  deficiente: z.enum(["sim", "nao"]).nullable().optional(),
  deficienciaTipo: z.string().nullable().optional(),
  nacionalidadePai: z.string().nullable().optional(),
  nacionalidadeMae: z.string().nullable().optional(),
  escolaridade: z.string().nullable().optional(),
  tamanhoCamisa: z.string().nullable().optional(),
  tamanhoCalca: z.string().nullable().optional(),
  tamanhoSapato: z.string().nullable().optional(),
  contatoEmergencia1Nome: z.string().nullable().optional(),
  contatoEmergencia1Parentesco: z.string().nullable().optional(),
  contatoEmergencia2Nome: z.string().nullable().optional(),
  contatoEmergencia2Parentesco: z.string().nullable().optional(),
  contatoEmergencia1Telefone: z.string().nullable().optional(),
  contatoEmergencia2Telefone: z.string().nullable().optional(),
  dependentesLista: z.array(schemaDependente).optional(),
});

export async function PATCH(request: Request, ctx: RouteContext<"/api/convites/token/[token]">) {
  const { token } = await ctx.params;
  const convite = await buscarConvitePorToken(token);
  if (!convite || !convitePodeSubmeter(convite)) {
    return Response.json(ERRO_INVALIDO, { status: 404 });
  }

  const bloqueio = await exigirLiberacao(convite);
  if (bloqueio) return bloqueio;

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ erro: "Dados inválidos", detalhes: parsed.error.issues }, { status: 400 });
  }

  const { dependentesLista, nome, ...dadosPessoais } = parsed.data;

  let colaboradorId = convite.colaboradorId;
  if (colaboradorId === null) {
    // Pré-cadastro: ninguém existia ainda — cria o colaborador com o que a
    // própria pessoa preencheu. Cargo, salário, admissão e gestor ficam de
    // fora de propósito (mesma regra do resto deste arquivo): quem se
    // autocadastra nunca decide isso, o RH completa depois no Quadro.
    if (!nome) {
      return Response.json({ erro: "Informe seu nome completo." }, { status: 400 });
    }
    const hoje = new Date().toISOString().slice(0, 10);
    // Cargo, setor, admissão e salário vêm da carta proposta que o RH preencheu ao gerar o link — nunca da pessoa.
    const novo = await criarColaborador({
      nome,
      dataAdmissao: convite.dataAdmissao ?? hoje,
      salarioBase: convite.salarioMensal ?? 0,
      cargo: convite.cargo ?? undefined,
      departamento: convite.setor ?? undefined,
      emailPessoal: dadosPessoais.emailPessoal ?? convite.email,
      ...dadosPessoais,
    });
    colaboradorId = novo.id;
    await vincularConviteAoColaborador(convite.id, novo.id);
  } else {
    await atualizarColaborador(colaboradorId, dadosPessoais);
  }

  if (dependentesLista) {
    await substituirDependentes(colaboradorId, dependentesLista);
    await atualizarColaborador(colaboradorId, { dependentes: dependentesLista.length });
  }
  // Não marca "usado": a 2ª etapa (documentos) ainda precisa do link. O cadastro
  // já está gravado e o RH já vê a pessoa — finalizar é em /finalizar.
  await marcarDadosEnviados(convite.id);

  return Response.json({ ok: true });
}
