import "server-only";
import { getDb } from "./client";
import { substituirDependentes } from "./colaboradorDependentes";
import { casarPorNome } from "@/lib/folha/casarNome";
import { acharParecido } from "@/lib/folha/parecidos";
import { formatarCpf } from "@/lib/format";

export type Vinculo = "CLT" | "CLT-bio" | "PJ" | "EST" | "JÁ";
export type TipoTransporte = "vt_diario" | "vm_fixo";
export type StatusColaborador = "ativo" | "desligado";
export type SexoColaborador = "M" | "F";
export type DeficienteStatus = "sim" | "nao";

/** Centro de rateio do D365 — administrativo ou produção. */
export type RateioD365 = "ADM" | "PRO";

export interface Colaborador {
  id: number;
  nome: string;
  dataAdmissao: string;
  salarioBase: number;
  dependentes: number;
  cpf: string | null;
  email: string | null;
  cargo: string | null;
  departamento: string | null;
  gestorId: number | null;
  cidade: string | null;
  vinculo: Vinculo | null;
  alimentacaoValor: number | null;
  odontologicoValor: number | null;
  auxilioEducacaoValor: number | null;
  dataNascimento: string | null;
  cbo: string | null;
  /** Matrícula na empresa (número do registro do colaborador). */
  matricula: string | null;
  contatoEmergencia1Nome: string | null;
  contatoEmergencia1Parentesco: string | null;
  contatoEmergencia2Nome: string | null;
  contatoEmergencia2Parentesco: string | null;
  contatoEmergencia1Telefone: string | null;
  contatoEmergencia2Telefone: string | null;
  pjCnpj: string | null;
  pjNomeEmpresarial: string | null;
  pjTitulo: string | null;
  pjCodigoAtividade: string | null;
  pjDescricaoAtividade: string | null;
  pjDataInscricao: string | null;
  agencia: string | null;
  conta: string | null;
  tipoTransporte: TipoTransporte;
  valorTransporteFixo: number | null;
  /** VT: valor de um dia útil, ida e volta somadas — como o DP informa. */
  valorTransporteDia: number | null;
  /** Nome do líder direto conforme registro externo (planilha) quando esse líder ainda não tem cadastro próprio — exibido como texto simples; se `gestorId` existir, ele prevalece. */
  liderDiretoNome: string | null;
  status: StatusColaborador;
  dataDesligamento: string | null;
  motivoDesligamento: string | null;
  tipoDesligamento: string | null;
  valorRescisao: number | null;
  /** Saldo de FGTS na rescisão, conforme extrato — informado, nunca estimado. */
  valorFgts: number | null;
  /** Centro de rateio no D365; `null` = ainda não classificado. */
  rateioD365: RateioD365 | null;
  // Dados pessoais
  pis: string | null;
  cidadeNascimento: string | null;
  ufNascimento: string | null;
  nomePai: string | null;
  nomeMae: string | null;
  telefone: string | null;
  sexo: SexoColaborador | null;
  emailPessoal: string | null;
  // Dados profissionais
  horario: string | null;
  // Dados bancários
  banco: string | null;
  // Endereço
  cep: string | null;
  estado: string | null;
  bairro: string | null;
  rua: string | null;
  numero: string | null;
  // Cônjuge
  conjugeNome: string | null;
  conjugeCpf: string | null;
  conjugeNascimento: string | null;
  conjugeSexo: SexoColaborador | null;
  // Documentos pessoais
  rg: string | null;
  rgEmissao: string | null;
  cpfEmissao: string | null;
  pisEmissao: string | null;
  tituloEleitor: string | null;
  tituloEleitorZona: string | null;
  tituloEleitorSecao: string | null;
  tituloEleitorEmissao: string | null;
  ctpsNumero: string | null;
  ctpsSerie: string | null;
  ctpsUf: string | null;
  ctpsEmissao: string | null;
  cnhCategoria: string | null;
  cnhNumero: string | null;
  cnhValidade: string | null;
  cnhEmissao: string | null;
  possuiVeiculoProprio: DeficienteStatus | null;
  reservistaSerie: string | null;
  reservistaEmissao: string | null;
  // Deficiência e nacionalidade dos pais
  deficiente: DeficienteStatus | null;
  deficienciaTipo: string | null;
  nacionalidadePai: string | null;
  nacionalidadeMae: string | null;
  escolaridade: string | null;
  // Uniforme
  tamanhoCamisa: string | null;
  tamanhoCalca: string | null;
  tamanhoSapato: string | null;
  /**
   * Adicionais guardados como PERCENTUAL, não como valor: periculosidade incide
   * sobre o salário base (Art. 193 §1º CLT) e insalubridade sobre o salário
   * mínimo (Art. 192). Congelar o valor calculado deixaria o cadastro errado a
   * cada dissídio e a cada mínimo novo.
   */
  periculosidadePercentual: number | null;
  insalubridadePercentual: number | null;
  /** Adicional em reais que não segue percentual — quebra de caixa, ajuda de custo fixa etc. */
  adicionalFixo: number | null;
  adicionalFixoDescricao: string | null;
  /** Término do contrato por prazo determinado — só para vínculos JÁ e EST. */
  dataFimContrato: string | null;
}

export interface ColaboradorInput {
  nome: string;
  dataAdmissao: string;
  salarioBase: number;
  dependentes?: number;
  cpf?: string | null;
  email?: string | null;
  cargo?: string | null;
  departamento?: string | null;
  gestorId?: number | null;
  cidade?: string | null;
  vinculo?: Vinculo | null;
  alimentacaoValor?: number | null;
  odontologicoValor?: number | null;
  auxilioEducacaoValor?: number | null;
  dataNascimento?: string | null;
  cbo?: string | null;
  matricula?: string | null;
  contatoEmergencia1Nome?: string | null;
  contatoEmergencia1Parentesco?: string | null;
  contatoEmergencia2Nome?: string | null;
  contatoEmergencia2Parentesco?: string | null;
  contatoEmergencia1Telefone?: string | null;
  contatoEmergencia2Telefone?: string | null;
  pjCnpj?: string | null;
  pjNomeEmpresarial?: string | null;
  pjTitulo?: string | null;
  pjCodigoAtividade?: string | null;
  pjDescricaoAtividade?: string | null;
  pjDataInscricao?: string | null;
  agencia?: string | null;
  conta?: string | null;
  tipoTransporte?: TipoTransporte;
  valorTransporteFixo?: number | null;
  valorTransporteDia?: number | null;
  liderDiretoNome?: string | null;
  status?: StatusColaborador;
  dataDesligamento?: string | null;
  motivoDesligamento?: string | null;
  tipoDesligamento?: string | null;
  valorRescisao?: number | null;
  valorFgts?: number | null;
  rateioD365?: RateioD365 | null;
  pis?: string | null;
  cidadeNascimento?: string | null;
  ufNascimento?: string | null;
  nomePai?: string | null;
  nomeMae?: string | null;
  telefone?: string | null;
  sexo?: SexoColaborador | null;
  emailPessoal?: string | null;
  horario?: string | null;
  banco?: string | null;
  cep?: string | null;
  estado?: string | null;
  bairro?: string | null;
  rua?: string | null;
  numero?: string | null;
  conjugeNome?: string | null;
  conjugeCpf?: string | null;
  conjugeNascimento?: string | null;
  conjugeSexo?: SexoColaborador | null;
  rg?: string | null;
  rgEmissao?: string | null;
  cpfEmissao?: string | null;
  pisEmissao?: string | null;
  tituloEleitor?: string | null;
  tituloEleitorZona?: string | null;
  tituloEleitorSecao?: string | null;
  tituloEleitorEmissao?: string | null;
  ctpsNumero?: string | null;
  ctpsSerie?: string | null;
  ctpsUf?: string | null;
  ctpsEmissao?: string | null;
  cnhCategoria?: string | null;
  cnhNumero?: string | null;
  cnhValidade?: string | null;
  cnhEmissao?: string | null;
  possuiVeiculoProprio?: DeficienteStatus | null;
  reservistaSerie?: string | null;
  reservistaEmissao?: string | null;
  deficiente?: DeficienteStatus | null;
  deficienciaTipo?: string | null;
  nacionalidadePai?: string | null;
  nacionalidadeMae?: string | null;
  escolaridade?: string | null;
  tamanhoCamisa?: string | null;
  tamanhoCalca?: string | null;
  tamanhoSapato?: string | null;
  periculosidadePercentual?: number | null;
  insalubridadePercentual?: number | null;
  adicionalFixo?: number | null;
  adicionalFixoDescricao?: string | null;
  dataFimContrato?: string | null;
}

