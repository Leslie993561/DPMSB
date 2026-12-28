import { z } from "zod";
import { atualizarColaborador, criarColaborador, listarColaboradores, paraColaboradorProfissional } from "@/lib/db/colaboradores";
import { substituirDependentes } from "@/lib/db/colaboradorDependentes";
import { escopoColaboradoresDoGestor } from "@/lib/acesso/equipeGestor";
import { editaColaboradores } from "@/lib/auth/perfil";
import { obterSessaoAtual } from "@/lib/auth/sessao";

export const runtime = "nodejs";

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

const schema = z.object({
  nome: z.string().min(1),
  dataAdmissao: z.iso.date(),
  salarioBase: z.coerce.number().positive(),
  cpf: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  cargo: z.string().nullable().optional(),
  departamento: z.string().nullable().optional(),
  gestorId: z.coerce.number().int().positive().nullable().optional(),
  cidade: z.string().nullable().optional(),
  vinculo: z.enum(["CLT", "CLT-bio", "PJ", "EST", "JÁ"]).nullable().optional(),
  alimentacaoValor: z.coerce.number().min(0).nullable().optional(),
  odontologicoValor: z.coerce.number().min(0).nullable().optional(),
  auxilioEducacaoValor: z.coerce.number().min(0).nullable().optional(),
  dataNascimento: z.iso.date().nullable().optional(),
  cbo: z.string().nullable().optional(),
  matricula: z.string().nullable().optional(),
  contatoEmergencia1Nome: z.string().nullable().optional(),
  contatoEmergencia1Parentesco: z.string().nullable().optional(),
  contatoEmergencia2Nome: z.string().nullable().optional(),
  contatoEmergencia2Parentesco: z.string().nullable().optional(),
  contatoEmergencia1Telefone: z.string().nullable().optional(),
  contatoEmergencia2Telefone: z.string().nullable().optional(),
  pjCnpj: z.string().nullable().optional(),
  pjNomeEmpresarial: z.string().nullable().optional(),
  pjTitulo: z.string().nullable().optional(),
  pjCodigoAtividade: z.string().nullable().optional(),
  pjDescricaoAtividade: z.string().nullable().optional(),
  pjDataInscricao: z.string().nullable().optional(),
  agencia: z.string().nullable().optional(),
  conta: z.string().nullable().optional(),
  tipoTransporte: z.enum(["vt_diario", "vm_fixo"]).optional(),
  valorTransporteFixo: z.coerce.number().min(0).nullable().optional(),
  /** VT: valor de um dia útil, ida e volta. Coluna diferente da do VM. */
  valorTransporteDia: z.coerce.number().min(0).nullable().optional(),
  pis: z.string().nullable().optional(),
  cidadeNascimento: z.string().nullable().optional(),
  ufNascimento: z.string().nullable().optional(),
  nomePai: z.string().nullable().optional(),
  nomeMae: z.string().nullable().optional(),
  telefone: z.string().nullable().optional(),
  sexo: z.enum(["M", "F"]).nullable().optional(),
  emailPessoal: z.string().nullable().optional(),
  horario: z.string().nullable().optional(),
  banco: z.string().nullable().optional(),
  cep: z.string().nullable().optional(),
  estado: z.string().nullable().optional(),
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
  rateioD365: z.enum(["ADM", "PRO"]).nullable().optional(),
  // Sem estes quatro o zod descartava o bloco "Adicionais" em silêncio e a
  // rota devolvia 200 sem gravar nada: o formulário existia, o campo aceitava
  // o valor e nada chegava ao banco. É por isso que 74 colaboradores estavam
  // sem adicional enquanto a folha do DP pagava periculosidade.
  periculosidadePercentual: z.coerce.number().min(0).max(100).nullable().optional(),
  insalubridadePercentual: z.coerce.number().min(0).max(100).nullable().optional(),
  adicionalFixo: z.coerce.number().min(0).nullable().optional(),
  adicionalFixoDescricao: z.string().nullable().optional(),
  dataFimContrato: z.iso.date().nullable().optional(),
  dependentesLista: z.array(schemaDependente).optional(),
});

export async function GET() {
  const colaboradores = await listarColaboradores();

  // Gestor só vê a própria equipe (em QUALQUER tela — Colaboradores, Férias,
  // Folha — não só no Quadro) e nunca os dados pessoais de quem lidera:
  // CPF, endereço, banco, cônjuge, documentos e salário ficam de fora por
  // LGPD, só o profissional (cargo, setor, vínculo, admissão) chega ao
  // cliente. Administrador não tem nenhuma das duas restrições.
  const sessao = await obterSessaoAtual();
  const escopo = await escopoColaboradoresDoGestor();
  const visiveis = escopo ? colaboradores.filter((c) => escopo.has(c.id)) : colaboradores;
  const resultado = sessao?.tipo === "gestor" && !editaColaboradores(sessao) ? visiveis.map(paraColaboradorProfissional) : visiveis;

  return Response.json({ colaboradores: resultado });
}

export async function POST(request: Request) {
  const sessao = await obterSessaoAtual();
  if (!editaColaboradores(sessao)) {
    return Response.json({ erro: "Só o RH pode cadastrar colaboradores." }, { status: 403 });
  }

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ erro: "Dados inválidos", detalhes: parsed.error.issues }, { status: 400 });
  }
  const { dependentesLista, ...dadosColaborador } = parsed.data;
  let colaborador = await criarColaborador(dadosColaborador);
  if (dependentesLista) {
    await substituirDependentes(colaborador.id, dependentesLista);
    colaborador = await atualizarColaborador(colaborador.id, { dependentes: dependentesLista.length });
  }
  return Response.json({ colaborador }, { status: 201 });
}
