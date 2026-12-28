"use client";

import { useEffect, useState } from "react";
import { LiberacaoEmail } from "./LiberacaoEmail";
import { descreverErro } from "@/lib/validacao/erroCampos";
import type { DadosEstrangeiro } from "@/lib/convite/documentos";
import { DocumentosEtapa, type DocumentoEnviado } from "./DocumentosEtapa";
import { EtapasConvite } from "./EtapasConvite";

/** Se a URL traz `?liberar=` (clique no e-mail), valida e tira o código da barra de endereço. `null` = pode seguir. */
async function liberarSeVier(token: string): Promise<string | null> {
  const liberar = new URLSearchParams(window.location.search).get("liberar");
  if (!liberar) return null;
  window.history.replaceState(null, "", window.location.pathname);
  try {
    const res = await fetch(`/api/convites/token/${token}/liberar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ liberar }),
    });
    if (res.ok) return null;
    return (await res.json().catch(() => null))?.erro ?? "Link de liberação inválido ou expirado. Peça um novo.";
  } catch {
    return "Falha de comunicação com o servidor.";
  }
}

const INPUT_CLASS =
  "w-full rounded border border-hairline bg-background px-2.5 py-1.5 text-[13px] text-foreground placeholder:text-foreground-muted/60";

interface DependenteForm {
  nome: string;
  cpf: string;
  sexo: "M" | "F" | "";
  dataNascimento: string;
  certidaoLivro: string;
  certidaoFolha: string;
  certidaoMatricula: string;
  certidaoDataEmissao: string;
}

const DEPENDENTE_VAZIO: DependenteForm = {
  nome: "",
  cpf: "",
  sexo: "",
  dataNascimento: "",
  certidaoLivro: "",
  certidaoFolha: "",
  certidaoMatricula: "",
  certidaoDataEmissao: "",
};

/** Duplicado do mesmo array em ColaboradorForm.tsx — lib/db/colaboradores.ts é server-only, então o valor não pode ser importado num client component. */
const ESCOLARIDADE_OPCOES = [
  "Ensino Fundamental Incompleto",
  "Ensino Fundamental Completo",
  "Ensino Médio Incompleto",
  "Ensino Médio Completo",
  "Ensino Médio Técnico Incompleto",
  "Ensino Médio Técnico Completo",
  "Ensino Superior Incompleto",
  "Ensino Superior Completo",
  "Pós-Graduação / Especialização",
  "Mestrado",
  "Doutorado",
  "Pós-Doutorado",
];

interface DadosPessoais {
  vinculo: string | null;
  cpf: string | null;
  pis: string | null;
  dataNascimento: string | null;
  cidadeNascimento: string | null;
  ufNascimento: string | null;
  nomePai: string | null;
  nomeMae: string | null;
  telefone: string | null;
  sexo: "M" | "F" | null;
  emailPessoal: string | null;
  banco: string | null;
  agencia: string | null;
  conta: string | null;
  cep: string | null;
  estado: string | null;
  cidade: string | null;
  bairro: string | null;
  rua: string | null;
  numero: string | null;
  conjugeNome: string | null;
  conjugeCpf: string | null;
  conjugeNascimento: string | null;
  conjugeSexo: "M" | "F" | null;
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
  possuiVeiculoProprio: "sim" | "nao" | null;
  reservistaSerie: string | null;
  reservistaEmissao: string | null;
  deficiente: "sim" | "nao" | null;
  deficienciaTipo: string | null;
  nacionalidadePai: string | null;
  nacionalidadeMae: string | null;
  escolaridade: string | null;
  tamanhoCamisa: string | null;
  tamanhoCalca: string | null;
  tamanhoSapato: string | null;
  contatoEmergencia1Nome: string | null;
  contatoEmergencia1Parentesco: string | null;
  contatoEmergencia2Nome: string | null;
  contatoEmergencia2Parentesco: string | null;
  contatoEmergencia1Telefone: string | null;
  contatoEmergencia2Telefone: string | null;
}

function Secao({ titulo }: { titulo: string }) {
  return (
    <p className="mt-4 border-t border-hairline pt-3 text-[10.5px] font-semibold tracking-wide text-brand-primary-800 uppercase">
      {titulo}
    </p>
  );
}

/** Exemplo de preenchimento mostrado no campo vazio (datas já mostram dd/mm/aaaa pelo navegador). */
const EXEMPLO_CAMPO: Record<string, string> = {
  CPF: "000.000.000-00",
  PIS: "000.00000.00-0",
  "CPF do cônjuge": "000.000.000-00",
  Nome: "Nome do dependente",
  "Nome do pai": "Nome completo",
  "Nome da mãe": "Nome completo",
  "Nome do cônjuge": "Nome completo",
  "Cidade de nascimento": "ex.: Salvador",
  "UF de nascimento": "BA",
  "Nacionalidade do pai": "ex.: Brasileira",
  "Nacionalidade da mãe": "ex.: Brasileira",
  Telefone: "(00) 00000-0000",
  "E-mail pessoal": "pessoal@exemplo.com",
  "Tipo de deficiência": "ex.: Auditiva",
  RG: "ex.: 00.000.000-00",
  "Título de eleitor": "0000 0000 0000",
  Zona: "ex.: 001",
  Seção: "ex.: 0001",
  "CTPS · série": "ex.: 0000",
  "CTPS · UF": "BA",
  "CNH · categoria": "ex.: AB",
  "Reservista · série": "ex.: 0000",
  "Tamanho de camisa": "ex.: M",
  "Tamanho de calça": "ex.: 42",
  "Tamanho de sapato": "ex.: 40",
  "CNH · número": "00000000000",
  Banco: "ex.: Itaú",
  Agência: "0000-0",
  Conta: "00000-0",
  CEP: "00000-000",
  Estado: "BA",
  Cidade: "ex.: Salvador",
  Bairro: "ex.: Pituba",
  Rua: "ex.: Av. Tancredo Neves",
  Número: "ex.: 123",
};

function Campo({
  label,
  value,
  onChange,
  tipo = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  tipo?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10.5px] font-medium text-foreground-muted">{label}</span>
      <input
        type={tipo}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={tipo === "date" ? undefined : EXEMPLO_CAMPO[label]}
        className={INPUT_CLASS}
      />
    </label>
  );
}

export function ConviteForm({ token }: { token: string }) {
  const [estado, setEstadoTela] = useState<"carregando" | "invalido" | "liberacao" | "carta" | "formulario" | "documentos" | "enviado">("carregando");
  /** Convite com carta proposta: o link tem 3 etapas (carta → dados → documentos). */
  const [comCarta, setComCarta] = useState(false);
  const [confirmandoCarta, setConfirmandoCarta] = useState(false);
  const [erroCarta, setErroCarta] = useState<string | null>(null);
  const [erroLiberacao, setErroLiberacao] = useState<string | null>(null);
  const [expiraEm, setExpiraEm] = useState("");
  const [documentosIniciais, setDocumentosIniciais] = useState<DocumentoEnviado[]>([]);
  const [estrangeiroInicial, setEstrangeiroInicial] = useState<DadosEstrangeiro | null>(null);
  const [nomeColaborador, setNomeColaborador] = useState("");
  /** true = pré-cadastro: a pessoa ainda não existe no Quadro, ela preenche até o próprio nome. */
  const [novo, setNovo] = useState(false);
  const [nome, setNome] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [cpf, setCpf] = useState("");
  const [pis, setPis] = useState("");
  const [dataNascimento, setDataNascimento] = useState("");
  const [cidadeNascimento, setCidadeNascimento] = useState("");
  const [ufNascimento, setUfNascimento] = useState("");
  const [nomePai, setNomePai] = useState("");
  const [nomeMae, setNomeMae] = useState("");
  const [telefone, setTelefone] = useState("");
  const [sexo, setSexo] = useState<"M" | "F" | "">("");
  const [emailPessoal, setEmailPessoal] = useState("");
  const [banco, setBanco] = useState("");
  const [agencia, setAgencia] = useState("");
  const [conta, setConta] = useState("");
  const [cep, setCep] = useState("");
  const [uf, setUf] = useState("");
  const [cidade, setCidade] = useState("");
  const [bairro, setBairro] = useState("");
  const [rua, setRua] = useState("");
  const [numero, setNumero] = useState("");
  const [conjugeNome, setConjugeNome] = useState("");
  const [conjugeCpf, setConjugeCpf] = useState("");
  const [conjugeNascimento, setConjugeNascimento] = useState("");
  const [conjugeSexo, setConjugeSexo] = useState<"M" | "F" | "">("");
  const [rg, setRg] = useState("");
  const [rgEmissao, setRgEmissao] = useState("");
  const [cpfEmissao, setCpfEmissao] = useState("");
  const [pisEmissao, setPisEmissao] = useState("");
  const [tituloEleitor, setTituloEleitor] = useState("");
  const [tituloEleitorZona, setTituloEleitorZona] = useState("");
  const [tituloEleitorSecao, setTituloEleitorSecao] = useState("");
  const [tituloEleitorEmissao, setTituloEleitorEmissao] = useState("");
  const [ctpsNumero, setCtpsNumero] = useState("");
  const [ctpsSerie, setCtpsSerie] = useState("");
  const [ctpsUf, setCtpsUf] = useState("");
  const [ctpsEmissao, setCtpsEmissao] = useState("");
  const [cnhCategoria, setCnhCategoria] = useState("");
  const [cnhNumero, setCnhNumero] = useState("");
  const [cnhValidade, setCnhValidade] = useState("");
  const [cnhEmissao, setCnhEmissao] = useState("");
  const [possuiVeiculoProprio, setPossuiVeiculoProprio] = useState<"sim" | "nao" | "">("");
  const [reservistaSerie, setReservistaSerie] = useState("");
  const [reservistaEmissao, setReservistaEmissao] = useState("");
  const [deficiente, setDeficiente] = useState<"sim" | "nao" | "">("");
  const [deficienciaTipo, setDeficienciaTipo] = useState("");
  const [nacionalidadePai, setNacionalidadePai] = useState("");
  const [nacionalidadeMae, setNacionalidadeMae] = useState("");
  const [escolaridade, setEscolaridade] = useState("");
  const [tamanhoCamisa, setTamanhoCamisa] = useState("");
  const [tamanhoCalca, setTamanhoCalca] = useState("");
  const [tamanhoSapato, setTamanhoSapato] = useState("");
  const [contatoEmergencia1Nome, setContatoEmergencia1Nome] = useState("");
  const [contatoEmergencia1Parentesco, setContatoEmergencia1Parentesco] = useState("");
  const [contatoEmergencia2Nome, setContatoEmergencia2Nome] = useState("");
  const [contatoEmergencia2Parentesco, setContatoEmergencia2Parentesco] = useState("");
  const [contatoEmergencia1Telefone, setContatoEmergencia1Telefone] = useState("");
  const [contatoEmergencia2Telefone, setContatoEmergencia2Telefone] = useState("");
  const [contratacao, setContratacao] = useState<"CLT" | "PJ">("CLT");
  const [vinculoOriginal, setVinculoOriginal] = useState<string | null>(null);
  const [temDependente, setTemDependente] = useState(false);
  const [dependentes, setDependentes] = useState<DependenteForm[]>([]);

  useEffect(() => {
    // Chegou pelo botão do e-mail (?liberar=…): troca o código por acesso e só então abre o conteúdo.
    liberarSeVier(token)
      .then((erroLib): Promise<Response | string> => (erroLib ? Promise.resolve(erroLib) : fetch(`/api/convites/token/${token}`)))
      .then(async (res) => {
        if (typeof res === "string") {
          setErroLiberacao(res);
          setEstadoTela("liberacao");
          return;
        }
        if (res.status === 401) {
          setEstadoTela("liberacao");
          return;
        }
        if (!res.ok) {
          setEstadoTela("invalido");
          return;
        }
        const data: {
          nome: string;
          novo: boolean;
          etapa: "carta" | "dados" | "documentos";
          carta?: unknown | null;
          expiraEm: string;
          documentos?: DocumentoEnviado[];
          estrangeiro?: DadosEstrangeiro | null;
          dados: DadosPessoais;
        } = await res.json();
        setNomeColaborador(data.nome);
        setComCarta(Boolean(data.carta));
        if (data.novo && data.nome) setNome(data.nome);
        setVinculoOriginal(data.dados.vinculo ?? null);
        setContratacao(data.dados.vinculo === "PJ" ? "PJ" : "CLT");
        setExpiraEm(data.expiraEm);
        setDocumentosIniciais(data.documentos ?? []);
        setEstrangeiroInicial(data.estrangeiro ?? null);
        setNovo(data.novo);
        const d = data.dados;
        setCpf(d.cpf ?? "");
        setPis(d.pis ?? "");
        setDataNascimento(d.dataNascimento ?? "");
        setCidadeNascimento(d.cidadeNascimento ?? "");
        setUfNascimento(d.ufNascimento ?? "");
        setNomePai(d.nomePai ?? "");
        setNomeMae(d.nomeMae ?? "");
        setTelefone(d.telefone ?? "");
        setSexo(d.sexo ?? "");
        setEmailPessoal(d.emailPessoal ?? "");
        setBanco(d.banco ?? "");
        setAgencia(d.agencia ?? "");
        setConta(d.conta ?? "");
        setCep(d.cep ?? "");
        setUf(d.estado ?? "");
        setCidade(d.cidade ?? "");
        setBairro(d.bairro ?? "");
        setRua(d.rua ?? "");
        setNumero(d.numero ?? "");
        setConjugeNome(d.conjugeNome ?? "");
        setConjugeCpf(d.conjugeCpf ?? "");
        setConjugeNascimento(d.conjugeNascimento ?? "");
        setConjugeSexo(d.conjugeSexo ?? "");
        setRg(d.rg ?? "");
        setRgEmissao(d.rgEmissao ?? "");
        setCpfEmissao(d.cpfEmissao ?? "");
        setPisEmissao(d.pisEmissao ?? "");
        setTituloEleitor(d.tituloEleitor ?? "");
        setTituloEleitorZona(d.tituloEleitorZona ?? "");
        setTituloEleitorSecao(d.tituloEleitorSecao ?? "");
        setTituloEleitorEmissao(d.tituloEleitorEmissao ?? "");
        setCtpsNumero(d.ctpsNumero ?? "");
        setCtpsSerie(d.ctpsSerie ?? "");
        setCtpsUf(d.ctpsUf ?? "");
        setCtpsEmissao(d.ctpsEmissao ?? "");
        setCnhCategoria(d.cnhCategoria ?? "");
        setCnhNumero(d.cnhNumero ?? "");
        setCnhValidade(d.cnhValidade ?? "");
        setCnhEmissao(d.cnhEmissao ?? "");
        setPossuiVeiculoProprio(d.possuiVeiculoProprio ?? "");
        setReservistaSerie(d.reservistaSerie ?? "");
        setReservistaEmissao(d.reservistaEmissao ?? "");
        setDeficiente(d.deficiente ?? "");
        setDeficienciaTipo(d.deficienciaTipo ?? "");
        setNacionalidadePai(d.nacionalidadePai ?? "");
        setNacionalidadeMae(d.nacionalidadeMae ?? "");
        setEscolaridade(d.escolaridade ?? "");
        setTamanhoCamisa(d.tamanhoCamisa ?? "");
        setTamanhoCalca(d.tamanhoCalca ?? "");
        setTamanhoSapato(d.tamanhoSapato ?? "");
        setContatoEmergencia1Nome(d.contatoEmergencia1Nome ?? "");
        setContatoEmergencia1Parentesco(d.contatoEmergencia1Parentesco ?? "");
        setContatoEmergencia2Nome(d.contatoEmergencia2Nome ?? "");
        setContatoEmergencia2Parentesco(d.contatoEmergencia2Parentesco ?? "");
        setContatoEmergencia1Telefone(d.contatoEmergencia1Telefone ?? "");
        setContatoEmergencia2Telefone(d.contatoEmergencia2Telefone ?? "");
        setEstadoTela(data.etapa === "documentos" ? "documentos" : data.etapa === "carta" ? "carta" : "formulario");
      })
      .catch(() => setEstadoTela("invalido"));
  }, [token]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (novo && !nome.trim()) {
      setErro("Informe seu nome completo.");
      return;
    }
    const semNome = temDependente ? dependentes.findIndex((d) => !d.nome.trim()) : -1;
    if (semNome >= 0) {
      setErro(`Dependente ${semNome + 1} · Nome (informe o nome do dependente ou remova esse dependente).`);
      return;
    }
    setSalvando(true);
    try {
      const payload = {
        nome: novo ? nome.trim() : undefined,
        // Só grava o vínculo quando a escolha muda algo: quem já tem outro vínculo (estágio etc.) e fica em CLT não é alterado.
        vinculo: contratacao === "PJ" ? ("PJ" as const) : vinculoOriginal === "PJ" ? ("CLT" as const) : undefined,
        cpf: cpf || null,
        pis: contratacao === "PJ" ? null : pis || null,
        dataNascimento: dataNascimento || null,
        cidadeNascimento: cidadeNascimento || null,
        ufNascimento: ufNascimento || null,
        nomePai: nomePai || null,
        nomeMae: nomeMae || null,
        telefone: telefone || null,
        sexo: sexo || null,
        emailPessoal: emailPessoal || null,
        banco: banco || null,
        agencia: agencia || null,
        conta: conta || null,
        cep: cep || null,
        estado: uf || null,
        cidade: cidade || null,
        bairro: bairro || null,
        rua: rua || null,
        numero: numero || null,
        conjugeNome: conjugeNome || null,
        conjugeCpf: conjugeCpf || null,
        conjugeNascimento: conjugeNascimento || null,
        conjugeSexo: conjugeSexo || null,
        rg: rg || null,
        rgEmissao: rgEmissao || null,
        cpfEmissao: cpfEmissao || null,
        pisEmissao: contratacao === "PJ" ? null : pisEmissao || null,
        tituloEleitor: tituloEleitor || null,
        tituloEleitorZona: tituloEleitorZona || null,
        tituloEleitorSecao: tituloEleitorSecao || null,
        tituloEleitorEmissao: tituloEleitorEmissao || null,
        ctpsNumero: contratacao === "PJ" ? null : ctpsNumero || null,
        ctpsSerie: contratacao === "PJ" ? null : ctpsSerie || null,
        ctpsUf: contratacao === "PJ" ? null : ctpsUf || null,
        ctpsEmissao: contratacao === "PJ" ? null : ctpsEmissao || null,
        cnhCategoria: cnhCategoria || null,
        cnhNumero: cnhNumero || null,
        cnhValidade: cnhValidade || null,
        cnhEmissao: cnhEmissao || null,
        possuiVeiculoProprio: possuiVeiculoProprio || null,
        reservistaSerie: reservistaSerie || null,
        reservistaEmissao: reservistaEmissao || null,
        deficiente: deficiente || null,
        deficienciaTipo: deficiente === "sim" ? deficienciaTipo || null : null,
        nacionalidadePai: nacionalidadePai || null,
        nacionalidadeMae: nacionalidadeMae || null,
        escolaridade: escolaridade || null,
        tamanhoCamisa: tamanhoCamisa || null,
        tamanhoCalca: tamanhoCalca || null,
        tamanhoSapato: tamanhoSapato || null,
        contatoEmergencia1Nome: contatoEmergencia1Nome.trim() || null,
        contatoEmergencia1Parentesco: contatoEmergencia1Parentesco.trim() || null,
        contatoEmergencia2Nome: contatoEmergencia2Nome.trim() || null,
        contatoEmergencia2Parentesco: contatoEmergencia2Parentesco.trim() || null,
        contatoEmergencia1Telefone: contatoEmergencia1Telefone.trim() || null,
        contatoEmergencia2Telefone: contatoEmergencia2Telefone.trim() || null,
        dependentesLista: temDependente
          ? dependentes.map((d) => ({
              nome: d.nome,
              cpf: d.cpf || null,
              sexo: d.sexo || null,
              dataNascimento: d.dataNascimento || null,
              certidaoLivro: d.certidaoLivro || null,
              certidaoFolha: d.certidaoFolha || null,
              certidaoMatricula: d.certidaoMatricula || null,
              certidaoDataEmissao: d.certidaoDataEmissao || null,
            }))
          : [],
      };
      const res = await fetch(`/api/convites/token/${token}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json();
        setErro(descreverErro(data, "Não foi possível salvar."));
        return;
      }
      // Dados já gravados: o RH vê a pessoa agora. Segue para a aba de documentos.
      setEstadoTela("documentos");
      window.scrollTo({ top: 0 });
    } catch {
      setErro("Falha de comunicação com o servidor.");
    } finally {
      setSalvando(false);
    }
  }

  if (estado === "carregando") {
    return <p className="py-10 text-center text-[13px] text-foreground-muted">Carregando…</p>;
  }

  if (estado === "liberacao") {
    return <LiberacaoEmail token={token} erroInicial={erroLiberacao} />;
  }

  if (estado === "invalido") {
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center">
        <span className="text-2xl">🔒</span>
        <p className="text-[14px] font-semibold text-foreground">Link inválido ou expirado</p>
        <p className="max-w-sm text-[12.5px] text-foreground-muted">
          Esse link de cadastro não é mais válido — ele expira 72 horas depois de ser gerado, ou o cadastro já foi finalizado. Peça
          ao RH para enviar um novo.
        </p>
      </div>
    );
  }

  if (estado === "enviado") {
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center">
        <span className="text-2xl">✅</span>
        <p className="text-[14px] font-semibold text-foreground">Cadastro finalizado</p>
        <p className="max-w-sm text-[12.5px] text-foreground-muted">
          Obrigado, {(novo ? nome.trim() : nomeColaborador).split(/\s+/)[0]}. Seus dados e documentos foram recebidos
          pelo RH. Pode fechar esta página.
        </p>
      </div>
    );
  }

  if (estado === "carta") {
    return (
      <div className="flex flex-col gap-3">
        <EtapasConvite atual="carta" comCarta />
        <div>
          <p className="text-[15px] font-bold text-foreground">Etapa 1 · Baixe a sua carta proposta</p>
          <p className="mt-0.5 text-[12.5px] text-foreground-muted">
            Antes de preencher qualquer dado, leia a proposta de trabalho e assine pelo Gov.br. É rápido — são 3 passos:
          </p>
        </div>
        <ol className="flex flex-col gap-2 text-[12.5px] text-foreground">
          <li className="rounded-md border border-hairline bg-surface-page px-3 py-2.5">
            <p className="font-semibold">1. Baixe a carta proposta</p>
            <a
              href={`/api/convites/token/${token}/carta`}
              download
              className="mt-1.5 inline-block rounded-md bg-brand-primary px-3 py-1.5 text-[12.5px] font-semibold text-brand-white hover:bg-brand-primary-800"
            >
              ⬇ Baixar carta proposta (PDF)
            </a>
          </li>
          <li className="rounded-md border border-hairline bg-surface-page px-3 py-2.5">
            <p className="font-semibold">2. Assine com a sua conta Gov</p>
            <p className="text-foreground-muted">
              Acesse o site gov.br e assine o PDF com a sua conta Gov. Depois baixe o arquivo já assinado.
            </p>
          </li>
          <li className="rounded-md border border-hairline bg-surface-page px-3 py-2.5">
            <p className="font-semibold">3. Guarde o PDF assinado</p>
            <p className="text-foreground-muted">
              Você vai devolvê-lo ao RH na <strong>etapa 3</strong>, junto com seus documentos. Nada é enviado agora.
            </p>
          </li>
        </ol>
        {erroCarta && <p className="text-[12px] text-status-danger">{erroCarta}</p>}
        <button
          type="button"
          disabled={confirmandoCarta}
          onClick={() => {
            setErroCarta(null);
            setConfirmandoCarta(true);
            void fetch(`/api/convites/token/${token}/carta`, { method: "POST" })
              .then((r) => {
                if (!r.ok) throw new Error();
                setEstadoTela("formulario");
                window.scrollTo({ top: 0 });
              })
              .catch(() => setErroCarta("Não foi possível continuar agora. Tente de novo."))
              .finally(() => setConfirmandoCarta(false));
          }}
          className="rounded-md bg-brand-primary px-4 py-2 text-[13px] font-semibold text-brand-white hover:bg-brand-primary-800 disabled:opacity-60"
        >
          {confirmandoCarta ? "Aguarde…" : "Já baixei a carta — ir para a etapa 2"}
        </button>
      </div>
    );
  }

  if (estado === "documentos") {
    return (
      <DocumentosEtapa
        token={token}
        expiraEm={expiraEm}
        documentosIniciais={documentosIniciais}
        estrangeiroInicial={estrangeiroInicial}
        contratacao={contratacao}
        comCarta={comCarta}
        novoColaborador={novo}
        onFinalizado={() => setEstadoTela("enviado")}
      />
    );
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <EtapasConvite atual="dados" comCarta={comCarta} />
      <div>
        <p className="text-[15px] font-bold text-foreground">Etapa {comCarta ? 2 : 1} · Preencha seus dados pessoais</p>
        <p className="mt-0.5 text-[12.5px] text-foreground-muted">
          Preencha tudo e clique em &quot;Enviar ao RH&quot; no final. Em seguida você anexa os documentos.
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-[10.5px] font-semibold tracking-wide text-brand-primary-800 uppercase">Tipo de contratação</p>
        <div className="grid grid-cols-2 gap-2">
          {(["CLT", "PJ"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setContratacao(t)}
              className={`rounded-md border px-3 py-2 text-[13px] font-semibold ${
                contratacao === t ? "border-brand-primary bg-brand-primary-050 text-brand-primary-800" : "border-hairline text-foreground-muted"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <p className="text-[12.5px] text-foreground-muted">
        {novo ? (
          "Olá! Você foi convidado a se cadastrar no Portal Recursos Humanos. Preencha seus dados abaixo — o RH completa o restante (cargo, admissão) depois."
        ) : (
          <>
            Olá, <strong className="text-foreground">{nomeColaborador}</strong>. Preencha seus dados pessoais abaixo.
          </>
        )}
      </p>

      <Secao titulo="Dados pessoais" />
      <div className="grid grid-cols-2 gap-2.5">
        {novo && (
          <label className="col-span-2 flex flex-col gap-1">
            <span className="text-[10.5px] font-medium text-foreground-muted">Nome completo</span>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
              className={INPUT_CLASS}
            />
          </label>
        )}
        <Campo label="CPF" value={cpf} onChange={setCpf} />
        <Campo label="CPF · emissão" value={cpfEmissao} onChange={setCpfEmissao} tipo="date" />
        <Campo label="Data de nascimento" value={dataNascimento} onChange={setDataNascimento} tipo="date" />
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px] font-medium text-foreground-muted">Sexo</span>
          <select value={sexo} onChange={(e) => setSexo(e.target.value as "M" | "F" | "")} className={INPUT_CLASS}>
            <option value="">—</option>
            <option value="F">Feminino</option>
            <option value="M">Masculino</option>
          </select>
        </label>
        <Campo label="Cidade de nascimento" value={cidadeNascimento} onChange={setCidadeNascimento} />
        <Campo label="UF de nascimento" value={ufNascimento} onChange={setUfNascimento} />
        <Campo label="Nome do pai" value={nomePai} onChange={setNomePai} />
        <Campo label="Nome da mãe" value={nomeMae} onChange={setNomeMae} />
        <Campo label="Nacionalidade do pai" value={nacionalidadePai} onChange={setNacionalidadePai} />
        <Campo label="Nacionalidade da mãe" value={nacionalidadeMae} onChange={setNacionalidadeMae} />
        <Campo label="Telefone" value={telefone} onChange={setTelefone} />
        <Campo label="E-mail pessoal" value={emailPessoal} onChange={setEmailPessoal} tipo="email" />
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px] font-medium text-foreground-muted">Escolaridade</span>
          <select value={escolaridade} onChange={(e) => setEscolaridade(e.target.value)} className={INPUT_CLASS}>
            <option value="">—</option>
            {ESCOLARIDADE_OPCOES.map((opcao) => (
              <option key={opcao} value={opcao}>
                {opcao}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px] font-medium text-foreground-muted">Deficiente</span>
          <select
            value={deficiente}
            onChange={(e) => setDeficiente(e.target.value as "sim" | "nao" | "")}
            className={INPUT_CLASS}
          >
            <option value="">—</option>
            <option value="nao">Não</option>
            <option value="sim">Sim</option>
          </select>
        </label>
        {deficiente === "sim" && (
          <Campo label="Tipo de deficiência" value={deficienciaTipo} onChange={setDeficienciaTipo} />
        )}
      </div>

      <Secao titulo="Documentos" />
      <div className="grid grid-cols-2 gap-2.5">
        <Campo label="RG" value={rg} onChange={setRg} />
        <Campo label="RG · emissão" value={rgEmissao} onChange={setRgEmissao} tipo="date" />
      </div>
      {contratacao === "CLT" && (
        <div className="grid grid-cols-2 gap-2.5">
          <Campo label="PIS" value={pis} onChange={setPis} />
          <Campo label="PIS · emissão" value={pisEmissao} onChange={setPisEmissao} tipo="date" />
        </div>
      )}
      <div className="grid grid-cols-3 gap-2.5">
        <Campo label="Título de eleitor" value={tituloEleitor} onChange={setTituloEleitor} />
        <Campo label="Zona" value={tituloEleitorZona} onChange={setTituloEleitorZona} />
        <Campo label="Seção" value={tituloEleitorSecao} onChange={setTituloEleitorSecao} />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Campo label="Emissão do título" value={tituloEleitorEmissao} onChange={setTituloEleitorEmissao} tipo="date" />
      </div>
      {contratacao === "CLT" && <Campo label="CTPS" value={ctpsNumero} onChange={setCtpsNumero} />}
      {contratacao === "CLT" && (
        <div className="grid grid-cols-3 gap-2.5">
          <Campo label="CTPS · série" value={ctpsSerie} onChange={setCtpsSerie} />
          <Campo label="CTPS · UF" value={ctpsUf} onChange={(v) => setCtpsUf(v.toUpperCase())} />
          <Campo label="CTPS · emissão" value={ctpsEmissao} onChange={setCtpsEmissao} tipo="date" />
        </div>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <Campo label="CNH · número" value={cnhNumero} onChange={setCnhNumero} />
        <Campo label="CNH · categoria" value={cnhCategoria} onChange={(v) => setCnhCategoria(v.toUpperCase())} />
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <Campo label="CNH · validade" value={cnhValidade} onChange={setCnhValidade} tipo="date" />
        <Campo label="CNH · emissão" value={cnhEmissao} onChange={setCnhEmissao} tipo="date" />
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px] font-medium text-foreground-muted">Possui veículo próprio</span>
          <select
            value={possuiVeiculoProprio}
            onChange={(e) => setPossuiVeiculoProprio(e.target.value as "sim" | "nao" | "")}
            className={INPUT_CLASS}
          >
            <option value="">—</option>
            <option value="nao">Não</option>
            <option value="sim">Sim</option>
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Campo label="Reservista · série" value={reservistaSerie} onChange={setReservistaSerie} />
        <Campo label="Reservista · emissão" value={reservistaEmissao} onChange={setReservistaEmissao} tipo="date" />
      </div>

      <Secao titulo="Uniforme" />
      <div className="grid grid-cols-3 gap-2.5">
        <Campo label="Tamanho de camisa" value={tamanhoCamisa} onChange={setTamanhoCamisa} />
        <Campo label="Tamanho de calça" value={tamanhoCalca} onChange={setTamanhoCalca} />
        <Campo label="Tamanho de sapato" value={tamanhoSapato} onChange={setTamanhoSapato} />
      </div>

      <Secao titulo="Contatos de emergência" />
      <div className="grid grid-cols-3 gap-2.5">
        <Campo label="Contato 1 · nome" value={contatoEmergencia1Nome} onChange={setContatoEmergencia1Nome} />
        <Campo label="Contato 1 · número" value={contatoEmergencia1Telefone} onChange={(v) => setContatoEmergencia1Telefone(v.replace(/\D/g, ""))} />
        <Campo label="Grau de parentesco" value={contatoEmergencia1Parentesco} onChange={setContatoEmergencia1Parentesco} />
        <Campo label="Contato 2 · nome" value={contatoEmergencia2Nome} onChange={setContatoEmergencia2Nome} />
        <Campo label="Contato 2 · número" value={contatoEmergencia2Telefone} onChange={(v) => setContatoEmergencia2Telefone(v.replace(/\D/g, ""))} />
        <Campo label="Grau de parentesco" value={contatoEmergencia2Parentesco} onChange={setContatoEmergencia2Parentesco} />
      </div>

      <Secao titulo="Dados bancários" />
      <div className="grid grid-cols-3 gap-2.5">
        <Campo label="Banco" value={banco} onChange={setBanco} />
        <Campo label="Agência" value={agencia} onChange={setAgencia} />
        <Campo label="Conta" value={conta} onChange={setConta} />
      </div>

      <Secao titulo="Endereço" />
      <div className="grid grid-cols-2 gap-2.5">
        <Campo label="CEP" value={cep} onChange={setCep} />
        <Campo label="Estado" value={uf} onChange={setUf} />
        <Campo label="Cidade" value={cidade} onChange={setCidade} />
        <Campo label="Bairro" value={bairro} onChange={setBairro} />
        <Campo label="Rua" value={rua} onChange={setRua} />
        <Campo label="Número" value={numero} onChange={setNumero} />
      </div>

      <Secao titulo="Cônjuge" />
      <div className="grid grid-cols-2 gap-2.5">
        <Campo label="Nome do cônjuge" value={conjugeNome} onChange={setConjugeNome} />
        <Campo label="CPF do cônjuge" value={conjugeCpf} onChange={setConjugeCpf} />
        <Campo label="Nascimento do cônjuge" value={conjugeNascimento} onChange={setConjugeNascimento} tipo="date" />
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px] font-medium text-foreground-muted">Sexo do cônjuge</span>
          <select
            value={conjugeSexo}
            onChange={(e) => setConjugeSexo(e.target.value as "M" | "F" | "")}
            className={INPUT_CLASS}
          >
            <option value="">—</option>
            <option value="F">Feminino</option>
            <option value="M">Masculino</option>
          </select>
        </label>
      </div>

      <Secao titulo="Dependentes" />
      <div className="flex items-center gap-2">
        <span className="text-[12px] text-foreground-muted">Você tem dependente(s)?</span>
        <button
          type="button"
          onClick={() => setTemDependente(true)}
          className={`rounded border px-3 py-1 text-[12px] font-medium ${
            temDependente ? "border-brand-primary bg-brand-primary-050 text-brand-primary-800" : "border-hairline text-foreground-muted"
          }`}
        >
          Sim
        </button>
        <button
          type="button"
          onClick={() => {
            setTemDependente(false);
            setDependentes([]);
          }}
          className={`rounded border px-3 py-1 text-[12px] font-medium ${
            !temDependente ? "border-brand-primary bg-brand-primary-050 text-brand-primary-800" : "border-hairline text-foreground-muted"
          }`}
        >
          Não
        </button>
      </div>

      {temDependente && (
        <div className="flex flex-col gap-3">
          {dependentes.map((dep, i) => (
            <div key={i} className="rounded-md border border-hairline p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-foreground-muted">Dependente {i + 1}</span>
                <button
                  type="button"
                  onClick={() => setDependentes(dependentes.filter((_, idx) => idx !== i))}
                  className="text-[11px] text-status-danger"
                >
                  Remover
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Campo
                  label="Nome"
                  value={dep.nome}
                  onChange={(v) => setDependentes(dependentes.map((d, idx) => (idx === i ? { ...d, nome: v } : d)))}
                />
                <Campo
                  label="CPF"
                  value={dep.cpf}
                  onChange={(v) => setDependentes(dependentes.map((d, idx) => (idx === i ? { ...d, cpf: v } : d)))}
                />
                <Campo
                  label="Nascimento"
                  tipo="date"
                  value={dep.dataNascimento}
                  onChange={(v) =>
                    setDependentes(dependentes.map((d, idx) => (idx === i ? { ...d, dataNascimento: v } : d)))
                  }
                />
                <label className="flex flex-col gap-1">
                  <span className="text-[10.5px] font-medium text-foreground-muted">Sexo</span>
                  <select
                    value={dep.sexo}
                    onChange={(e) =>
                      setDependentes(
                        dependentes.map((d, idx) => (idx === i ? { ...d, sexo: e.target.value as "M" | "F" | "" } : d)),
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">—</option>
                    <option value="F">Feminino</option>
                    <option value="M">Masculino</option>
                  </select>
                </label>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setDependentes([...dependentes, DEPENDENTE_VAZIO])}
            className="self-start rounded-md border border-hairline px-3 py-1.5 text-[12px] font-medium text-brand-primary-800"
          >
            + Adicionar dependente
          </button>
        </div>
      )}

      {erro && <p className="rounded-md bg-status-danger/10 px-3 py-2 text-[12px] text-status-danger">{erro}</p>}

      <button
        type="submit"
        disabled={salvando}
        className="mt-2 rounded-md bg-brand-primary px-4 py-2 text-[13px] font-semibold text-brand-white transition-colors hover:bg-brand-primary-800 disabled:opacity-60"
      >
        {salvando ? "Enviando…" : "Enviar ao RH"}
      </button>
    </form>
  );
}