interface LinhaColaborador {
  id: number;
  nome: string;
  data_admissao: string;
  salario_base: number;
  dependentes: number;
  cpf: string | null;
  email: string | null;
  cargo: string | null;
  departamento: string | null;
  gestor_id: number | null;
  cidade: string | null;
  vinculo: Vinculo | null;
  alimentacao_valor: number | null;
  odontologico_valor: number | null;
  auxilio_educacao_valor: number | null;
  data_nascimento: string | null;
  cbo: string | null;
  matricula: string | null;
  contato_emergencia1_nome: string | null;
  contato_emergencia1_parentesco: string | null;
  contato_emergencia2_nome: string | null;
  contato_emergencia2_parentesco: string | null;
  contato_emergencia1_telefone: string | null;
  contato_emergencia2_telefone: string | null;
  pj_cnpj: string | null;
  pj_nome_empresarial: string | null;
  pj_titulo: string | null;
  pj_codigo_atividade: string | null;
  pj_descricao_atividade: string | null;
  pj_data_inscricao: string | null;
  agencia: string | null;
  conta: string | null;
  tipo_transporte: TipoTransporte;
  valor_transporte_fixo: number | null;
  valor_transporte_dia: number | null;
  lider_direto_nome: string | null;
  status: StatusColaborador;
  data_desligamento: string | null;
  motivo_desligamento: string | null;
  tipo_desligamento: string | null;
  valor_rescisao: number | null;
  valor_fgts: number | null;
  rateio_d365: string | null;
  pis: string | null;
  cidade_nascimento: string | null;
  uf_nascimento: string | null;
  nome_pai: string | null;
  nome_mae: string | null;
  telefone: string | null;
  sexo: SexoColaborador | null;
  email_pessoal: string | null;
  horario: string | null;
  banco: string | null;
  cep: string | null;
  estado: string | null;
  bairro: string | null;
  rua: string | null;
  numero: string | null;
  periculosidade_percentual: number | null;
  insalubridade_percentual: number | null;
  adicional_fixo: number | null;
  adicional_fixo_descricao: string | null;
  data_fim_contrato?: string | null;
  conjuge_nome: string | null;
  conjuge_cpf: string | null;
  conjuge_nascimento: string | null;
  conjuge_sexo: string | null;
  rg: string | null;
  rg_emissao: string | null;
  cpf_emissao: string | null;
  pis_emissao: string | null;
  titulo_eleitor: string | null;
  titulo_eleitor_zona: string | null;
  titulo_eleitor_secao: string | null;
  titulo_eleitor_emissao: string | null;
  ctps_numero: string | null;
  ctps_serie: string | null;
  ctps_uf: string | null;
  ctps_emissao: string | null;
  cnh_categoria: string | null;
  cnh_numero: string | null;
  cnh_validade: string | null;
  cnh_emissao: string | null;
  reservista_serie: string | null;
  reservista_emissao: string | null;
  deficiente: string | null;
  deficiencia_tipo: string | null;
  nacionalidade_pai: string | null;
  nacionalidade_mae: string | null;
  escolaridade: string | null;
  tamanho_camisa: string | null;
  tamanho_calca: string | null;
  tamanho_sapato: string | null;
  possui_veiculo_proprio: string | null;
}

function paraColaborador(linha: LinhaColaborador): Colaborador {
  return {
    id: linha.id,
    nome: (linha.nome ?? "").toUpperCase(),
    dataAdmissao: linha.data_admissao,
    salarioBase: linha.salario_base,
    dependentes: linha.dependentes,
    cpf: linha.cpf,
    email: linha.email,
    cargo: linha.cargo,
    departamento: linha.departamento,
    gestorId: linha.gestor_id,
    cidade: linha.cidade,
    vinculo: linha.vinculo,
    alimentacaoValor: linha.alimentacao_valor,
    odontologicoValor: linha.odontologico_valor,
    auxilioEducacaoValor: linha.auxilio_educacao_valor,
    dataNascimento: linha.data_nascimento,
    cbo: linha.cbo,
    matricula: linha.matricula ?? null,
    contatoEmergencia1Nome: linha.contato_emergencia1_nome ?? null,
    contatoEmergencia1Parentesco: linha.contato_emergencia1_parentesco ?? null,
    contatoEmergencia2Nome: linha.contato_emergencia2_nome ?? null,
    contatoEmergencia2Parentesco: linha.contato_emergencia2_parentesco ?? null,
    contatoEmergencia1Telefone: linha.contato_emergencia1_telefone ?? null,
    contatoEmergencia2Telefone: linha.contato_emergencia2_telefone ?? null,
    pjCnpj: linha.pj_cnpj ?? null,
    pjNomeEmpresarial: linha.pj_nome_empresarial ?? null,
    pjTitulo: linha.pj_titulo ?? null,
    pjCodigoAtividade: linha.pj_codigo_atividade ?? null,
    pjDescricaoAtividade: linha.pj_descricao_atividade ?? null,
    pjDataInscricao: linha.pj_data_inscricao ?? null,
    agencia: linha.agencia,
    conta: linha.conta,
    tipoTransporte: linha.tipo_transporte,
    valorTransporteFixo: linha.valor_transporte_fixo,
    valorTransporteDia: linha.valor_transporte_dia,
    liderDiretoNome: linha.lider_direto_nome ? linha.lider_direto_nome.toUpperCase() : linha.lider_direto_nome,
    status: linha.status,
    dataDesligamento: linha.data_desligamento,
    motivoDesligamento: linha.motivo_desligamento,
    tipoDesligamento: linha.tipo_desligamento ?? null,
    valorRescisao: linha.valor_rescisao,
    valorFgts: linha.valor_fgts,
    rateioD365: linha.rateio_d365 as RateioD365 | null,
    pis: linha.pis,
    cidadeNascimento: linha.cidade_nascimento,
    ufNascimento: linha.uf_nascimento,
    nomePai: linha.nome_pai,
    nomeMae: linha.nome_mae,
    telefone: linha.telefone,
    sexo: linha.sexo,
    emailPessoal: linha.email_pessoal,
    horario: linha.horario,
    banco: linha.banco,
    cep: linha.cep,
    estado: linha.estado,
    bairro: linha.bairro,
    rua: linha.rua,
    numero: linha.numero,
    conjugeNome: linha.conjuge_nome,
    conjugeCpf: linha.conjuge_cpf,
    conjugeNascimento: linha.conjuge_nascimento,
    conjugeSexo: linha.conjuge_sexo as SexoColaborador | null,
    rg: linha.rg,
    rgEmissao: linha.rg_emissao,
    cpfEmissao: linha.cpf_emissao,
    pisEmissao: linha.pis_emissao,
    tituloEleitor: linha.titulo_eleitor,
    tituloEleitorZona: linha.titulo_eleitor_zona,
    tituloEleitorSecao: linha.titulo_eleitor_secao,
    tituloEleitorEmissao: linha.titulo_eleitor_emissao,
    ctpsNumero: linha.ctps_numero,
    ctpsSerie: linha.ctps_serie,
    ctpsUf: linha.ctps_uf,
    ctpsEmissao: linha.ctps_emissao,
    cnhCategoria: linha.cnh_categoria,
    cnhNumero: linha.cnh_numero ?? null,
    cnhValidade: linha.cnh_validade,
    cnhEmissao: linha.cnh_emissao,
    reservistaSerie: linha.reservista_serie,
    reservistaEmissao: linha.reservista_emissao,
    deficiente: linha.deficiente as DeficienteStatus | null,
    deficienciaTipo: linha.deficiencia_tipo,
    nacionalidadePai: linha.nacionalidade_pai,
    nacionalidadeMae: linha.nacionalidade_mae,
    escolaridade: linha.escolaridade,
    tamanhoCamisa: linha.tamanho_camisa,
    tamanhoCalca: linha.tamanho_calca,
    tamanhoSapato: linha.tamanho_sapato,
    possuiVeiculoProprio: linha.possui_veiculo_proprio as DeficienteStatus | null,
    periculosidadePercentual: linha.periculosidade_percentual,
    insalubridadePercentual: linha.insalubridade_percentual,
    adicionalFixo: linha.adicional_fixo,
    adicionalFixoDescricao: linha.adicional_fixo_descricao,
    dataFimContrato: linha.data_fim_contrato ?? null,
  };
}

/**
 * Some com todo campo PESSOAL (LGPD) antes de um gestor ver o colaborador —
 * ele só liderou, não tem acesso a CPF, endereço, banco, cônjuge, documentos,
 * salário nem benefícios de quem lidera, só ao que é dado profissional
 * (cargo, setor, vínculo, CBO, admissão, e-mail corporativo). Mantém o
 * mesmo formato `Colaborador` (com os campos pessoais zerados/nulos) de
 * propósito — os componentes de tela não precisam de um tipo à parte pra
 * saber renderizar "—" onde não veio dado.
 */
export function paraColaboradorProfissional(c: Colaborador): Colaborador {
  return {
    ...c,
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
    possuiVeiculoProprio: null,
    dependentes: 0,
    salarioBase: 0,
    alimentacaoValor: null,
    odontologicoValor: null,
    auxilioEducacaoValor: null,
    valorTransporteFixo: null,
    valorTransporteDia: null,
    periculosidadePercentual: null,
    insalubridadePercentual: null,
    adicionalFixo: null,
    adicionalFixoDescricao: null,
    dataFimContrato: null,
    valorRescisao: null,
    valorFgts: null,
    motivoDesligamento: null,
    tipoDesligamento: null,
    rateioD365: null,
  };
}

export async function listarColaboradores(): Promise<Colaborador[]> {
  const db = await getDb();
  const resultado = await db.execute(
    // lower(nome): sem isso, "ANA" (tudo maiúsculo, vindo de importação em lote) e "Bruno"
    // (Título, cadastro manual) ordenam por valor de byte — maiúsculas antes de minúsculas —
    // e não pela ordem alfabética que um humano espera.
    "SELECT * FROM colaboradores ORDER BY lower(nome)",
  );
  return (resultado.rows as unknown as LinhaColaborador[]).map(paraColaborador);
}

export async function buscarColaborador(id: number): Promise<Colaborador | null> {
  const db = await getDb();
  const resultado = await db.execute({ sql: "SELECT * FROM colaboradores WHERE id = ?", args: [id] });
  const linha = resultado.rows[0] as unknown as LinhaColaborador | undefined;
  return linha ? paraColaborador(linha) : null;
}

/** Busca por nome (usado para resolver "líder direto" vindo de planilha, sem depender de IDs). */
export async function buscarColaboradorPorNome(nome: string): Promise<Colaborador | null> {
  const db = await getDb();
  const resultado = await db.execute({
    sql: "SELECT * FROM colaboradores WHERE lower(nome) = lower(?)",
    args: [nome.trim()],
  });
  const linha = resultado.rows[0] as unknown as LinhaColaborador | undefined;
  return linha ? paraColaborador(linha) : null;
}

/** Busca por e-mail (login do portal e controle de acesso de gestores). */
export async function buscarColaboradorPorEmail(email: string): Promise<Colaborador | null> {
  const db = await getDb();
  const resultado = await db.execute({
    sql: "SELECT * FROM colaboradores WHERE lower(email) = lower(?)",
    args: [email.trim()],
  });
  const linha = resultado.rows[0] as unknown as LinhaColaborador | undefined;
  return linha ? paraColaborador(linha) : null;
}

export async function criarColaborador(input: ColaboradorInput): Promise<Colaborador> {
  const db = await getDb();
  const info = await db.execute({
    sql: `INSERT INTO colaboradores
         (nome, data_admissao, salario_base, dependentes, cpf, email, cargo, departamento, gestor_id, cidade,
          vinculo, alimentacao_valor, odontologico_valor, auxilio_educacao_valor, data_nascimento, cbo, agencia, conta, tipo_transporte, valor_transporte_fixo, valor_transporte_dia,
          lider_direto_nome, status, pis, cidade_nascimento, uf_nascimento, nome_pai, nome_mae, telefone, sexo,
          email_pessoal, horario, banco, cep, estado, bairro, rua, numero, conjuge_nome, conjuge_cpf, conjuge_nascimento, conjuge_sexo,
          periculosidade_percentual, insalubridade_percentual, adicional_fixo, adicional_fixo_descricao, rateio_d365,
          rg, rg_emissao, cpf_emissao, pis_emissao,
          titulo_eleitor, titulo_eleitor_zona, titulo_eleitor_secao, titulo_eleitor_emissao,
          ctps_numero, ctps_serie, ctps_uf, ctps_emissao,
          cnh_categoria, cnh_numero, cnh_validade, cnh_emissao,
          reservista_serie, reservista_emissao,
          deficiente, deficiencia_tipo, nacionalidade_pai, nacionalidade_mae, escolaridade,
          tamanho_camisa, tamanho_calca, tamanho_sapato, possui_veiculo_proprio)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      input.nome,
      input.dataAdmissao,
      input.salarioBase,
      input.dependentes ?? 0,
      formatarCpf(input.cpf),
      input.email ?? null,
      input.cargo ?? null,
      input.departamento ?? null,
      input.gestorId ?? null,
      input.cidade ?? null,
      input.vinculo ?? null,
      input.alimentacaoValor ?? null,
      input.odontologicoValor ?? null,
      input.auxilioEducacaoValor ?? null,
      input.dataNascimento ?? null,
      input.cbo ?? null,
      input.agencia ?? null,
      input.conta ?? null,
      input.tipoTransporte ?? "vt_diario",
      input.valorTransporteFixo ?? null,
      input.valorTransporteDia ?? null,
      input.liderDiretoNome ?? null,
      input.status ?? "ativo",
      input.pis ?? null,
      input.cidadeNascimento ?? null,
      input.ufNascimento ?? null,
      input.nomePai ?? null,
      input.nomeMae ?? null,
      input.telefone ?? null,
      input.sexo ?? null,
      input.emailPessoal ?? null,
      input.horario ?? null,
      input.banco ?? null,
      input.cep ?? null,
      input.estado ?? null,
      input.bairro ?? null,
      input.rua ?? null,
      input.numero ?? null,
      input.conjugeNome ?? null,
      input.conjugeCpf ?? null,
      input.conjugeNascimento ?? null,
      input.conjugeSexo ?? null,
      input.periculosidadePercentual ?? null,
      input.insalubridadePercentual ?? null,
      input.adicionalFixo ?? null,
      input.adicionalFixoDescricao ?? null,
      input.rateioD365 ?? null,
      input.rg ?? null,
      input.rgEmissao ?? null,
      input.cpfEmissao ?? null,
      input.pisEmissao ?? null,
      input.tituloEleitor ?? null,
      input.tituloEleitorZona ?? null,
      input.tituloEleitorSecao ?? null,
      input.tituloEleitorEmissao ?? null,
      input.ctpsNumero ?? null,
      input.ctpsSerie ?? null,
      input.ctpsUf ?? null,
      input.ctpsEmissao ?? null,
      input.cnhCategoria ?? null,
      input.cnhNumero ?? null,
      input.cnhValidade ?? null,
      input.cnhEmissao ?? null,
      input.reservistaSerie ?? null,
      input.reservistaEmissao ?? null,
      input.deficiente ?? null,
      input.deficienciaTipo ?? null,
      input.nacionalidadePai ?? null,
      input.nacionalidadeMae ?? null,
      input.escolaridade ?? null,
      input.tamanhoCamisa ?? null,
      input.tamanhoCalca ?? null,
      input.tamanhoSapato ?? null,
      input.possuiVeiculoProprio ?? null,
    ],
  });
  const novoId = Number(info.lastInsertRowid);
  if (input.dataFimContrato && (input.vinculo === "JÁ" || input.vinculo === "EST")) {
    await db.execute({ sql: "UPDATE colaboradores SET data_fim_contrato = ? WHERE id = ?", args: [input.dataFimContrato, novoId] });
  }
  await db.execute({
    sql: "UPDATE colaboradores SET matricula = ?, contato_emergencia1_nome = ?, contato_emergencia1_parentesco = ?, contato_emergencia2_nome = ?, contato_emergencia2_parentesco = ?, contato_emergencia1_telefone = ?, contato_emergencia2_telefone = ?, pj_cnpj = ?, pj_nome_empresarial = ?, pj_titulo = ?, pj_codigo_atividade = ?, pj_descricao_atividade = ?, pj_data_inscricao = ? WHERE id = ?",
    args: [input.matricula ?? null, input.contatoEmergencia1Nome ?? null, input.contatoEmergencia1Parentesco ?? null, input.contatoEmergencia2Nome ?? null, input.contatoEmergencia2Parentesco ?? null, input.contatoEmergencia1Telefone ?? null, input.contatoEmergencia2Telefone ?? null, input.pjCnpj ?? null, input.pjNomeEmpresarial ?? null, input.pjTitulo ?? null, input.pjCodigoAtividade ?? null, input.pjDescricaoAtividade ?? null, input.pjDataInscricao ?? null, novoId],
  });
  return (await buscarColaborador(novoId))!;
}

export async function atualizarColaborador(id: number, input: Partial<ColaboradorInput>): Promise<Colaborador> {
  const atual = await buscarColaborador(id);
  if (!atual) throw new Error(`Colaborador ${id} não encontrado.`);

  const mesclado: Required<Omit<ColaboradorInput, "dependentes">> & { dependentes: number } = {
    nome: input.nome ?? atual.nome,
    dataAdmissao: input.dataAdmissao ?? atual.dataAdmissao,
    salarioBase: input.salarioBase ?? atual.salarioBase,
    dependentes: input.dependentes ?? atual.dependentes,
    cpf: input.cpf !== undefined ? input.cpf : atual.cpf,
    email: input.email !== undefined ? input.email : atual.email,
    cargo: input.cargo !== undefined ? input.cargo : atual.cargo,
    departamento: input.departamento !== undefined ? input.departamento : atual.departamento,
    gestorId: input.gestorId !== undefined ? input.gestorId : atual.gestorId,
    cidade: input.cidade !== undefined ? input.cidade : atual.cidade,
    vinculo: input.vinculo !== undefined ? input.vinculo : atual.vinculo,
    alimentacaoValor: input.alimentacaoValor !== undefined ? input.alimentacaoValor : atual.alimentacaoValor,
    odontologicoValor: input.odontologicoValor !== undefined ? input.odontologicoValor : atual.odontologicoValor,
    auxilioEducacaoValor:
      input.auxilioEducacaoValor !== undefined ? input.auxilioEducacaoValor : atual.auxilioEducacaoValor,
    dataNascimento: input.dataNascimento !== undefined ? input.dataNascimento : atual.dataNascimento,
    cbo: input.cbo !== undefined ? input.cbo : atual.cbo,
    matricula: input.matricula !== undefined ? input.matricula : atual.matricula,
    contatoEmergencia1Nome: input.contatoEmergencia1Nome !== undefined ? input.contatoEmergencia1Nome : atual.contatoEmergencia1Nome,
    contatoEmergencia1Parentesco: input.contatoEmergencia1Parentesco !== undefined ? input.contatoEmergencia1Parentesco : atual.contatoEmergencia1Parentesco,
    contatoEmergencia2Nome: input.contatoEmergencia2Nome !== undefined ? input.contatoEmergencia2Nome : atual.contatoEmergencia2Nome,
    contatoEmergencia2Parentesco: input.contatoEmergencia2Parentesco !== undefined ? input.contatoEmergencia2Parentesco : atual.contatoEmergencia2Parentesco,
    contatoEmergencia1Telefone: input.contatoEmergencia1Telefone !== undefined ? input.contatoEmergencia1Telefone : atual.contatoEmergencia1Telefone,
    contatoEmergencia2Telefone: input.contatoEmergencia2Telefone !== undefined ? input.contatoEmergencia2Telefone : atual.contatoEmergencia2Telefone,
    pjCnpj: input.pjCnpj !== undefined ? input.pjCnpj : atual.pjCnpj,
    pjNomeEmpresarial: input.pjNomeEmpresarial !== undefined ? input.pjNomeEmpresarial : atual.pjNomeEmpresarial,
    pjTitulo: input.pjTitulo !== undefined ? input.pjTitulo : atual.pjTitulo,
    pjCodigoAtividade: input.pjCodigoAtividade !== undefined ? input.pjCodigoAtividade : atual.pjCodigoAtividade,
    pjDescricaoAtividade: input.pjDescricaoAtividade !== undefined ? input.pjDescricaoAtividade : atual.pjDescricaoAtividade,
    pjDataInscricao: input.pjDataInscricao !== undefined ? input.pjDataInscricao : atual.pjDataInscricao,
    agencia: input.agencia !== undefined ? input.agencia : atual.agencia,
    conta: input.conta !== undefined ? input.conta : atual.conta,
    tipoTransporte: input.tipoTransporte ?? atual.tipoTransporte,
    valorTransporteFixo:
      input.valorTransporteFixo !== undefined ? input.valorTransporteFixo : atual.valorTransporteFixo,
    valorTransporteDia:
      input.valorTransporteDia !== undefined ? input.valorTransporteDia : atual.valorTransporteDia,
    liderDiretoNome: input.liderDiretoNome !== undefined ? input.liderDiretoNome : atual.liderDiretoNome,
    status: input.status ?? atual.status,
    dataDesligamento: input.dataDesligamento !== undefined ? input.dataDesligamento : atual.dataDesligamento,
    motivoDesligamento:
      input.motivoDesligamento !== undefined ? input.motivoDesligamento : atual.motivoDesligamento,
    tipoDesligamento: input.tipoDesligamento !== undefined ? input.tipoDesligamento : atual.tipoDesligamento,
    valorRescisao: input.valorRescisao !== undefined ? input.valorRescisao : atual.valorRescisao,
    valorFgts: input.valorFgts !== undefined ? input.valorFgts : atual.valorFgts,
    rateioD365: input.rateioD365 !== undefined ? input.rateioD365 : atual.rateioD365,
    pis: input.pis !== undefined ? input.pis : atual.pis,
    cidadeNascimento: input.cidadeNascimento !== undefined ? input.cidadeNascimento : atual.cidadeNascimento,
    ufNascimento: input.ufNascimento !== undefined ? input.ufNascimento : atual.ufNascimento,
    nomePai: input.nomePai !== undefined ? input.nomePai : atual.nomePai,
    nomeMae: input.nomeMae !== undefined ? input.nomeMae : atual.nomeMae,
    telefone: input.telefone !== undefined ? input.telefone : atual.telefone,
    sexo: input.sexo !== undefined ? input.sexo : atual.sexo,
    emailPessoal: input.emailPessoal !== undefined ? input.emailPessoal : atual.emailPessoal,
    horario: input.horario !== undefined ? input.horario : atual.horario,
    banco: input.banco !== undefined ? input.banco : atual.banco,
    cep: input.cep !== undefined ? input.cep : atual.cep,
    estado: input.estado !== undefined ? input.estado : atual.estado,
    bairro: input.bairro !== undefined ? input.bairro : atual.bairro,
    rua: input.rua !== undefined ? input.rua : atual.rua,
    numero: input.numero !== undefined ? input.numero : atual.numero,
    conjugeNome: input.conjugeNome !== undefined ? input.conjugeNome : atual.conjugeNome,
    conjugeCpf: input.conjugeCpf !== undefined ? input.conjugeCpf : atual.conjugeCpf,
    conjugeNascimento: input.conjugeNascimento !== undefined ? input.conjugeNascimento : atual.conjugeNascimento,
    conjugeSexo: input.conjugeSexo !== undefined ? input.conjugeSexo : atual.conjugeSexo,
    rg: input.rg !== undefined ? input.rg : atual.rg,
    rgEmissao: input.rgEmissao !== undefined ? input.rgEmissao : atual.rgEmissao,
    cpfEmissao: input.cpfEmissao !== undefined ? input.cpfEmissao : atual.cpfEmissao,
    pisEmissao: input.pisEmissao !== undefined ? input.pisEmissao : atual.pisEmissao,
    tituloEleitor: input.tituloEleitor !== undefined ? input.tituloEleitor : atual.tituloEleitor,
    tituloEleitorZona: input.tituloEleitorZona !== undefined ? input.tituloEleitorZona : atual.tituloEleitorZona,
    tituloEleitorSecao: input.tituloEleitorSecao !== undefined ? input.tituloEleitorSecao : atual.tituloEleitorSecao,
    tituloEleitorEmissao:
      input.tituloEleitorEmissao !== undefined ? input.tituloEleitorEmissao : atual.tituloEleitorEmissao,
    ctpsNumero: input.ctpsNumero !== undefined ? input.ctpsNumero : atual.ctpsNumero,
    ctpsSerie: input.ctpsSerie !== undefined ? input.ctpsSerie : atual.ctpsSerie,
    ctpsUf: input.ctpsUf !== undefined ? input.ctpsUf : atual.ctpsUf,
    ctpsEmissao: input.ctpsEmissao !== undefined ? input.ctpsEmissao : atual.ctpsEmissao,
    cnhCategoria: input.cnhCategoria !== undefined ? input.cnhCategoria : atual.cnhCategoria,
    cnhNumero: input.cnhNumero !== undefined ? input.cnhNumero : atual.cnhNumero,
    cnhValidade: input.cnhValidade !== undefined ? input.cnhValidade : atual.cnhValidade,
    cnhEmissao: input.cnhEmissao !== undefined ? input.cnhEmissao : atual.cnhEmissao,
    reservistaSerie: input.reservistaSerie !== undefined ? input.reservistaSerie : atual.reservistaSerie,
    reservistaEmissao: input.reservistaEmissao !== undefined ? input.reservistaEmissao : atual.reservistaEmissao,
    deficiente: input.deficiente !== undefined ? input.deficiente : atual.deficiente,
    deficienciaTipo: input.deficienciaTipo !== undefined ? input.deficienciaTipo : atual.deficienciaTipo,
    nacionalidadePai: input.nacionalidadePai !== undefined ? input.nacionalidadePai : atual.nacionalidadePai,
    nacionalidadeMae: input.nacionalidadeMae !== undefined ? input.nacionalidadeMae : atual.nacionalidadeMae,
    escolaridade: input.escolaridade !== undefined ? input.escolaridade : atual.escolaridade,
    tamanhoCamisa: input.tamanhoCamisa !== undefined ? input.tamanhoCamisa : atual.tamanhoCamisa,
    tamanhoCalca: input.tamanhoCalca !== undefined ? input.tamanhoCalca : atual.tamanhoCalca,
    tamanhoSapato: input.tamanhoSapato !== undefined ? input.tamanhoSapato : atual.tamanhoSapato,
    possuiVeiculoProprio:
      input.possuiVeiculoProprio !== undefined ? input.possuiVeiculoProprio : atual.possuiVeiculoProprio,
    periculosidadePercentual:
      input.periculosidadePercentual !== undefined ? input.periculosidadePercentual : atual.periculosidadePercentual,
    insalubridadePercentual:
      input.insalubridadePercentual !== undefined ? input.insalubridadePercentual : atual.insalubridadePercentual,
    adicionalFixo: input.adicionalFixo !== undefined ? input.adicionalFixo : atual.adicionalFixo,
    adicionalFixoDescricao:
      input.adicionalFixoDescricao !== undefined ? input.adicionalFixoDescricao : atual.adicionalFixoDescricao,
    // Só JÁ e EST têm prazo determinado; trocar para outro vínculo limpa a data.
    dataFimContrato:
      (input.vinculo !== undefined ? input.vinculo : atual.vinculo) === "JÁ" ||
      (input.vinculo !== undefined ? input.vinculo : atual.vinculo) === "EST"
        ? input.dataFimContrato !== undefined
          ? input.dataFimContrato
          : atual.dataFimContrato
        : null,
  };

  // Trocou o líder: o nome em texto acompanha, senão o antigo ("Tássio Antônio")
  // seguia aparecendo em exportação e outros módulos mesmo com o gestor_id novo.
  if (input.gestorId !== undefined && input.gestorId !== atual.gestorId) {
    mesclado.liderDiretoNome = input.gestorId ? ((await buscarColaborador(input.gestorId))?.nome ?? null) : null;
  }

  const db = await getDb();
  await db.execute({
    sql: `UPDATE colaboradores
       SET nome = ?, data_admissao = ?, salario_base = ?, dependentes = ?, cpf = ?, email = ?, cargo = ?,
           departamento = ?, gestor_id = ?, cidade = ?, vinculo = ?, alimentacao_valor = ?, odontologico_valor = ?, auxilio_educacao_valor = ?, data_nascimento = ?,
           cbo = ?, agencia = ?, conta = ?, tipo_transporte = ?, valor_transporte_fixo = ?, valor_transporte_dia = ?, lider_direto_nome = ?,
           status = ?, data_desligamento = ?, motivo_desligamento = ?, tipo_desligamento = ?, valor_rescisao = ?, valor_fgts = ?, rateio_d365 = ?,
           pis = ?, cidade_nascimento = ?, uf_nascimento = ?, nome_pai = ?, nome_mae = ?, telefone = ?, sexo = ?,
           email_pessoal = ?, horario = ?, banco = ?, cep = ?, estado = ?, bairro = ?, rua = ?, numero = ?,
           conjuge_nome = ?, conjuge_cpf = ?, conjuge_nascimento = ?, conjuge_sexo = ?,
           rg = ?, rg_emissao = ?, cpf_emissao = ?, pis_emissao = ?,
           titulo_eleitor = ?, titulo_eleitor_zona = ?, titulo_eleitor_secao = ?, titulo_eleitor_emissao = ?,
           ctps_numero = ?, ctps_serie = ?, ctps_uf = ?, ctps_emissao = ?,
           cnh_categoria = ?, cnh_numero = ?, cnh_validade = ?, cnh_emissao = ?, reservista_serie = ?, reservista_emissao = ?,
           deficiente = ?, deficiencia_tipo = ?, nacionalidade_pai = ?, nacionalidade_mae = ?, escolaridade = ?,
           tamanho_camisa = ?, tamanho_calca = ?, tamanho_sapato = ?, possui_veiculo_proprio = ?,
           periculosidade_percentual = ?, insalubridade_percentual = ?, adicional_fixo = ?,
           adicional_fixo_descricao = ?, data_fim_contrato = ?
       WHERE id = ?`,
    args: [
      mesclado.nome,
      mesclado.dataAdmissao,
      mesclado.salarioBase,
      mesclado.dependentes,
      formatarCpf(mesclado.cpf),
      mesclado.email ?? null,
      mesclado.cargo ?? null,
      mesclado.departamento ?? null,
      mesclado.gestorId ?? null,
      mesclado.cidade ?? null,
      mesclado.vinculo ?? null,
      mesclado.alimentacaoValor ?? null,
      mesclado.odontologicoValor ?? null,
      mesclado.auxilioEducacaoValor ?? null,
      mesclado.dataNascimento ?? null,
      mesclado.cbo ?? null,
      mesclado.agencia ?? null,
      mesclado.conta ?? null,
      mesclado.tipoTransporte,
      mesclado.valorTransporteFixo ?? null,
      mesclado.valorTransporteDia ?? null,
      mesclado.liderDiretoNome ?? null,
      mesclado.status,
      mesclado.dataDesligamento ?? null,
      mesclado.motivoDesligamento ?? null,
      mesclado.tipoDesligamento ?? null,
      mesclado.valorRescisao ?? null,
      mesclado.valorFgts ?? null,
      mesclado.rateioD365 ?? null,
      mesclado.pis ?? null,
      mesclado.cidadeNascimento ?? null,
      mesclado.ufNascimento ?? null,
      mesclado.nomePai ?? null,
      mesclado.nomeMae ?? null,
      mesclado.telefone ?? null,
      mesclado.sexo ?? null,
      mesclado.emailPessoal ?? null,
      mesclado.horario ?? null,
      mesclado.banco ?? null,
      mesclado.cep ?? null,
      mesclado.estado ?? null,
      mesclado.bairro ?? null,
      mesclado.rua ?? null,
      mesclado.numero ?? null,
      mesclado.conjugeNome ?? null,
      mesclado.conjugeCpf ?? null,
      mesclado.conjugeNascimento ?? null,
      mesclado.conjugeSexo ?? null,
      mesclado.rg ?? null,
      mesclado.rgEmissao ?? null,
      mesclado.cpfEmissao ?? null,
      mesclado.pisEmissao ?? null,
      mesclado.tituloEleitor ?? null,
      mesclado.tituloEleitorZona ?? null,
      mesclado.tituloEleitorSecao ?? null,
      mesclado.tituloEleitorEmissao ?? null,
      mesclado.ctpsNumero ?? null,
      mesclado.ctpsSerie ?? null,
      mesclado.ctpsUf ?? null,
      mesclado.ctpsEmissao ?? null,
      mesclado.cnhCategoria ?? null,
      mesclado.cnhNumero ?? null,
      mesclado.cnhValidade ?? null,
      mesclado.cnhEmissao ?? null,
      mesclado.reservistaSerie ?? null,
      mesclado.reservistaEmissao ?? null,
      mesclado.deficiente ?? null,
      mesclado.deficienciaTipo ?? null,
      mesclado.nacionalidadePai ?? null,
      mesclado.nacionalidadeMae ?? null,
      mesclado.escolaridade ?? null,
      mesclado.tamanhoCamisa ?? null,
      mesclado.tamanhoCalca ?? null,
      mesclado.tamanhoSapato ?? null,
      mesclado.possuiVeiculoProprio ?? null,
      mesclado.periculosidadePercentual ?? null,
      mesclado.insalubridadePercentual ?? null,
      mesclado.adicionalFixo ?? null,
      mesclado.adicionalFixoDescricao ?? null,
      mesclado.dataFimContrato ?? null,
      id,
    ],
  });
  await db.execute({
    sql: "UPDATE colaboradores SET matricula = ?, contato_emergencia1_nome = ?, contato_emergencia1_parentesco = ?, contato_emergencia2_nome = ?, contato_emergencia2_parentesco = ?, contato_emergencia1_telefone = ?, contato_emergencia2_telefone = ?, pj_cnpj = ?, pj_nome_empresarial = ?, pj_titulo = ?, pj_codigo_atividade = ?, pj_descricao_atividade = ?, pj_data_inscricao = ? WHERE id = ?",
    args: [mesclado.matricula ?? null, mesclado.contatoEmergencia1Nome ?? null, mesclado.contatoEmergencia1Parentesco ?? null, mesclado.contatoEmergencia2Nome ?? null, mesclado.contatoEmergencia2Parentesco ?? null, mesclado.contatoEmergencia1Telefone ?? null, mesclado.contatoEmergencia2Telefone ?? null, mesclado.pjCnpj ?? null, mesclado.pjNomeEmpresarial ?? null, mesclado.pjTitulo ?? null, mesclado.pjCodigoAtividade ?? null, mesclado.pjDescricaoAtividade ?? null, mesclado.pjDataInscricao ?? null, id],
  });
  return (await buscarColaborador(id))!;
}

export interface ImportacaoColaboradores {
  criados: number;
  /** Já existiam e foram atualizados com o que veio na planilha. */
  atualizados: number;
  /**
   * Setor ou cargo que chegou quase igual a um que já existe. Não é corrigido
   * sozinho — só apontado. Uma letra trocada cria um setor novo em silêncio, e
   * foi assim que "mantenção" passou a conviver com "Manutenção" na tela.
   */
  parecidos: { linha: number; campo: string; valor: string; parecidoCom: string }[];
  descartados: { linha: number; motivo: string }[];
}

/** Só os dígitos do CPF — a planilha ora traz pontuação, ora não. */
function digitosCpf(cpf: string | null | undefined): string {
  return (cpf ?? "").replace(/\D/g, "");
}

/**
 * Uma linha de planilha de colaborador.
 *
 * Admissão e salário são anuláveis porque a planilha pode ser de ATUALIZAÇÃO —
 * uma coluna só, para quem já está no quadro (o vale-transporte de cada um, por
 * exemplo). Nesse caso não há o que criar, e a linha que não achar dono é
 * descartada com o motivo explícito em vez de virar um cadastro pela metade.
 */
export interface ColaboradorInputComDependentes extends Omit<ColaboradorInput, "dataAdmissao" | "salarioBase"> {
  dataAdmissao: string | null;
  salarioBase: number | null;
  dependentesLista?: { nome: string; dataNascimento?: string | null; cpf?: string | null }[];
}

/**
 * Aplica um lote de colaboradores vindo de planilha.
 *
 * Quem já existe é ATUALIZADO, não duplicado. Antes esta função só criava, e
 * reimportar a mesma planilha triplicava o cadastro inteiro — foi o que
 * aconteceu em produção, com 61 pessoas viradas 183 e as importações de folha
 * passando a recusar linhas por "casa com mais de um colaborador".
 *
 * O reconhecimento é por CPF (só os dígitos, porque a planilha ora pontua ora
 * não) e, na falta dele, pelo nome com a mesma tolerância a acento e conectivo
 * usada na folha. Nome que casa com mais de uma pessoa NÃO é atualizado às
 * cegas: vira uma linha descartada pedindo o CPF, porque escolher o registro
 * errado sobrescreveria o cadastro de outra pessoa.
 */
export async function importarColaboradores(
  itens: ColaboradorInputComDependentes[],
): Promise<ImportacaoColaboradores> {
  const existentes = await listarColaboradores();
  const porCpf = new Map<string, Colaborador>();
  for (const c of existentes) {
    const chave = digitosCpf(c.cpf);
    if (chave && !porCpf.has(chave)) porCpf.set(chave, c);
  }

  let criados = 0;
  let atualizados = 0;
  const descartados: ImportacaoColaboradores["descartados"] = [];
  const parecidos: ImportacaoColaboradores["parecidos"] = [];

  const setoresConhecidos = Array.from(
    new Set(existentes.map((c) => c.departamento).filter((d): d is string => Boolean(d))),
  );
  const cargosConhecidos = Array.from(new Set(existentes.map((c) => c.cargo).filter((c): c is string => Boolean(c))));

  for (const [indice, item] of itens.entries()) {
    const linha = indice + 2;
    const { dependentesLista, ...dadosColaborador } = item;
    const dados = {
      ...dadosColaborador,
      dependentes: dependentesLista?.length ?? dadosColaborador.dependentes ?? 0,
    };

    for (const [campo, valor, conhecidos] of [
      ["Departamento", dadosColaborador.departamento, setoresConhecidos],
      ["Cargo", dadosColaborador.cargo, cargosConhecidos],
    ] as const) {
      if (!valor) continue;
      const parecidoCom = acharParecido(valor, conhecidos);
      if (parecidoCom) parecidos.push({ linha, campo, valor, parecidoCom });
    }

    const cpf = digitosCpf(dadosColaborador.cpf);
    const porCpfAchado = cpf ? porCpf.get(cpf) : undefined;
    const casamento = porCpfAchado
      ? { encontrado: porCpfAchado, ambiguo: false }
      : casarPorNome(dadosColaborador.nome ?? "", existentes, (c) => c.nome);

    if (!casamento.encontrado && casamento.ambiguo) {
      descartados.push({
        linha,
        motivo: `"${dadosColaborador.nome}" casa com mais de um cadastro — informe o CPF para não sobrescrever a pessoa errada.`,
      });
      continue;
    }

    let colaborador: Colaborador;
    if (casamento.encontrado) {
      // Só o que a planilha realmente trouxe é gravado. Sem isto, uma coluna
      // ausente no arquivo (alimentação, por exemplo) chegaria como null e
      // apagaria o valor que já estava no cadastro — a mesma regra que vale na
      // importação de verbas: o que não vem na planilha fica como está.
      const informados = Object.fromEntries(
        Object.entries(dados).filter(([, valor]) => valor !== null && valor !== undefined),
      ) as Partial<ColaboradorInput>;
      colaborador = await atualizarColaborador(casamento.encontrado.id, informados);
      atualizados++;
    } else if (dados.dataAdmissao === null || dados.salarioBase === null) {
      descartados.push({
        linha,
        motivo: `"${dadosColaborador.nome}" não está no quadro de colaboradores. Esta planilha atualiza quem já existe — para cadastrar alguém novo ela precisa das colunas de admissão e salário.`,
      });
      continue;
    } else {
      colaborador = await criarColaborador({ ...dados, dataAdmissao: dados.dataAdmissao, salarioBase: dados.salarioBase });
      existentes.push(colaborador);
      if (cpf) porCpf.set(cpf, colaborador);
      criados++;
    }

    if (dependentesLista && dependentesLista.length > 0) {
      await substituirDependentes(colaborador.id, dependentesLista);
    }
  }

  return { criados, atualizados, parecidos, descartados };
}

export interface VinculosDoColaborador {
  periodosAquisitivos: number;
  lancamentosFerias: number;
  verbasImportadas: number;
  mesesFechados: number;
  liderados: number;
  /** Benefícios variáveis e extras do Rateio. */
  beneficiosLancados: number;
  /** Fichas, entregas e exames do SST (EPI, fardamento, ASO). */
  registrosSst: number;
  /** Kits entregues pelo DHO. */
  kitsEntregues: number;
  movimentacoes: number;
  /** Acesso como gestor ao portal. */
  acessoGestor: number;
}

/** O que existe amarrado ao colaborador — o que impede apagá-lo sem perder histórico. */
export async function contarVinculos(colaboradorId: number): Promise<VinculosDoColaborador> {
  const db = await getDb();
  const resultado = await db.execute({
    sql: `SELECT
        (SELECT COUNT(*) FROM periodos_aquisitivos WHERE colaborador_id = ?) AS periodos,
        (SELECT COUNT(*) FROM lancamentos_ferias l
           JOIN periodos_aquisitivos p ON p.id = l.periodo_aquisitivo_id
          WHERE p.colaborador_id = ?) AS lancamentos,
        (SELECT COUNT(*) FROM folha_extras WHERE colaborador_id = ?) AS extras,
        (SELECT COUNT(*) FROM folha_breakdown WHERE colaborador_id = ?) AS fechados,
        (SELECT COUNT(*) FROM colaboradores WHERE gestor_id = ?) AS liderados,
        (SELECT COUNT(*) FROM beneficios_variaveis WHERE colaborador_id = ?)
          + (SELECT COUNT(*) FROM beneficios_rateio_extras WHERE colaborador_id = ?) AS beneficios,
        (SELECT COUNT(*) FROM sst_fichas_epi WHERE colab_id = ?)
          + (SELECT COUNT(*) FROM sst_entregas_epi WHERE colab_id = ?)
          + (SELECT COUNT(*) FROM sst_fardamento_entregas WHERE colab_id = ?)
          + (SELECT COUNT(*) FROM sst_fichas_exame WHERE colab_id = ?)
          + (SELECT COUNT(*) FROM sst_exames_realizados WHERE colab_id = ?)
          + (SELECT COUNT(*) FROM sst_epi_trocas_dispensadas WHERE colab_id = ?)
          + (SELECT COUNT(*) FROM sst_epi_divergencias_dispensadas WHERE colab_id = ?) AS sst,
        (SELECT COUNT(*) FROM dho_kit_entregas WHERE colaborador_id = ?) AS kits,
        (SELECT COUNT(*) FROM movimentacoes_info WHERE colaborador_id = ?) AS movimentacoes,
        (SELECT COUNT(*) FROM gestores_acesso WHERE colaborador_id = ?) AS acesso`,
    args: Array(17).fill(colaboradorId),
  });
  const l = resultado.rows[0] as unknown as {
    periodos: number;
    lancamentos: number;
    extras: number;
    fechados: number;
    liderados: number;
    beneficios: number;
    sst: number;
    kits: number;
    movimentacoes: number;
    acesso: number;
  };
  return {
    periodosAquisitivos: Number(l.periodos),
    lancamentosFerias: Number(l.lancamentos),
    verbasImportadas: Number(l.extras),
    mesesFechados: Number(l.fechados),
    liderados: Number(l.liderados),
    beneficiosLancados: Number(l.beneficios),
    registrosSst: Number(l.sst),
    kitsEntregues: Number(l.kits),
    movimentacoes: Number(l.movimentacoes),
    acessoGestor: Number(l.acesso),
  };
}

/**
 * Apaga o colaborador de vez. Existe para o cadastro criado por engano — a
 * pessoa que "não vai para lugar nenhum" —, NÃO para quem saiu da empresa:
 * para esse caso existe o desligamento, que preserva o histórico.
 *
 * Por isso a exclusão é recusada quando há período de férias, lançamento,
 * verba importada, mês fechado ou liderado apontando para ele. Apagar assim
 * arrancaria pedaços de folha e de férias já apuradas, e nada disso volta.
 *
 * Os dependentes vão junto: eles só existem por causa do titular.
 */
export async function excluirColaborador(colaboradorId: number): Promise<void> {
  const db = await getDb();
  await db.batch([
    { sql: "DELETE FROM colaborador_dependentes WHERE colaborador_id = ?", args: [colaboradorId] },
    { sql: "DELETE FROM colaboradores WHERE id = ?", args: [colaboradorId] },
  ]);
}

/**
 * Exclusão FORÇADA: apaga o colaborador junto com todo o histórico ligado a ele
 * (férias, folha fechada, benefícios, SST, kits, movimentações). Irreversível —
 * só chamar depois da confirmação explícita do RH na tela. Roda numa transação
 * única: se qualquer vínculo desconhecido barrar, nada é apagado.
 * Quem era gestor dele fica sem gestor; o acesso de gestor ao portal é mantido,
 * só desligado do cadastro apagado.
 */
export async function excluirColaboradorComHistorico(colaboradorId: number): Promise<void> {
  const db = await getDb();
  const porColab = (tabela: string, coluna = "colaborador_id") => ({
    sql: `DELETE FROM ${tabela} WHERE ${coluna} = ?`,
    args: [colaboradorId],
  });
  await db.batch([
    {
      sql: "DELETE FROM lancamentos_ferias WHERE periodo_aquisitivo_id IN (SELECT id FROM periodos_aquisitivos WHERE colaborador_id = ?)",
      args: [colaboradorId],
    },
    porColab("periodos_aquisitivos"),
    porColab("folha_extras"),
    porColab("folha_breakdown"),
    porColab("beneficios_variaveis"),
    porColab("beneficios_rateio_extras"),
    porColab("movimentacoes_info"),
    porColab("dho_kit_entregas"),
    porColab("sst_exames_realizados", "colab_id"),
    porColab("sst_fichas_exame", "colab_id"),
    porColab("sst_entregas_epi", "colab_id"),
    porColab("sst_fardamento_entregas", "colab_id"),
    porColab("sst_epi_trocas_dispensadas", "colab_id"),
    porColab("sst_epi_divergencias_dispensadas", "colab_id"),
    porColab("sst_fichas_epi", "colab_id"),
    { sql: "UPDATE gestores_acesso SET colaborador_id = NULL WHERE colaborador_id = ?", args: [colaboradorId] },
    { sql: "UPDATE colaboradores SET gestor_id = NULL WHERE gestor_id = ?", args: [colaboradorId] },
    porColab("colaborador_dependentes"),
    { sql: "DELETE FROM colaboradores WHERE id = ?", args: [colaboradorId] },
  ]);
}
