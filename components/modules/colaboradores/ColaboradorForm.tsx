"use client";

import { Fragment, useEffect, useImperativeHandle, useState } from "react";
import type { Colaborador, DeficienteStatus, RateioD365, SexoColaborador, TipoTransporte, Vinculo } from "@/lib/db/colaboradores";
import type { SexoDependente } from "@/lib/db/colaboradorDependentes";
import { RiskCallout } from "@/components/shared/RiskCallout";
import { Modal } from "@/components/shared/Modal";
import { ChecklistAdmissionalPanel } from "./ChecklistAdmissionalPanel";
import { DocumentoFichaEpi } from "@/components/modules/sst/DocumentoFichaEpi";
import { DocumentoFichaExame } from "@/components/modules/sst/DocumentoFichaExame";
import type { FichaExameResumo } from "@/lib/sst/exames";
import { cn } from "@/lib/cn";
import { abreviarNome } from "@/lib/format";
import { SETORES, rotuloSetor } from "@/lib/setores";
import type { DocumentoFicha, FichaResumo } from "@/lib/sst/fichas";
import type { OrigemDocumento } from "@/lib/db/colaboradorDocumentos";
import { descreverErro } from "@/lib/validacao/erroCampos";
import { TIPOS_SAIDA } from "@/lib/folha/movimentacoesTipos";

const INPUT_CLASS =
  "w-full rounded border border-hairline bg-background px-2 py-1 text-[12px] font-light text-foreground placeholder:text-foreground-muted/60 disabled:cursor-not-allowed disabled:border-hairline/70 disabled:bg-surface-page disabled:text-foreground-muted dark:border-brand-neutral/30";

const VINCULOS: Vinculo[] = ["CLT", "CLT-bio", "PJ", "EST", "JÁ"];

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

interface DependenteForm {
  nome: string;
  cpf: string;
  sexo: SexoDependente | "";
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

/** "JOÃO DA SILVA" / "joão da silva" → "João Da Silva" — nome sempre em Maiúsculo e Minúsculo. */
function paraTitleCase(nome: string): string {
  return nome.toLowerCase().replace(/\p{L}+/gu, (palavra) => palavra[0].toUpperCase() + palavra.slice(1));
}

function IconeLapis() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5">
      <path d="M14.85 2.15a1.5 1.5 0 0 1 2.12 0l.88.88a1.5 1.5 0 0 1 0 2.12l-1.1 1.1-3-3 1.1-1.1Zm-2.16 2.16 3 3L6.94 16.06a1 1 0 0 1-.46.26l-3.1.83.83-3.1a1 1 0 0 1 .26-.46L12.7 4.3Z" />
    </svg>
  );
}

interface DocumentoColaborador {
  id: number;
  nome: string;
  url: string;
  enviadoPor: string;
  origem: OrigemDocumento;
  criadoEm: string;
}

/** Lista + upload + exclusão de anexos manuais de uma aba (DP ou SST) — usado nas duas. */
function ListaDocumentosManual({
  colaboradorId,
  origem,
  vazio,
}: {
  colaboradorId: number;
  origem: OrigemDocumento;
  vazio: string;
}) {
  const [documentos, setDocumentos] = useState<DocumentoColaborador[] | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [estrangeiro, setEstrangeiro] = useState<{
    dataNaturalizacao: string | null;
    casadoComBrasileiro: boolean | null;
    filhoComBrasileiro: boolean | null;
    visto: string | null;
  } | null>(null);

  // Respostas do bloco "Estrangeiro" do link de auto-cadastro (só aparecem na aba DP, se a pessoa preencheu).
  useEffect(() => {
    if (origem !== "dp") return;
    fetch(`/api/colaboradores/${colaboradorId}/estrangeiro`)
      .then((r) => r.json())
      .then((d) => setEstrangeiro(d.estrangeiro ?? null))
      .catch(() => setEstrangeiro(null));
  }, [colaboradorId, origem]);

  function carregar() {
    fetch(`/api/colaboradores/${colaboradorId}/documentos?origem=${origem}`)
      .then((r) => r.json())
      .then((d) => setDocumentos(d.documentos ?? []))
      .catch(() => setErro("Não foi possível carregar os documentos."));
  }

  useEffect(carregar, [colaboradorId, origem]);

  async function anexarVarios(arquivos: FileList | File[]) {
    setErro(null);
    setEnviando(true);
    const falhas: string[] = [];
    try {
      for (const arquivo of Array.from(arquivos)) {
        const form = new FormData();
        form.append("arquivo", arquivo);
        form.append("origem", origem);
        try {
          const r = await fetch(`/api/colaboradores/${colaboradorId}/documentos`, { method: "POST", body: form });
          const d = await r.json();
          if (!r.ok) falhas.push(`${arquivo.name}: ${d.erro ?? "falha ao anexar"}`);
        } catch {
          falhas.push(`${arquivo.name}: falha ao anexar`);
        }
      }
      if (falhas.length > 0) setErro(falhas.join(" · "));
    } finally {
      carregar();
      setEnviando(false);
    }
  }

  async function excluir(doc: DocumentoColaborador) {
    if (!window.confirm(`Excluir "${doc.nome}"?`)) return;
    const r = await fetch(`/api/colaboradores/${colaboradorId}/documentos/${doc.id}`, { method: "DELETE" });
    if (!r.ok) {
      window.alert((await r.json()).erro ?? "Não foi possível excluir.");
      return;
    }
    carregar();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold text-foreground-muted uppercase">Documentos</p>
        <label className="cursor-pointer text-[10.5px] font-medium text-brand-primary hover:text-brand-primary-hover">
          {enviando ? "Enviando..." : "+ Anexar"}
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            multiple
            className="hidden"
            disabled={enviando}
            onChange={(e) => {
              const arquivos = e.target.files;
              if (arquivos && arquivos.length > 0) void anexarVarios(arquivos);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {documentos === null ? (
        <p className="text-[10.5px] text-foreground-muted">Carregando...</p>
      ) : documentos.length === 0 ? (
        <p className="text-[10.5px] text-foreground-muted">{vazio}</p>
      ) : (
        <div className="flex flex-col divide-y divide-hairline/70">
          {documentos.map((doc) => (
            <div key={doc.id} className="flex items-center gap-2 py-1">
              <a
                href={`/api/colaboradores/${colaboradorId}/documentos/${doc.id}`}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 flex-1 truncate text-[11px] font-medium text-brand-primary-800 hover:underline"
              >
                📎 {doc.nome}
              </a>
              <button
                type="button"
                onClick={() => void excluir(doc)}
                aria-label={`Excluir ${doc.nome}`}
                className="shrink-0 rounded px-1 py-0.5 text-[11px] text-foreground-muted hover:bg-status-danger-bg hover:text-status-danger"
              >
                🗑
              </button>
            </div>
          ))}
        </div>
      )}
      {estrangeiro && (
        <div className="mt-1 rounded border border-hairline bg-surface-page px-2 py-1.5 text-[10.5px] text-foreground-muted">
          <p className="font-semibold uppercase">Estrangeiro (preenchido pelo colaborador)</p>
          <p>
            Naturalização: {estrangeiro.dataNaturalizacao ? new Date(`${estrangeiro.dataNaturalizacao}T12:00:00`).toLocaleDateString("pt-BR") : "—"}
            {" · "}Casado(a) com brasileiro(a): {estrangeiro.casadoComBrasileiro === null ? "—" : estrangeiro.casadoComBrasileiro ? "Sim" : "Não"}
            {" · "}Filho(a) com brasileiro(a): {estrangeiro.filhoComBrasileiro === null ? "—" : estrangeiro.filhoComBrasileiro ? "Sim" : "Não"}
            {" · "}Visto: {estrangeiro.visto ?? "—"}
          </p>
        </div>
      )}
      {erro && <p className="text-[10.5px] text-status-danger">{erro}</p>}
    </div>
  );
}

/** Fichas de EPI/fardamento do colaborador — contam como documento na aba SST, junto dos anexos manuais. */
function FichasEpiDaAba({ colaboradorId }: { colaboradorId: number }) {
  const [fichas, setFichas] = useState<FichaResumo[] | null>(null);
  const [documento, setDocumento] = useState<DocumentoFicha | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  function carregar() {
    fetch(`/api/sst/epi/fichas?colaboradorId=${colaboradorId}`)
      .then((r) => r.json())
      .then((d) => setFichas(d.fichas ?? []))
      .catch(() => setErro("Não foi possível carregar as fichas de EPI."));
  }

  useEffect(carregar, [colaboradorId]);

  async function abrirDocumento(id: string) {
    const r = await fetch(`/api/sst/epi/fichas/${id}`);
    const d = await r.json();
    if (r.ok) setDocumento(d.documento);
  }

  async function excluir(f: FichaResumo) {
    if (!window.confirm(`Excluir a ficha de ${f.dataEntrega}? ${f.status === "assinada" ? "Já foi assinada." : "O link de assinatura deixa de funcionar."}`))
      return;
    const r = await fetch(`/api/sst/epi/fichas/${f.id}`, { method: "DELETE" });
    if (!r.ok) {
      window.alert((await r.json()).erro ?? "Não foi possível excluir.");
      return;
    }
    carregar();
  }

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <p className="text-[10px] font-semibold text-foreground-muted uppercase">Fichas de EPI e fardamento</p>
        {fichas === null ? (
          <p className="text-[10.5px] text-foreground-muted">Carregando...</p>
        ) : fichas.length === 0 ? (
          <p className="text-[10.5px] text-foreground-muted">Nenhuma ficha registrada ainda.</p>
        ) : (
          <div className="flex flex-col divide-y divide-hairline/70">
            {fichas.map((f) => (
              <div key={f.id} className="flex items-center gap-2 py-1">
                <span className="text-[11px] font-medium text-foreground">{f.dataEntrega || "—"}</span>
                <span className="flex-1 truncate text-[10.5px] font-light text-foreground-muted/80">{f.conteudo}</span>
                {f.status === "assinada" ? (
                  <button
                    type="button"
                    onClick={() => void abrirDocumento(f.id)}
                    className="rounded px-1 py-0.5 text-[13px] text-brand-primary hover:bg-brand-primary-100"
                  >
                    📎
                  </button>
                ) : f.expirada ? (
                  <span className="text-[10.5px] text-status-danger">Expirada</span>
                ) : (
                  <span className="text-[10.5px] text-status-warning">Aguardando</span>
                )}
                <button
                  type="button"
                  onClick={() => void excluir(f)}
                  aria-label={`Excluir ficha de ${f.dataEntrega}`}
                  className="shrink-0 rounded px-1 py-0.5 text-[11px] text-foreground-muted hover:bg-status-danger-bg hover:text-status-danger"
                >
                  🗑
                </button>
              </div>
            ))}
          </div>
        )}
        {erro && <p className="text-[10.5px] text-status-danger">{erro}</p>}
      </div>

      {documento && (
        <Modal
          aberto
          onFechar={() => setDocumento(null)}
          eyebrow="Documento assinado"
          titulo="Ficha de entrega de EPI"
          subtitulo={documento.colaborador.nome}
          largura="40rem"
        >
          <DocumentoFichaEpi documento={documento} anexoHref={`/api/sst/epi/fichas/${documento.id}/anexo`} />
        </Modal>
      )}
    </>
  );
}

const LABEL_TIPO_ASO: Record<string, string> = {
  admissional: "Admissional",
  periodico: "Periódico",
  retorno: "Retorno ao Trabalho",
  demissional: "Demissional",
  alteracao_cargo: "Alteração de Cargo",
};

/**
 * Fichas de exame ocupacional (ASO) do colaborador — só leitura aqui: anexar
 * é lá na Gestão de Exames Ocupacionais (SST), pra não duplicar o mesmo
 * upload em dois lugares.
 */
function FichasExameDaAba({
  colaboradorId,
  nome,
  cargo,
  departamento,
}: {
  colaboradorId: number;
  nome: string;
  cargo: string | null;
  departamento: string | null;
}) {
  const [fichas, setFichas] = useState<FichaExameResumo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [documento, setDocumento] = useState<FichaExameResumo | null>(null);

  function carregar() {
    fetch(`/api/sst/exames/fichas?colaboradorId=${colaboradorId}`)
      .then((r) => r.json())
      .then((d) => setFichas(d.fichas ?? []))
      .catch(() => setErro("Não foi possível carregar as fichas de exame."));
  }

  useEffect(carregar, [colaboradorId]);

  async function excluir(f: { id: string; dataRealizacao: string }) {
    if (!window.confirm(`Excluir o registro de ${f.dataRealizacao}?`)) return;
    const r = await fetch(`/api/sst/exames/fichas/${f.id}`, { method: "DELETE" });
    if (!r.ok) {
      window.alert((await r.json()).erro ?? "Não foi possível excluir.");
      return;
    }
    carregar();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[10px] font-semibold text-foreground-muted uppercase">Documentos ASO</p>
      {fichas === null ? (
        <p className="text-[10.5px] text-foreground-muted">Carregando...</p>
      ) : fichas.length === 0 ? (
        <p className="text-[10.5px] text-foreground-muted">Nenhum documento ASO anexado ainda.</p>
      ) : (
        <div className="flex flex-col divide-y divide-hairline/70">
          {fichas.map((f) => (
            <div key={f.id} className="flex items-center gap-2 py-1">
              <span className="text-[11px] font-medium text-foreground">{f.dataRealizacao || "—"}</span>
              <span className="flex-1 truncate text-[10.5px] font-light text-foreground-muted/80">
                {LABEL_TIPO_ASO[f.tipoAso] ?? f.tipoAso}
              </span>
              <button
                type="button"
                onClick={() => setDocumento(f)}
                title="Ver exames realizados"
                aria-label={`Ver exames do registro de ${f.dataRealizacao}`}
                className="rounded px-1 py-0.5 text-[13px] text-brand-primary hover:bg-brand-primary-100"
              >
                📎
              </button>
              <button
                type="button"
                onClick={() => void excluir(f)}
                aria-label={`Excluir registro de ${f.dataRealizacao}`}
                className="shrink-0 rounded px-1 py-0.5 text-[11px] text-foreground-muted hover:bg-status-danger-bg hover:text-status-danger"
              >
                🗑
              </button>
            </div>
          ))}
        </div>
      )}
      {erro && <p className="text-[10.5px] text-status-danger">{erro}</p>}

      {documento && (
        <Modal
          aberto
          onFechar={() => setDocumento(null)}
          eyebrow="Ficha de exame ocupacional"
          titulo={LABEL_TIPO_ASO[documento.tipoAso] ?? documento.tipoAso}
          subtitulo={nome}
          largura="34rem"
        >
          <DocumentoFichaExame
            ficha={documento}
            colaborador={{ nome, cargo, departamento }}
            anexoHref={`/api/sst/exames/fichas/${documento.id}/anexo`}
          />
        </Modal>
      )}
    </div>
  );
}

/**
 * Duas abas: "Documentos DP" (RG, CNH, comprovante... anexados manualmente) e
 * "Documentos SST" (fichas de EPI/fardamento + documentos ASO — que também
 * são documentos — só leitura, o anexo fica lá no SST). Guardados no
 * Supabase Storage (bucket privado).
 */
function formatarCnpjDigitado(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

export function DocumentosColaboradorPanel({
  colaboradorId,
  nome,
  cargo,
  departamento,
  desligado,
}: {
  desligado: boolean;
  colaboradorId: number;
  nome: string;
  cargo: string | null;
  departamento: string | null;
}) {
  const [aba, setAba] = useState<OrigemDocumento>("dp");

  return (
    <div className="flex flex-col gap-2 rounded border border-hairline bg-surface-page p-2 dark:border-brand-neutral/30">
      <div className="flex gap-1">
        {(
          [
            { id: "dp" as const, label: "Documentos DP" },
            { id: "sst" as const, label: "Documentos SST" },
            ...(desligado ? [{ id: "desl" as const, label: "Documentos DESL" }] : []),
          ]
        ).map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setAba(a.id)}
            className={cn(
              "rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors",
              aba === a.id
                ? "bg-brand-primary-100 text-brand-primary-800"
                : "text-foreground-muted hover:bg-background hover:text-brand-primary",
            )}
          >
            {a.label}
          </button>
        ))}
      </div>

      {aba === "dp" ? (
        <ListaDocumentosManual colaboradorId={colaboradorId} origem="dp" vazio="Nenhum documento anexado ainda." />
      ) : aba === "desl" ? (
        <ListaDocumentosManual
          colaboradorId={colaboradorId}
          origem="desl"
          vazio="Nenhum documento de desligamento anexado ainda (TRCT, FGTS, RSD)."
        />
      ) : (
        <>
          <FichasEpiDaAba colaboradorId={colaboradorId} />
          <div className="border-t border-hairline/70 pt-1.5">
            <FichasExameDaAba colaboradorId={colaboradorId} nome={nome} cargo={cargo} departamento={departamento} />
          </div>
        </>
      )}
    </div>
  );
}

/** Divisor com rótulo em versalete, usado para separar o formulário em blocos temáticos. */

/** Texto de campo numérico: vazio vira null, "0" vira 0. */
function numeroOuNulo(texto: string): number | null {
  if (texto.trim() === "") return null;
  const n = Number(texto.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function Secao({ titulo }: { titulo: string }) {
  return (
    <p className="mt-1 border-t border-hairline pt-2 text-[10px] font-semibold tracking-wide text-brand-primary-800 uppercase dark:border-brand-neutral/30">
      {titulo}
    </p>
  );
}

/**
 * Gera um link de auto-cadastro. Com colaborador já salvo (`colaboradorId`
 * número), a pessoa só completa os dados pessoais dela (CPF, endereço, banco,
 * cônjuge, dependentes). Sem colaborador ainda (`colaboradorId: null`), a
 * pessoa preenche TUDO do zero, inclusive o nome — o cadastro é criado no
 * Quadro só quando ela envia (cargo, salário e admissão ficam pendentes pro
 * RH completar depois, de propósito: quem se autocadastra não decide isso).
 * O link expira em 72h. A pessoa envia os dados (o cadastro já aparece no
 * Quadro) e em seguida anexa os documentos pessoais; ao finalizar, o link
 * deixa de funcionar — ver app/api/convites/route.ts e app/convite/[token].
 */
function EnviarConviteBox({ colaboradorId }: { colaboradorId: number | null }) {
  const [email, setEmail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [enviandoEmail, setEnviandoEmail] = useState(false);
  const [envio, setEnvio] = useState<{ para: string | null; erro: string | null } | null>(null);
  // Dados da carta proposta (só no link de colaborador novo): vão no PDF que a pessoa baixa na 1ª etapa.
  const [nomeCandidato, setNomeCandidato] = useState("");
  const [cargo, setCargo] = useState("");
  const [setor, setSetor] = useState("");
  const [localBase, setLocalBase] = useState("Lauro de Freitas");
  const [dataAdmissao, setDataAdmissao] = useState("");
  const [salario, setSalario] = useState("");

  async function gerar() {
    setErro(null);
    if (!email.trim()) {
      setErro("Informe o e-mail da pessoa.");
      return;
    }
    let carta: Record<string, unknown> | undefined;
    if (colaboradorId === null) {
      const salarioNum = Number(salario.replace(/\./g, "").replace(",", "."));
      if (!cargo.trim() || !setor.trim() || !localBase.trim() || !dataAdmissao || !(salarioNum > 0)) {
        setErro("Preencha cargo, setor, local base, data de admissão e salário: eles vão na carta proposta.");
        return;
      }
      carta = {
        nomeCandidato: nomeCandidato.trim() || undefined,
        cargo: cargo.trim(),
        setor: setor.trim(),
        localBase: localBase.trim(),
        dataAdmissao,
        salarioMensal: salarioNum,
      };
    }
    setEnviando(true);
    try {
      const res = await fetch("/api/convites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ colaboradorId, email, carta }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro ?? "Não foi possível gerar o link.");
        return;
      }
      setLink(data.link);
      setToken(data.token);
      setCopiado(false);
      setEnvio(null);
    } finally {
      setEnviando(false);
    }
  }

  async function enviarPorEmail() {
    if (!token) return;
    setEnviandoEmail(true);
    setEnvio(null);
    try {
      const res = await fetch(`/api/convites/${token}/enviar-email`, { method: "POST" });
      const data = await res.json();
      setEnvio({ para: data.emailEnviadoPara ?? null, erro: data.erroEmail ?? null });
    } catch {
      setEnvio({ para: null, erro: "Não foi possível enviar o e-mail agora." });
    } finally {
      setEnviandoEmail(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5 rounded border border-hairline bg-surface-page p-2 dark:border-brand-neutral/30">
      <p className="text-[10.5px] font-semibold text-brand-primary-800 uppercase">
        {colaboradorId === null ? "Link de auto-cadastro (colaborador novo)" : "Link de auto-cadastro (dados pessoais)"}
      </p>
      {colaboradorId === null && (
        <p className="text-[10.5px] text-foreground-muted">
          Informe o e-mail pessoal (ou corporativo, se já for alguém de dentro) e os dados da carta proposta. A pessoa
          segue 3 etapas pelo link: 1) baixa a carta e assina no Gov.br, 2) preenche os dados pessoais, 3) anexa os
          documentos e devolve a carta assinada. O cadastro é criado no Quadro quando ela enviar os dados.
        </p>
      )}
      {colaboradorId === null && !link && (
        <div className="grid grid-cols-2 gap-1.5">
          <p className="col-span-2 mt-1 text-[10px] font-semibold tracking-wide text-foreground-muted uppercase">
            Dados da carta proposta
          </p>
          <label className="col-span-2 flex flex-col gap-0.5 text-[10.5px] text-foreground-muted">
            Nome do candidato (opcional)
            <input value={nomeCandidato} onChange={(e) => setNomeCandidato(e.target.value)} className={INPUT_CLASS} />
          </label>
          <label className="flex flex-col gap-0.5 text-[10.5px] text-foreground-muted">
            Cargo
            <input value={cargo} onChange={(e) => setCargo(e.target.value)} className={INPUT_CLASS} />
          </label>
          <label className="flex flex-col gap-0.5 text-[10.5px] text-foreground-muted">
            Setor
            <input value={setor} onChange={(e) => setSetor(e.target.value)} className={INPUT_CLASS} />
          </label>
          <label className="col-span-2 flex flex-col gap-0.5 text-[10.5px] text-foreground-muted">
            Local base de atuação
            <input value={localBase} onChange={(e) => setLocalBase(e.target.value)} className={INPUT_CLASS} />
          </label>
          <label className="flex flex-col gap-0.5 text-[10.5px] text-foreground-muted">
            Data de admissão
            <input type="date" value={dataAdmissao} onChange={(e) => setDataAdmissao(e.target.value)} className={INPUT_CLASS} />
          </label>
          <label className="flex flex-col gap-0.5 text-[10.5px] text-foreground-muted">
            Salário fixo mensal (R$)
            <input
              inputMode="decimal"
              value={salario}
              onChange={(e) => setSalario(e.target.value)}
              placeholder="ex.: 3.500,00"
              className={INPUT_CLASS}
            />
          </label>
        </div>
      )}
      {link ? (
        <div className="flex flex-col gap-1">
          <p className="text-[10.5px] text-foreground-muted">
            Válido por 72 horas. Envie pra pessoa por onde preferir:
          </p>
          <div className="flex items-center gap-1.5">
            <input readOnly value={link} className={`${INPUT_CLASS} truncate`} onFocus={(e) => e.target.select()} />
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(link);
                setCopiado(true);
              }}
              className="shrink-0 rounded border border-hairline px-2 py-1 text-[11px] font-medium text-brand-primary-800 hover:bg-background"
            >
              {copiado ? "Copiado!" : "Copiar"}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void enviarPorEmail()}
              disabled={enviandoEmail}
              className="self-start text-[10.5px] font-medium text-brand-primary-800 underline disabled:opacity-50"
            >
              {enviandoEmail ? "Enviando..." : "Enviar por e-mail"}
            </button>
            <button
              type="button"
              onClick={() => {
                setLink(null);
                setToken(null);
                setEnvio(null);
              }}
              className="self-start text-[10.5px] text-foreground-muted underline"
            >
              Gerar outro link
            </button>
          </div>
          {envio?.para && (
            <p className="text-[10.5px] text-status-success">✓ E-mail enviado para {envio.para}.</p>
          )}
          {envio?.erro && (
            <p className="text-[10.5px] text-status-danger">{envio.erro}</p>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="e-mail da pessoa"
            className={INPUT_CLASS}
          />
          <button
            type="button"
            disabled={enviando}
            onClick={() => void gerar()}
            className="shrink-0 rounded bg-brand-primary px-2.5 py-1 text-[11px] font-medium text-brand-white hover:bg-brand-primary-800 disabled:opacity-60"
          >
            {enviando ? "Gerando..." : "Gerar link"}
          </button>
        </div>
      )}
      {erro && <p className="text-[10.5px] text-status-danger">{erro}</p>}
    </div>
  );
}

export interface AcoesColaboradorForm {
  desligar: () => void;
  excluir: () => void;
}

interface Props {
  colaboradores: Colaborador[];
  /** Presente = edição de um colaborador existente; ausente = cadastro novo. */
  colaboradorEditando?: Colaborador;
  onSalvo: () => void;
  onCancelar: () => void;
  /** Dentro do modal de perfil: Documentos e link de autocadastro vivem no cabeçalho/abas do modal, não aqui. */
  modoPerfil?: boolean;
  /** Permite ao modal de perfil (menu ⋮) acionar Desligar/Excluir do formulário. */
  acoesRef?: React.Ref<AcoesColaboradorForm>;
}

const DOCS_RESCISAO = ["TRCT", "FGTS", "RSD"] as const;
type DocRescisao = (typeof DOCS_RESCISAO)[number];

export function ColaboradorForm({ colaboradores, colaboradorEditando, onSalvo, onCancelar, modoPerfil = false, acoesRef }: Props) {
  const [setoresExtras, setSetoresExtras] = useState<string[]>([]);
  useEffect(() => {
    void fetch("/api/setores")
      .then((r) => r.json())
      .then((d: { extras?: string[] }) => setSetoresExtras(d.extras ?? []))
      .catch(() => {});
  }, []);
  const editando = colaboradorEditando;

  // Dados pessoais
  const [nome, setNome] = useState(editando?.nome ?? "");
  const [cpf, setCpf] = useState(editando?.cpf ?? "");
  const [cpfEmissao, setCpfEmissao] = useState(editando?.cpfEmissao ?? "");
  const [rg, setRg] = useState(editando?.rg ?? "");
  const [rgEmissao, setRgEmissao] = useState(editando?.rgEmissao ?? "");
  const [pis, setPis] = useState(editando?.pis ?? "");
  const [pisEmissao, setPisEmissao] = useState(editando?.pisEmissao ?? "");
  const [dataNascimento, setDataNascimento] = useState(editando?.dataNascimento ?? "");
  const [cidadeNascimento, setCidadeNascimento] = useState(editando?.cidadeNascimento ?? "");
  const [ufNascimento, setUfNascimento] = useState(editando?.ufNascimento ?? "");
  const [nomePai, setNomePai] = useState(editando?.nomePai ?? "");
  const [nomeMae, setNomeMae] = useState(editando?.nomeMae ?? "");
  const [nacionalidadePai, setNacionalidadePai] = useState(editando?.nacionalidadePai ?? "");
  const [nacionalidadeMae, setNacionalidadeMae] = useState(editando?.nacionalidadeMae ?? "");
  const [telefone, setTelefone] = useState(editando?.telefone ?? "");
  const [sexo, setSexo] = useState<SexoColaborador | "">(editando?.sexo ?? "");
  const [emailPessoal, setEmailPessoal] = useState(editando?.emailPessoal ?? "");
  const [escolaridade, setEscolaridade] = useState(editando?.escolaridade ?? "");
  const [deficiente, setDeficiente] = useState<DeficienteStatus | "">(editando?.deficiente ?? "");
  const [deficienciaTipo, setDeficienciaTipo] = useState(editando?.deficienciaTipo ?? "");
  const [tituloEleitor, setTituloEleitor] = useState(editando?.tituloEleitor ?? "");
  const [tituloEleitorZona, setTituloEleitorZona] = useState(editando?.tituloEleitorZona ?? "");
  const [tituloEleitorSecao, setTituloEleitorSecao] = useState(editando?.tituloEleitorSecao ?? "");
  const [tituloEleitorEmissao, setTituloEleitorEmissao] = useState(editando?.tituloEleitorEmissao ?? "");
  const [ctpsNumero, setCtpsNumero] = useState(editando?.ctpsNumero ?? "");
  const [ctpsSerie, setCtpsSerie] = useState(editando?.ctpsSerie ?? "");
  const [ctpsUf, setCtpsUf] = useState(editando?.ctpsUf ?? "");
  const [ctpsEmissao, setCtpsEmissao] = useState(editando?.ctpsEmissao ?? "");
  const [cnhCategoria, setCnhCategoria] = useState(editando?.cnhCategoria ?? "");
  const [cnhNumero, setCnhNumero] = useState(editando?.cnhNumero ?? "");
  const [cnhValidade, setCnhValidade] = useState(editando?.cnhValidade ?? "");
  const [cnhEmissao, setCnhEmissao] = useState(editando?.cnhEmissao ?? "");
  const [possuiVeiculoProprio, setPossuiVeiculoProprio] = useState<DeficienteStatus | "">(editando?.possuiVeiculoProprio ?? "");
  const [reservistaSerie, setReservistaSerie] = useState(editando?.reservistaSerie ?? "");
  const [reservistaEmissao, setReservistaEmissao] = useState(editando?.reservistaEmissao ?? "");
  const [tamanhoCamisa, setTamanhoCamisa] = useState(editando?.tamanhoCamisa ?? "");
  const [tamanhoCalca, setTamanhoCalca] = useState(editando?.tamanhoCalca ?? "");
  const [tamanhoSapato, setTamanhoSapato] = useState(editando?.tamanhoSapato ?? "");

  // Dados profissionais
  const [email, setEmail] = useState(editando?.email ?? "");
  const [cargo, setCargo] = useState(editando?.cargo ?? "");
  const [departamento, setDepartamento] = useState(editando?.departamento ?? "");
  const [vinculo, setVinculo] = useState<Vinculo | "">(editando?.vinculo ?? "CLT");
  const [cbo, setCbo] = useState(editando?.cbo ?? "");
  const [matricula, setMatricula] = useState(editando?.matricula ?? "");
  const [gestorId, setGestorId] = useState(editando?.gestorId ? String(editando.gestorId) : "");
  const [salarioBase, setSalarioBase] = useState(editando ? String(editando.salarioBase) : "");
  const [horario, setHorario] = useState(editando?.horario ?? "");
  const [dataAdmissao, setDataAdmissao] = useState(editando?.dataAdmissao ?? "");

  // Dados bancários
  const [banco, setBanco] = useState(editando?.banco ?? "");
  const [agencia, setAgencia] = useState(editando?.agencia ?? "");
  const [conta, setConta] = useState(editando?.conta ?? "");

  // Benefícios (VT/VM + VA)
  const [alimentacaoValor, setAlimentacaoValor] = useState(
    editando?.alimentacaoValor ? String(editando.alimentacaoValor) : "",
  );
  const [odontologicoValor, setOdontologicoValor] = useState(
    editando?.odontologicoValor ? String(editando.odontologicoValor) : "",
  );
  const [auxilioEducacaoValor, setAuxilioEducacaoValor] = useState(
    editando?.auxilioEducacaoValor ? String(editando.auxilioEducacaoValor) : "",
  );
  const [tipoTransporte, setTipoTransporte] = useState<TipoTransporte>(editando?.tipoTransporte ?? "vt_diario");

  // Um campo só na tela, duas colunas no banco: VT é valor de um dia útil, VM é
  // valor fixo do mês, e cada um entra numa conta diferente. O campo carrega o
  // valor da coluna que corresponde ao tipo escolhido.
  // O VM pode ser cadastrado por dia útil ou como fixo mensal. O DP raciocina
  // por dia ("o Iago recebe 18 por dia"), e é assim que as férias podem ser
  // abatidas em dias; o fixo continua existindo para quem já está cadastrado
  // desse jeito, e para casos em que o valor do mês não vem de uma diária.
  const [vmPorDia, setVmPorDia] = useState(
    editando?.tipoTransporte === "vm_fixo" ? editando.valorTransporteDia !== null : true,
  );
  const [valorTransporte, setValorTransporte] = useState(() => {
    const atual =
      editando?.tipoTransporte === "vm_fixo"
        ? (editando.valorTransporteDia ?? editando.valorTransporteFixo)
        : editando?.valorTransporteDia;
    return atual ? String(atual) : "";
  });

  // Endereço
  const [cep, setCep] = useState(editando?.cep ?? "");
  const [estado, setEstado] = useState(editando?.estado ?? "");
  const [cidade, setCidade] = useState(editando?.cidade ?? "");
  const [bairro, setBairro] = useState(editando?.bairro ?? "");
  const [rua, setRua] = useState(editando?.rua ?? "");
  const [numero, setNumero] = useState(editando?.numero ?? "");

  // Cônjuge
  const [conjugeNome, setConjugeNome] = useState(editando?.conjugeNome ?? "");
  const [conjugeCpf, setConjugeCpf] = useState(editando?.conjugeCpf ?? "");
  const [conjugeNascimento, setConjugeNascimento] = useState(editando?.conjugeNascimento ?? "");
  const [conjugeSexo, setConjugeSexo] = useState<SexoColaborador | "">(editando?.conjugeSexo ?? "");

  // Adicionais
  const [periculosidade, setPericulosidade] = useState(
    editando?.periculosidadePercentual != null ? String(editando.periculosidadePercentual) : "",
  );
  const [insalubridade, setInsalubridade] = useState(
    editando?.insalubridadePercentual != null ? String(editando.insalubridadePercentual) : "",
  );
  const [adicionalFixo, setAdicionalFixo] = useState(
    editando?.adicionalFixo != null ? String(editando.adicionalFixo) : "",
  );
  const [adicionalFixoDescricao, setAdicionalFixoDescricao] = useState(editando?.adicionalFixoDescricao ?? "");
  const [dataFimContrato, setDataFimContrato] = useState(editando?.dataFimContrato ?? "");

  const desligado = editando?.status === "desligado";

  /**
   * Exclusão definitiva, para o cadastro criado por engano. Diferente de
   * desligar: aqui não sobra nada. A API recusa quem tem histórico e devolve o
   * motivo, então a confirmação daqui não precisa fingir que sabe o que existe
   * amarrado à pessoa.
   */
  async function handleExcluir() {
    if (!editando) return;
    const confirmou = window.confirm(
      `Excluir ${editando.nome.trim()} definitivamente?\n\n` +
        "O cadastro some do portal e não há como recuperar. Se a pessoa saiu da empresa, o certo é " +
        "“Desligar colaborador”, que preserva férias e folha já apuradas.",
    );
    if (!confirmou) return;

    setErroExcluir(null);
    setExcluindo(true);
    try {
      const url = `/api/colaboradores/${editando.id}/excluir`;
      let res = await fetch(url, { method: "POST" });
      let data = (await res.json().catch(() => ({}))) as { erro?: string; exigeConfirmacao?: boolean };
      // Tem histórico ligado: a API recusou e listou o que existe. Pergunta de novo, com o
      // que será perdido; só se o RH confirmar repete o pedido autorizando apagar tudo.
      if (res.status === 409 && data.exigeConfirmacao) {
        const certeza = window.confirm(
          `${data.erro}

Tem certeza que deseja excluir mesmo assim?

` +
            "Tudo isso será APAGADO junto com o cadastro — férias, folha já fechada e demais registros — " +
            "e não há como recuperar.",
        );
        if (!certeza) return;
        res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ forcar: true }) });
        data = (await res.json().catch(() => ({}))) as { erro?: string };
      }
      if (!res.ok) {
        setErroExcluir(data.erro ?? "Erro ao excluir o colaborador.");
        return;
      }
      onSalvo();
    } catch {
      setErroExcluir("Falha de comunicação com o servidor.");
    } finally {
      setExcluindo(false);
    }
  }
  const [desligando, setDesligando] = useState(false);
  const [dataDesligamento, setDataDesligamento] = useState(editando?.dataDesligamento ?? "");
  const [valorRescisao, setValorRescisao] = useState(editando?.valorRescisao ? String(editando.valorRescisao) : "");
  const [valorFgts, setValorFgts] = useState(editando?.valorFgts ? String(editando.valorFgts) : "");
  const [rateioD365, setRateioD365] = useState<RateioD365 | "">(editando?.rateioD365 ?? "");
  const [motivoDesligamento, setMotivoDesligamento] = useState(editando?.motivoDesligamento ?? "");
  const [tipoDesligamento, setTipoDesligamento] = useState(editando?.tipoDesligamento ?? "");
  const [fezExameDemissional, setFezExameDemissional] = useState(false);
  const [dataExameDemissional, setDataExameDemissional] = useState("");
  const [anexoExameDemissional, setAnexoExameDemissional] = useState<File | null>(null);
  // Documentos da rescisão (opcionais) — vão para Documentos DP do colaborador.
  const [docsRescisao, setDocsRescisao] = useState<Record<DocRescisao, File | null>>({ TRCT: null, FGTS: null, RSD: null });

  const [excluindo, setExcluindo] = useState(false);
  const [erroExcluir, setErroExcluir] = useState<string | null>(null);
  useImperativeHandle(acoesRef, () => ({ desligar: () => setDesligando(true), excluir: () => void handleExcluir() }));

  const [temDependente, setTemDependente] = useState(false);
  const [dependentesForm, setDependentesForm] = useState<DependenteForm[]>([]);

  /** Colaborador existente abre travado — só fica editável depois de clicar no lápis. Cadastro novo já nasce editável. */
  const [modoEdicao, setModoEdicao] = useState(false);
  const bloqueado = Boolean(editando) && !modoEdicao;
  const [mostrarDocumentos, setMostrarDocumentos] = useState(false);
  const [mostrarChecklist, setMostrarChecklist] = useState(false);
  const [contatoEmergencia1Nome, setContatoEmergencia1Nome] = useState(editando?.contatoEmergencia1Nome ?? "");
  const [contatoEmergencia1Parentesco, setContatoEmergencia1Parentesco] = useState(editando?.contatoEmergencia1Parentesco ?? "");
  const [contatoEmergencia2Nome, setContatoEmergencia2Nome] = useState(editando?.contatoEmergencia2Nome ?? "");
  const [contatoEmergencia2Parentesco, setContatoEmergencia2Parentesco] = useState(editando?.contatoEmergencia2Parentesco ?? "");
  const [contatoEmergencia1Telefone, setContatoEmergencia1Telefone] = useState(editando?.contatoEmergencia1Telefone ?? "");
  const [contatoEmergencia2Telefone, setContatoEmergencia2Telefone] = useState(editando?.contatoEmergencia2Telefone ?? "");
  const [pjCnpj, setPjCnpj] = useState(editando?.pjCnpj ?? "");
  const [pjNomeEmpresarial, setPjNomeEmpresarial] = useState(editando?.pjNomeEmpresarial ?? "");
  const [pjTitulo, setPjTitulo] = useState(editando?.pjTitulo ?? "");
  const [pjCodigoAtividade, setPjCodigoAtividade] = useState(editando?.pjCodigoAtividade ?? "");
  const [pjDescricaoAtividade, setPjDescricaoAtividade] = useState(editando?.pjDescricaoAtividade ?? "");
  const [pjDataInscricao, setPjDataInscricao] = useState(editando?.pjDataInscricao ?? "");

  useEffect(() => {
    if (!editando) return;
    let cancelado = false;
    fetch(`/api/colaboradores/${editando.id}/dependentes`)
      .then((res) => res.json())
      .then((data: { dependentes?: Array<Record<string, unknown>> }) => {
        if (cancelado) return;
        const itens = (data.dependentes ?? []).map(
          (d): DependenteForm => ({
            nome: String(d.nome ?? ""),
            cpf: String(d.cpf ?? ""),
            sexo: (d.sexo as SexoDependente | null) ?? "",
            dataNascimento: String(d.dataNascimento ?? ""),
            certidaoLivro: String(d.certidaoLivro ?? ""),
            certidaoFolha: String(d.certidaoFolha ?? ""),
            certidaoMatricula: String(d.certidaoMatricula ?? ""),
            certidaoDataEmissao: String(d.certidaoDataEmissao ?? ""),
          }),
        );
        if (itens.length > 0) {
          setDependentesForm(itens);
          setTemDependente(true);
        }
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [editando]);

  function atualizarDependente<K extends keyof DependenteForm>(indice: number, campo: K, valor: DependenteForm[K]) {
    setDependentesForm((atual) => atual.map((d, i) => (i === indice ? { ...d, [campo]: valor } : d)));
  }

  function adicionarDependente() {
    setDependentesForm((atual) => [...atual, DEPENDENTE_VAZIO]);
  }

  function removerDependente(indice: number) {
    setDependentesForm((atual) => atual.filter((_, i) => i !== indice));
  }

  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      const dependentesLista = temDependente
        ? dependentesForm
            .filter((d) => d.nome.trim())
            .map((d) => ({
              nome: paraTitleCase(d.nome),
              cpf: d.cpf || null,
              sexo: d.sexo || null,
              dataNascimento: d.dataNascimento || null,
              certidaoLivro: d.certidaoLivro || null,
              certidaoFolha: d.certidaoFolha || null,
              certidaoMatricula: d.certidaoMatricula || null,
              certidaoDataEmissao: d.certidaoDataEmissao || null,
            }))
        : [];
      const payload = {
        nome: paraTitleCase(nome),
        cpf: cpf || null,
        cpfEmissao: cpfEmissao || null,
        rg: rg || null,
        rgEmissao: rgEmissao || null,
        pis: pis || null,
        pisEmissao: pisEmissao || null,
        dataNascimento: dataNascimento || null,
        cidadeNascimento: cidadeNascimento || null,
        ufNascimento: ufNascimento || null,
        nomePai: nomePai ? paraTitleCase(nomePai) : null,
        nomeMae: nomeMae ? paraTitleCase(nomeMae) : null,
        nacionalidadePai: nacionalidadePai ? paraTitleCase(nacionalidadePai) : null,
        nacionalidadeMae: nacionalidadeMae ? paraTitleCase(nacionalidadeMae) : null,
        escolaridade: escolaridade || null,
        deficiente: deficiente || null,
        // Sem status "sim" selecionado, o tipo não faz sentido — evita ficar
        // um texto órfão salvo se a pessoa preencheu o tipo e depois voltou o
        // campo pra "Não" sem apagar o texto.
        deficienciaTipo: deficiente === "sim" ? deficienciaTipo || null : null,
        telefone: telefone || null,
        sexo: sexo || null,
        emailPessoal: emailPessoal || null,
        email: email || null,
        cargo: cargo || null,
        departamento: departamento || null,
        vinculo: vinculo || null,
        cbo: cbo || null,
        matricula: matricula.trim() || null,
        contatoEmergencia1Nome: contatoEmergencia1Nome.trim() || null,
        contatoEmergencia1Parentesco: contatoEmergencia1Parentesco.trim() || null,
        contatoEmergencia2Nome: contatoEmergencia2Nome.trim() || null,
        contatoEmergencia2Parentesco: contatoEmergencia2Parentesco.trim() || null,
        contatoEmergencia1Telefone: contatoEmergencia1Telefone.trim() || null,
        contatoEmergencia2Telefone: contatoEmergencia2Telefone.trim() || null,
        pjCnpj: pjCnpj.trim() || null,
        pjNomeEmpresarial: pjNomeEmpresarial.trim() || null,
        pjTitulo: pjTitulo.trim() || null,
        pjCodigoAtividade: pjCodigoAtividade.trim() || null,
        pjDescricaoAtividade: pjDescricaoAtividade.trim() || null,
        pjDataInscricao: pjDataInscricao.trim() || null,
        gestorId: gestorId ? Number(gestorId) : null,
        salarioBase: Number(salarioBase),
        horario: horario || null,
        dataAdmissao,
        banco: banco || null,
        agencia: agencia || null,
        conta: conta || null,
        alimentacaoValor: alimentacaoValor ? Number(alimentacaoValor) : null,
        odontologicoValor: odontologicoValor ? Number(odontologicoValor) : null,
        auxilioEducacaoValor: auxilioEducacaoValor ? Number(auxilioEducacaoValor) : null,
        tipoTransporte,
        // A coluna do outro tipo vai a null de propósito: quem passa a receber
        // VT não pode continuar com um valor de VM pendurado no cadastro, senão
        // o número sobra ali sem ninguém saber a qual benefício pertence.
        // Zero é um valor, não "campo vazio": significa que a pessoa não recebe
        // transporte, e é diferente de null, que significa "ninguém informou" e
        // faz o cálculo cair na tarifa da cidade.
        valorTransporteDia:
          tipoTransporte === "vt_diario" || (tipoTransporte === "vm_fixo" && vmPorDia)
            ? numeroOuNulo(valorTransporte)
            : null,
        valorTransporteFixo:
          tipoTransporte === "vm_fixo" && !vmPorDia ? numeroOuNulo(valorTransporte) : null,
        cep: cep || null,
        estado: estado || null,
        cidade: cidade || null,
        bairro: bairro || null,
        rua: rua || null,
        numero: numero || null,
        conjugeNome: conjugeNome ? paraTitleCase(conjugeNome) : null,
        conjugeCpf: conjugeCpf || null,
        conjugeNascimento: conjugeNascimento || null,
        conjugeSexo: conjugeSexo || null,
        tituloEleitor: tituloEleitor || null,
        tituloEleitorZona: tituloEleitorZona || null,
        tituloEleitorSecao: tituloEleitorSecao || null,
        tituloEleitorEmissao: tituloEleitorEmissao || null,
        ctpsNumero: ctpsNumero || null,
        ctpsSerie: ctpsSerie || null,
        ctpsUf: ctpsUf || null,
        ctpsEmissao: ctpsEmissao || null,
        cnhCategoria: cnhCategoria || null,
        cnhNumero: cnhNumero || null,
        cnhValidade: cnhValidade || null,
        cnhEmissao: cnhEmissao || null,
        possuiVeiculoProprio: possuiVeiculoProprio || null,
        reservistaSerie: reservistaSerie || null,
        reservistaEmissao: reservistaEmissao || null,
        tamanhoCamisa: tamanhoCamisa || null,
        tamanhoCalca: tamanhoCalca || null,
        tamanhoSapato: tamanhoSapato || null,
        rateioD365: rateioD365 || null,
        periculosidadePercentual: periculosidade ? Number(periculosidade) : null,
        insalubridadePercentual: insalubridade ? Number(insalubridade) : null,
        adicionalFixo: adicionalFixo ? Number(adicionalFixo) : null,
        adicionalFixoDescricao: adicionalFixoDescricao || null,
        dataFimContrato: vinculo === "JÁ" || vinculo === "EST" ? dataFimContrato || null : null,
        dependentesLista,
        ...(desligado
          ? {
              status: "desligado" as const,
              dataDesligamento: dataDesligamento || null,
              motivoDesligamento: motivoDesligamento || null,
              tipoDesligamento: tipoDesligamento || null,
              valorRescisao: valorRescisao ? Number(valorRescisao) : null,
              valorFgts: valorFgts ? Number(valorFgts) : null,
            }
          : {}),
      };
      const res = await fetch(editando ? `/api/colaboradores/${editando.id}` : "/api/colaboradores", {
        method: editando ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(descreverErro(data, "Erro ao salvar colaborador."));
        return;
      }
      const falhas: string[] = [];
      for (const tipo of DOCS_RESCISAO) {
        const arquivo = docsRescisao[tipo];
        if (!arquivo) continue;
        const envio = new FormData();
        envio.append("arquivo", new File([arquivo], `${tipo} - ${arquivo.name}`, { type: arquivo.type }));
        envio.append("origem", "desl");
        const r = await fetch(`/api/colaboradores/${editando?.id}/documentos`, { method: "POST", body: envio });
        if (!r.ok) falhas.push(`${tipo} (${(await r.json().catch(() => ({}))).erro ?? "erro"})`);
      }
      if (falhas.length > 0) {
        setErro(`Colaborador desligado, mas não foi possível anexar: ${falhas.join("; ")}. Anexe em Documentos DESL.`);
        return;
      }
      onSalvo();
    } catch {
      setErro("Falha de comunicação com o servidor.");
    } finally {
      setSalvando(false);
    }
  }

  async function handleConfirmarDesligamento(e: React.FormEvent) {
    e.preventDefault();
    if (!editando) return;
    setErro(null);
    if (fezExameDemissional && !anexoExameDemissional) {
      setErro("Anexe o PDF do exame demissional ou marque \"Não\".");
      return;
    }
    if (fezExameDemissional && anexoExameDemissional?.type !== "application/pdf") {
      setErro("O exame demissional deve ser um PDF.");
      return;
    }
    setSalvando(true);
    try {
      // Sobe o PDF antes de desligar: se falhar, nada foi alterado.
      let anexo: { url: string; nome: string } | null = null;
      if (fezExameDemissional && anexoExameDemissional) {
        const form = new FormData();
        form.append("arquivo", anexoExameDemissional);
        const up = await fetch("/api/sst/exames/anexo", { method: "POST", body: form });
        const upDados = await up.json();
        if (!up.ok) {
          setErro(upDados.erro ?? "Falha ao anexar o exame demissional.");
          return;
        }
        anexo = { url: upDados.url, nome: upDados.nome };
      }
      const res = await fetch(`/api/colaboradores/${editando.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "desligado",
          dataDesligamento,
          motivoDesligamento: motivoDesligamento || null,
          tipoDesligamento: tipoDesligamento || null,
          valorRescisao: valorRescisao ? Number(valorRescisao) : null,
          valorFgts: valorFgts ? Number(valorFgts) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro ?? "Erro ao desligar colaborador.");
        return;
      }
      if (anexo) {
        const ficha = await fetch("/api/sst/exames/fichas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            colaboradorId: editando.id,
            tipoAso: "demissional",
            exames: [{ exame: "AVALIAÇÃO CLINICA OCUPACIONAL", dataRealizacao: dataExameDemissional || dataDesligamento }],
            anexoUrl: anexo.url,
            anexoNome: anexo.nome,
          }),
        });
        if (!ficha.ok) {
          setErro(
            `Colaborador desligado, mas o exame demissional não foi registrado (${(await ficha.json()).erro ?? "erro"}). Anexe em Exames Ocupacionais.`,
          );
          return;
        }
      }
      onSalvo();
    } catch {
      setErro("Falha de comunicação com o servidor.");
    } finally {
      setSalvando(false);
    }
  }

  async function handleReativar() {
    if (!editando) return;
    setErro(null);
    setSalvando(true);
    try {
      const res = await fetch(`/api/colaboradores/${editando.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "ativo" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro ?? "Erro ao reativar colaborador.");
        return;
      }
      onSalvo();
    } catch {
      setErro("Falha de comunicação com o servidor.");
    } finally {
      setSalvando(false);
    }
  }

  const outrosColaboradores = colaboradores.filter((c) => c.id !== editando?.id);

  if (desligando && editando) {
    return (
      <form onSubmit={handleConfirmarDesligamento} className="flex flex-col gap-2">
        <p className="rounded border border-status-danger-border bg-status-danger-bg px-2 py-1.5 text-[11px] text-status-danger">
          Desligar <strong>{editando.nome}</strong>. O colaborador passa a aparecer só no filtro &quot;Desl&quot; e
          sai da contagem do quadro ativo.
        </p>

        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Data de desligamento
          <input
            type="date"
            value={dataDesligamento}
            onChange={(e) => setDataDesligamento(e.target.value)}
            required
            className={INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Valor da rescisão
          <input
            type="number"
            min={0}
            step="0.01"
            value={valorRescisao}
            onChange={(e) => setValorRescisao(e.target.value)}
            placeholder="R$ 0,00"
            className={INPUT_CLASS}
          />
        </label>

        {/* Saldo de extrato do FGTS Digital, com correção e rendimentos: não é
            derivável do salário, então é informado. */}
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Valor do FGTS
          <input
            type="number"
            min={0}
            step="0.01"
            value={valorFgts}
            onChange={(e) => setValorFgts(e.target.value)}
            placeholder="R$ 0,00"
            className={INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Tipo de desligamento
          <select
            value={tipoDesligamento}
            onChange={(e) => setTipoDesligamento(e.target.value)}
            required
            className={INPUT_CLASS}
          >
            <option value="">Selecione…</option>
            {TIPOS_SAIDA.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Justificativa
          <textarea
            value={motivoDesligamento}
            onChange={(e) => setMotivoDesligamento(e.target.value)}
            placeholder="Descreva a justificativa do desligamento"
            rows={3}
            className={`${INPUT_CLASS} resize-none`}
          />
        </label>

        <fieldset className="flex flex-col gap-1 text-[10px] font-normal text-foreground-muted">
          <legend>Fez o exame demissional?</legend>
          <div className="flex items-center gap-4 text-[12px] text-foreground">
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                name="exame-demissional"
                checked={fezExameDemissional}
                onChange={() => setFezExameDemissional(true)}
                className="accent-brand-primary"
              />
              Sim
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                name="exame-demissional"
                checked={!fezExameDemissional}
                onChange={() => {
                  setFezExameDemissional(false);
                  setAnexoExameDemissional(null);
                }}
                className="accent-brand-primary"
              />
              Não
            </label>
          </div>
        </fieldset>

        {fezExameDemissional && (
          <div className="flex flex-col gap-2 rounded border border-hairline bg-surface-page p-2">
            <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              Data do exame
              <input
                type="date"
                value={dataExameDemissional || dataDesligamento}
                onChange={(e) => setDataExameDemissional(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <div className="flex items-center gap-2 text-[11px]">
              <label className="cursor-pointer font-medium text-brand-primary hover:text-brand-primary-hover">
                {anexoExameDemissional ? "Trocar PDF" : "📎 Anexar exame demissional (PDF)"}
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    setAnexoExameDemissional(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
              </label>
              {anexoExameDemissional && <span className="truncate text-foreground-muted">{anexoExameDemissional.name}</span>}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5 rounded border border-hairline bg-surface-page p-2 text-[11px]">
          <span className="text-[10px] text-foreground-muted">Documentos da rescisão (opcional — PDF, JPG ou PNG)</span>
          {DOCS_RESCISAO.map((tipo) => (
            <div key={tipo} className="flex items-center gap-2">
              <label className="cursor-pointer font-medium text-brand-primary hover:text-brand-primary-hover">
                {docsRescisao[tipo] ? `Trocar ${tipo}` : `📎 Anexar ${tipo}`}
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  className="hidden"
                  onChange={(e) => {
                    const arquivo = e.target.files?.[0] ?? null;
                    setDocsRescisao((atual) => ({ ...atual, [tipo]: arquivo }));
                    e.target.value = "";
                  }}
                />
              </label>
              {docsRescisao[tipo] && <span className="truncate text-foreground-muted">{docsRescisao[tipo]?.name}</span>}
            </div>
          ))}
        </div>

        {erro && <RiskCallout nivel="critico">{erro}</RiskCallout>}

        <div className="mt-0.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDesligando(false)}
            className="rounded border border-hairline px-3 py-1.5 text-[12px] font-medium text-foreground-muted transition-colors hover:bg-surface-page dark:border-brand-neutral/30"
          >
            Voltar
          </button>
          <button
            type="submit"
            disabled={salvando || !dataDesligamento}
            className="flex flex-1 items-center justify-center gap-1.5 rounded bg-status-danger px-3 py-1.5 text-[12px] font-medium text-brand-white transition-colors hover:opacity-90 disabled:opacity-50"
          >
            {salvando ? "Desligando..." : "Confirmar desligamento"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      {editando && (
        <div className="flex items-stretch divide-x divide-hairline overflow-hidden rounded border border-hairline bg-surface-page dark:divide-brand-neutral/30 dark:border-brand-neutral/30">
          {!modoPerfil && (
            <button
              type="button"
              onClick={() => setMostrarDocumentos((v) => !v)}
              className={cn(
                "flex-1 px-2 py-1 text-left text-[10.5px] font-medium transition-colors",
                mostrarDocumentos
                  ? "bg-brand-primary-100 text-brand-primary-800"
                  : "text-foreground-muted hover:bg-background hover:text-brand-primary",
              )}
            >
              📄 Documentos
            </button>
          )}
          <button
            type="button"
            onClick={() => setMostrarChecklist((v) => !v)}
            className={cn(
              "flex-1 px-2 py-1 text-left text-[10.5px] font-medium transition-colors",
              mostrarChecklist
                ? "bg-brand-primary-100 text-brand-primary-800"
                : "text-foreground-muted hover:bg-background hover:text-brand-primary",
            )}
          >
            ✅ Check list
          </button>
          <button
            type="button"
            onClick={() => setModoEdicao((v) => !v)}
            title={modoEdicao ? "Bloquear edição" : "Habilitar edição"}
            className={cn(
              "flex w-9 shrink-0 items-center justify-center transition-colors",
              modoEdicao
                ? "bg-brand-primary-100 text-brand-primary-800"
                : "text-foreground-muted hover:bg-background hover:text-brand-primary",
            )}
          >
            <IconeLapis />
          </button>
        </div>
      )}

      {editando && mostrarDocumentos && (
        <DocumentosColaboradorPanel
          colaboradorId={editando.id}
          nome={editando.nome}
          cargo={editando.cargo}
          departamento={editando.departamento}
          desligado={desligado}
        />
      )}

      {editando && mostrarChecklist && (
        <ChecklistAdmissionalPanel
          colaboradorId={editando.id}
          nome={editando.nome}
          cargo={editando.cargo}
          departamento={editando.departamento}
          dataAdmissao={editando.dataAdmissao}
        />
      )}

      {!desligado && !modoPerfil && <EnviarConviteBox colaboradorId={editando ? editando.id : null} />}

      {desligado && (
        <div className="flex flex-col gap-2 rounded border border-status-danger-border bg-status-danger-bg p-2">
          <p className="text-[10.5px] font-semibold text-status-danger">Colaborador desligado</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-0 text-[10px] font-normal text-status-danger">
              Data de desligamento
              <input
                type="date"
                value={dataDesligamento}
                onChange={(e) => setDataDesligamento(e.target.value)}
                disabled={bloqueado}
                className={INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-0 text-[10px] font-normal text-status-danger">
              Valor da rescisão
              <input
                type="number"
                min={0}
                step="0.01"
                value={valorRescisao}
                onChange={(e) => setValorRescisao(e.target.value)}
                placeholder="R$ 0,00"
                disabled={bloqueado}
                className={INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-0 text-[10px] font-normal text-status-danger">
              Valor do FGTS
              <input
                type="number"
                min={0}
                step="0.01"
                value={valorFgts}
                onChange={(e) => setValorFgts(e.target.value)}
                placeholder="R$ 0,00"
                disabled={bloqueado}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <label className="flex flex-col gap-0 text-[10px] font-normal text-status-danger">
            Tipo de desligamento
            <select
              value={tipoDesligamento}
              onChange={(e) => setTipoDesligamento(e.target.value)}
              disabled={bloqueado}
              className={INPUT_CLASS}
            >
              <option value="">Selecione…</option>
              {TIPOS_SAIDA.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-0 text-[10px] font-normal text-status-danger">
            Justificativa
            <textarea
              value={motivoDesligamento}
              onChange={(e) => setMotivoDesligamento(e.target.value)}
              placeholder="Descreva a justificativa do desligamento"
              rows={2}
              disabled={bloqueado}
              className={`${INPUT_CLASS} resize-none`}
            />
          </label>
        </div>
      )}

      <Secao titulo="Dados pessoais" />

      <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
        Nome completo
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          onBlur={(e) => setNome(paraTitleCase(e.target.value))}
          placeholder="Nome do colaborador"
          required
          disabled={bloqueado}
          className={INPUT_CLASS}
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CPF
          <input
            value={cpf}
            onChange={(e) => setCpf(e.target.value)}
            placeholder="000.000.000-00"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CPF · emissão
          <input
            type="date"
            value={cpfEmissao}
            onChange={(e) => setCpfEmissao(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          RG
          <input
            value={rg}
            onChange={(e) => setRg(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          RG · emissão
          <input
            type="date"
            value={rgEmissao}
            onChange={(e) => setRgEmissao(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Nascimento
          <input
            type="date"
            value={dataNascimento}
            onChange={(e) => setDataNascimento(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Cidade de nascimento
          <input
            value={cidadeNascimento}
            onChange={(e) => setCidadeNascimento(e.target.value)}
            placeholder="ex.: Salvador"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          UF de nascimento
          <input
            value={ufNascimento}
            onChange={(e) => setUfNascimento(e.target.value.toUpperCase())}
            placeholder="BA"
            maxLength={2}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Sexo
          <select
            value={sexo}
            onChange={(e) => setSexo(e.target.value as SexoColaborador)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          >
            <option value="">—</option>
            <option value="M">Masculino</option>
            <option value="F">Feminino</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Nome do pai
          <input
            value={nomePai}
            onChange={(e) => setNomePai(e.target.value)}
            onBlur={(e) => setNomePai(paraTitleCase(e.target.value))}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Nome da mãe
          <input
            value={nomeMae}
            onChange={(e) => setNomeMae(e.target.value)}
            onBlur={(e) => setNomeMae(paraTitleCase(e.target.value))}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Nacionalidade do pai
          <input
            value={nacionalidadePai}
            onChange={(e) => setNacionalidadePai(e.target.value)}
            onBlur={(e) => setNacionalidadePai(paraTitleCase(e.target.value))}
            placeholder="ex.: Brasileira"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Nacionalidade da mãe
          <input
            value={nacionalidadeMae}
            onChange={(e) => setNacionalidadeMae(e.target.value)}
            onBlur={(e) => setNacionalidadeMae(paraTitleCase(e.target.value))}
            placeholder="ex.: Brasileira"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Telefone
          <input
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            placeholder="(00) 00000-0000"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          E-mail pessoal
          <input
            type="email"
            value={emailPessoal}
            onChange={(e) => setEmailPessoal(e.target.value)}
            placeholder="pessoal@exemplo.com"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Escolaridade
          <select
            value={escolaridade}
            onChange={(e) => setEscolaridade(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          >
            <option value="">—</option>
            {ESCOLARIDADE_OPCOES.map((opcao) => (
              <option key={opcao} value={opcao}>
                {opcao}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Deficiente
          <select
            value={deficiente}
            onChange={(e) => setDeficiente(e.target.value as DeficienteStatus)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          >
            <option value="">—</option>
            <option value="nao">Não</option>
            <option value="sim">Sim</option>
          </select>
        </label>
      </div>

      {deficiente === "sim" && (
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Tipo de deficiência
          <input
            value={deficienciaTipo}
            onChange={(e) => setDeficienciaTipo(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      )}

      <div className="grid grid-cols-3 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Título de eleitor
          <input
            value={tituloEleitor}
            onChange={(e) => setTituloEleitor(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Zona
          <input
            value={tituloEleitorZona}
            onChange={(e) => setTituloEleitorZona(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Seção
          <input
            value={tituloEleitorSecao}
            onChange={(e) => setTituloEleitorSecao(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Emissão do título
          <input
            type="date"
            value={tituloEleitorEmissao}
            onChange={(e) => setTituloEleitorEmissao(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          PIS
          <input
            value={pis}
            onChange={(e) => setPis(e.target.value)}
            placeholder="000.00000.00-0"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          PIS · emissão
          <input
            type="date"
            value={pisEmissao}
            onChange={(e) => setPisEmissao(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
        CTPS
        <input
          value={ctpsNumero}
          onChange={(e) => setCtpsNumero(e.target.value)}
          disabled={bloqueado}
          className={INPUT_CLASS}
        />
      </label>

      <div className="grid grid-cols-3 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CTPS · série
          <input
            value={ctpsSerie}
            onChange={(e) => setCtpsSerie(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CTPS · UF
          <input
            value={ctpsUf}
            onChange={(e) => setCtpsUf(e.target.value.toUpperCase())}
            placeholder="BA"
            maxLength={2}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CTPS · emissão
          <input
            type="date"
            value={ctpsEmissao}
            onChange={(e) => setCtpsEmissao(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CNH · número
          <input
            value={cnhNumero}
            onChange={(e) => setCnhNumero(e.target.value)}
            placeholder="00000000000"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CNH · categoria
          <input
            value={cnhCategoria}
            onChange={(e) => setCnhCategoria(e.target.value.toUpperCase())}
            placeholder="ex.: AB"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CNH · validade
          <input
            type="date"
            value={cnhValidade}
            onChange={(e) => setCnhValidade(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CNH · emissão
          <input
            type="date"
            value={cnhEmissao}
            onChange={(e) => setCnhEmissao(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Possui veículo próprio
          <select
            value={possuiVeiculoProprio}
            onChange={(e) => setPossuiVeiculoProprio(e.target.value as DeficienteStatus | "")}
            disabled={bloqueado}
            className={INPUT_CLASS}
          >
            <option value="">—</option>
            <option value="nao">Não</option>
            <option value="sim">Sim</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Reservista · série
          <input
            value={reservistaSerie}
            onChange={(e) => setReservistaSerie(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Reservista · emissão
          <input
            type="date"
            value={reservistaEmissao}
            onChange={(e) => setReservistaEmissao(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Tamanho de camisa
          <input
            value={tamanhoCamisa}
            onChange={(e) => setTamanhoCamisa(e.target.value)}
            placeholder="ex.: M"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Tamanho de calça
          <input
            value={tamanhoCalca}
            onChange={(e) => setTamanhoCalca(e.target.value)}
            placeholder="ex.: 42"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Tamanho de sapato
          <input
            value={tamanhoSapato}
            onChange={(e) => setTamanhoSapato(e.target.value)}
            placeholder="ex.: 40"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <Secao titulo="Contatos de emergência" />
      <datalist id="graus-parentesco">
        {["Mãe", "Pai", "Cônjuge", "Companheiro(a)", "Filho(a)", "Irmão(ã)", "Avó/Avô", "Tio(a)", "Amigo(a)"].map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            { n: "Contato 1", nome: contatoEmergencia1Nome, setNome: setContatoEmergencia1Nome, tel: contatoEmergencia1Telefone, setTel: setContatoEmergencia1Telefone, par: contatoEmergencia1Parentesco, setPar: setContatoEmergencia1Parentesco },
            { n: "Contato 2", nome: contatoEmergencia2Nome, setNome: setContatoEmergencia2Nome, tel: contatoEmergencia2Telefone, setTel: setContatoEmergencia2Telefone, par: contatoEmergencia2Parentesco, setPar: setContatoEmergencia2Parentesco },
          ] as const
        ).map((c) => (
          <Fragment key={c.n}>
            <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              {c.n} · nome
              <input value={c.nome} onChange={(e) => c.setNome(e.target.value)} disabled={bloqueado} className={INPUT_CLASS} />
            </label>
            <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              {c.n} · número
              <input
                value={c.tel}
                onChange={(e) => c.setTel(e.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                placeholder="DDD + número"
                disabled={bloqueado}
                className={INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              Grau de parentesco
              <input value={c.par} onChange={(e) => c.setPar(e.target.value)} list="graus-parentesco" disabled={bloqueado} className={INPUT_CLASS} />
            </label>
          </Fragment>
        ))}
      </div>

      <Secao titulo="Dados profissionais" />

      <div className="grid grid-cols-[1fr_110px] gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Nome abreviado
          <input
            value={abreviarNome(nome)}
            readOnly
            disabled
            title="Primeiro nome e último sobrenome — calculado a partir do nome completo"
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Matrícula
          <input
            value={matricula}
            onChange={(e) => setMatricula(e.target.value)}
            inputMode="numeric"
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          E-mail profissional
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nome@msbbrasil.com"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Cargo
          <input
            value={cargo}
            onChange={(e) => setCargo(e.target.value)}
            placeholder="ex.: Analista"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Departamento
          <select
            value={departamento}
            onChange={(e) => setDepartamento(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          >
            <option value="">—</option>
            {/* Setor já cadastrado que não está na lista fechada (dado legado) continua
                aparecendo, pra abrir o formulário não trocar o valor por engano. */}
            {departamento && ![...SETORES, ...setoresExtras].includes(departamento) && (
              <option value={departamento}>{rotuloSetor(departamento)}</option>
            )}
            {[...SETORES, ...setoresExtras].map((setor) => (
              <option key={setor} value={setor}>
                {rotuloSetor(setor)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Vínculo
          <select
            value={vinculo}
            onChange={(e) => setVinculo(e.target.value as Vinculo)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          >
            {VINCULOS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>

      {(vinculo === "JÁ" || vinculo === "EST") && (
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Data final do contrato
          <input
            type="date"
            value={dataFimContrato}
            min={dataAdmissao || undefined}
            onChange={(e) => setDataFimContrato(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CBO
          <input
            value={cbo}
            onChange={(e) => setCbo(e.target.value)}
            placeholder="000000"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Líder direto
          <select
            value={gestorId}
            onChange={(e) => setGestorId(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          >
            <option value="">Nome do gestor</option>
            {outrosColaboradores.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Salário
          <input
            type="number"
            min={0}
            step="0.01"
            value={salarioBase}
            onChange={(e) => setSalarioBase(e.target.value)}
            placeholder="R$ 0,00"
            required
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Horário
          <input
            value={horario}
            onChange={(e) => setHorario(e.target.value)}
            placeholder="ex.: 07h50-11h50 12h50-17h50"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Data de admissão
          <input
            type="date"
            value={dataAdmissao}
            onChange={(e) => setDataAdmissao(e.target.value)}
            required
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>

        {/* Centro de rateio do D365. Enquanto ficar vazio, o Dashboard de
            Benefícios continua deduzindo pelo departamento — que é palpite,
            não classificação contábil. */}
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Rateio D365
          <select
            value={rateioD365}
            onChange={(e) => setRateioD365(e.target.value as RateioD365 | "")}
            disabled={bloqueado}
            className={INPUT_CLASS}
          >
            <option value="">—</option>
            <option value="ADM">ADM · Administrativo</option>
            <option value="PRO">PRO · Produção</option>
          </select>
        </label>
      </div>

      {vinculo === "PJ" && (
        <>
          <Secao titulo="Dados pessoa jurídica" />
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              CNPJ
              <input
                value={pjCnpj}
                onChange={(e) => setPjCnpj(formatarCnpjDigitado(e.target.value))}
                inputMode="numeric"
                placeholder="00.000.000/0000-00"
                disabled={bloqueado}
                className={INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              Data de inscrição
              <input type="date" value={pjDataInscricao} onChange={(e) => setPjDataInscricao(e.target.value)} disabled={bloqueado} className={INPUT_CLASS} />
            </label>
            <label className="col-span-2 flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              Nome empresarial
              <input value={pjNomeEmpresarial} onChange={(e) => setPjNomeEmpresarial(e.target.value)} disabled={bloqueado} className={INPUT_CLASS} />
            </label>
            <label className="col-span-2 flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              Título
              <input value={pjTitulo} onChange={(e) => setPjTitulo(e.target.value)} placeholder="Título do estabelecimento (nome de fantasia)" disabled={bloqueado} className={INPUT_CLASS} />
            </label>
            <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              Código
              <input value={pjCodigoAtividade} onChange={(e) => setPjCodigoAtividade(e.target.value)} placeholder="Código da atividade (CNAE)" disabled={bloqueado} className={INPUT_CLASS} />
            </label>
            <label className="col-span-2 flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              Descrição da atividade
              <textarea value={pjDescricaoAtividade} onChange={(e) => setPjDescricaoAtividade(e.target.value)} rows={2} disabled={bloqueado} className={`${INPUT_CLASS} resize-none`} />
            </label>
          </div>
        </>
      )}

      <Secao titulo="Dados bancários" />

      <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
        Banco
        <input
          value={banco}
          onChange={(e) => setBanco(e.target.value)}
          placeholder="ex.: Itaú"
          disabled={bloqueado}
          className={INPUT_CLASS}
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Agência
          <input
            value={agencia}
            onChange={(e) => setAgencia(e.target.value)}
            placeholder="0000-0"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Conta
          <input
            value={conta}
            onChange={(e) => setConta(e.target.value)}
            placeholder="00000-0"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <Secao titulo="Benefícios" />

      <div className="grid grid-cols-3 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Alimentação
          <input
            type="number"
            min={0}
            step="0.01"
            value={alimentacaoValor}
            onChange={(e) => setAlimentacaoValor(e.target.value)}
            placeholder="R$ 0,00"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Odontológico
          <input
            type="number"
            min={0}
            step="0.01"
            value={odontologicoValor}
            onChange={(e) => setOdontologicoValor(e.target.value)}
            placeholder="R$ 0,00"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Auxílio educação
          <input
            type="number"
            min={0}
            step="0.01"
            value={auxilioEducacaoValor}
            onChange={(e) => setAuxilioEducacaoValor(e.target.value)}
            placeholder="R$ 0,00"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Transporte
          <div className="flex gap-1">
            <label className="flex flex-1 items-center gap-1 rounded border border-hairline px-1.5 py-1 text-[10.5px] font-light text-foreground dark:border-brand-neutral/30">
              <input
                type="radio"
                name="tipoTransporte"
                checked={tipoTransporte === "vt_diario"}
                onChange={() => setTipoTransporte("vt_diario")}
                disabled={bloqueado}
                className="accent-brand-primary"
              />
              VT/dia
            </label>
            <label className="flex flex-1 items-center gap-1 rounded border border-hairline px-1.5 py-1 text-[10.5px] font-light text-foreground dark:border-brand-neutral/30">
              <input
                type="radio"
                name="tipoTransporte"
                checked={tipoTransporte === "vm_fixo"}
                onChange={() => setTipoTransporte("vm_fixo")}
                disabled={bloqueado}
                className="accent-brand-primary"
              />
              VM/fixo
            </label>
          </div>
        </label>

        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          {tipoTransporte === "vt_diario"
            ? "Valor do VT (por dia útil)"
            : vmPorDia
              ? "Valor do VM (por dia útil)"
              : "Valor do VM (fixo mensal)"}
          <input
            type="number"
            min={0}
            step="0.01"
            value={valorTransporte}
            onChange={(e) => setValorTransporte(e.target.value)}
            placeholder="R$ 0,00"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
          {tipoTransporte === "vm_fixo" && (
            <div className="mt-1 flex gap-2">
              {[
                { valor: true, rotulo: "por dia útil" },
                { valor: false, rotulo: "fixo mensal" },
              ].map((opcao) => (
                <label
                  key={opcao.rotulo}
                  className="flex flex-1 items-center gap-1 rounded border border-hairline px-1.5 py-1 text-[10px] font-light text-foreground dark:border-brand-neutral/30"
                >
                  <input
                    type="radio"
                    name="vmBase"
                    checked={vmPorDia === opcao.valor}
                    onChange={() => setVmPorDia(opcao.valor)}
                    disabled={bloqueado}
                    className="accent-brand-primary"
                  />
                  {opcao.rotulo}
                </label>
              ))}
            </div>
          )}
        </label>
      </div>

      <Secao titulo="Adicionais" />

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Periculosidade
          <select
            value={periculosidade}
            onChange={(e) => setPericulosidade(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          >
            <option value="">Não recebe</option>
            <option value="30">30% — grau único (Art. 193 CLT)</option>
          </select>
          <span className="mt-0.5 text-[9.5px] font-light text-foreground-muted/80">Incide sobre o salário base.</span>
        </label>

        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Insalubridade
          <select
            value={insalubridade}
            onChange={(e) => setInsalubridade(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          >
            <option value="">Não recebe</option>
            <option value="10">10% — grau mínimo</option>
            <option value="20">20% — grau médio</option>
            <option value="40">40% — grau máximo</option>
          </select>
          <span className="mt-0.5 text-[9.5px] font-light text-foreground-muted/80">
            Incide sobre o salário mínimo (Art. 192).
          </span>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Adicional fixo
          <input
            type="number"
            min={0}
            step="0.01"
            value={adicionalFixo}
            onChange={(e) => setAdicionalFixo(e.target.value)}
            placeholder="R$ 0,00"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Descrição do adicional
          <input
            value={adicionalFixoDescricao}
            onChange={(e) => setAdicionalFixoDescricao(e.target.value)}
            placeholder="ex.: quebra de caixa"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      {periculosidade && insalubridade && (
        <p className="rounded border border-status-warning-border bg-status-warning-bg px-2 py-1.5 text-[10.5px] text-status-warning">
          Periculosidade e insalubridade não se acumulam: o empregado opta por um dos dois (Art. 193 §2º CLT). Confirme
          qual foi a opção antes de salvar.
        </p>
      )}

      <Secao titulo="Endereço" />

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CEP
          <input
            value={cep}
            onChange={(e) => setCep(e.target.value)}
            placeholder="00000-000"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Estado
          <input
            value={estado}
            onChange={(e) => setEstado(e.target.value.toUpperCase())}
            placeholder="BA"
            maxLength={2}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Cidade
          <input
            value={cidade}
            onChange={(e) => setCidade(e.target.value)}
            placeholder="ex.: Salvador"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Bairro
          <input
            value={bairro}
            onChange={(e) => setBairro(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Rua
          <input value={rua} onChange={(e) => setRua(e.target.value)} disabled={bloqueado} className={INPUT_CLASS} />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Número
          <input
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <Secao titulo="Cônjuge" />

      <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
        Nome do cônjuge
        <input
          value={conjugeNome}
          onChange={(e) => setConjugeNome(e.target.value)}
          onBlur={(e) => setConjugeNome(paraTitleCase(e.target.value))}
          disabled={bloqueado}
          className={INPUT_CLASS}
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          CPF
          <input
            value={conjugeCpf}
            onChange={(e) => setConjugeCpf(e.target.value)}
            placeholder="000.000.000-00"
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
          Nascimento
          <input
            type="date"
            value={conjugeNascimento}
            onChange={(e) => setConjugeNascimento(e.target.value)}
            disabled={bloqueado}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <label className="flex w-1/2 flex-col gap-0 pr-1 text-[10px] font-normal text-foreground-muted">
        Sexo
        <select
          value={conjugeSexo}
          onChange={(e) => setConjugeSexo(e.target.value as SexoColaborador)}
          disabled={bloqueado}
          className={INPUT_CLASS}
        >
          <option value="">—</option>
          <option value="M">Masculino</option>
          <option value="F">Feminino</option>
        </select>
      </label>

      <Secao titulo="Dependentes" />

      <div className="flex flex-col gap-1.5">
        <span className="text-[10px] font-normal text-foreground-muted">Colaborador tem dependente(s)?</span>
        <div className="flex gap-1">
          <button
            type="button"
            disabled={bloqueado}
            onClick={() => {
              setTemDependente(true);
              if (dependentesForm.length === 0) setDependentesForm([DEPENDENTE_VAZIO]);
            }}
            className={cn(
              "flex-1 rounded border px-1.5 py-1 text-[10.5px] font-light disabled:cursor-not-allowed",
              temDependente ? "border-brand-primary bg-brand-primary-100 text-brand-primary-800" : "border-hairline text-foreground-muted",
            )}
          >
            Sim
          </button>
          <button
            type="button"
            disabled={bloqueado}
            onClick={() => {
              setTemDependente(false);
              setDependentesForm([]);
            }}
            className={cn(
              "flex-1 rounded border px-1.5 py-1 text-[10.5px] font-light disabled:cursor-not-allowed",
              !temDependente ? "border-brand-primary bg-brand-primary-100 text-brand-primary-800" : "border-hairline text-foreground-muted",
            )}
          >
            Não
          </button>
        </div>
      </div>

      {temDependente &&
        dependentesForm.map((dep, i) => (
          <div key={i} className="flex flex-col gap-2 rounded border border-hairline p-2 dark:border-brand-neutral/30">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-foreground-muted">Dependente {i + 1}</span>
              {dependentesForm.length > 1 && (
                <button
                  type="button"
                  disabled={bloqueado}
                  onClick={() => removerDependente(i)}
                  className="text-[10px] font-medium text-status-danger disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Remover
                </button>
              )}
            </div>

            <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              Nome
              <input
                value={dep.nome}
                onChange={(e) => atualizarDependente(i, "nome", e.target.value)}
                onBlur={(e) => atualizarDependente(i, "nome", paraTitleCase(e.target.value))}
                placeholder="Nome do dependente"
                disabled={bloqueado}
                className={INPUT_CLASS}
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
                Nascimento
                <input
                  type="date"
                  value={dep.dataNascimento}
                  onChange={(e) => atualizarDependente(i, "dataNascimento", e.target.value)}
                  disabled={bloqueado}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
                CPF
                <input
                  value={dep.cpf}
                  onChange={(e) => atualizarDependente(i, "cpf", e.target.value)}
                  placeholder="000.000.000-00"
                  disabled={bloqueado}
                  className={INPUT_CLASS}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
                Sexo
                <select
                  value={dep.sexo}
                  onChange={(e) => atualizarDependente(i, "sexo", e.target.value as SexoDependente)}
                  disabled={bloqueado}
                  className={INPUT_CLASS}
                >
                  <option value="">—</option>
                  <option value="M">M</option>
                  <option value="F">F</option>
                </select>
              </label>
              <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
                Data de emissão da certidão
                <input
                  type="date"
                  value={dep.certidaoDataEmissao}
                  onChange={(e) => atualizarDependente(i, "certidaoDataEmissao", e.target.value)}
                  disabled={bloqueado}
                  className={INPUT_CLASS}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
                Livro da certidão
                <input
                  value={dep.certidaoLivro}
                  onChange={(e) => atualizarDependente(i, "certidaoLivro", e.target.value)}
                  disabled={bloqueado}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
                Folha da certidão
                <input
                  value={dep.certidaoFolha}
                  onChange={(e) => atualizarDependente(i, "certidaoFolha", e.target.value)}
                  disabled={bloqueado}
                  className={INPUT_CLASS}
                />
              </label>
            </div>

            <label className="flex flex-col gap-0 text-[10px] font-normal text-foreground-muted">
              Matrícula da certidão
              <input
                value={dep.certidaoMatricula}
                onChange={(e) => atualizarDependente(i, "certidaoMatricula", e.target.value)}
                disabled={bloqueado}
                className={INPUT_CLASS}
              />
            </label>
          </div>
        ))}

      {temDependente && (
        <button
          type="button"
          disabled={bloqueado}
          onClick={adicionarDependente}
          className="self-start text-[11px] font-medium text-brand-primary underline decoration-dotted underline-offset-2 hover:no-underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          + Adicionar outro dependente
        </button>
      )}

      {erro && <RiskCallout nivel="critico">{erro}</RiskCallout>}

      <div className="mt-0.5 flex items-center gap-2">
        <button
          type="button"
          onClick={onCancelar}
          className="rounded border border-hairline px-3 py-1.5 text-[12px] font-medium text-foreground-muted transition-colors hover:bg-surface-page dark:border-brand-neutral/30"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={salvando || bloqueado}
          className="flex flex-1 items-center justify-center gap-1.5 rounded bg-brand-primary px-3 py-1.5 text-[12px] font-medium text-brand-white transition-colors hover:bg-brand-primary-hover disabled:opacity-50"
        >
          {salvando ? (
            "Salvando..."
          ) : (
            <>
              <span aria-hidden>✓</span> {editando ? "Salvar alterações" : "Salvar colaborador"}
            </>
          )}
        </button>
      </div>

      {editando && !desligado && !modoPerfil && (
        <div className="mt-0.5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setDesligando(true)}
            className="text-[11px] font-medium text-status-danger underline decoration-dotted underline-offset-2 hover:no-underline"
          >
            Desligar colaborador
          </button>
          <span aria-hidden className="text-[10px] text-foreground-muted/50">
            |
          </span>
          <button
            type="button"
            onClick={() => void handleExcluir()}
            disabled={excluindo}
            title="Apaga o cadastro de vez. Só para registro criado por engano — quem tem histórico não pode ser excluído."
            className="text-[11px] font-medium text-status-danger underline decoration-dotted underline-offset-2 hover:no-underline disabled:opacity-50"
          >
            {excluindo ? "Excluindo…" : "Excluir colaborador"}
          </button>
        </div>
      )}

      {erroExcluir && (
        <p className="mt-1 rounded border border-status-danger-border bg-status-danger-bg px-2.5 py-1.5 text-[11px] text-status-danger">
          {erroExcluir}
        </p>
      )}

      {editando && desligado && (
        <button
          type="button"
          onClick={handleReativar}
          disabled={salvando}
          className="mt-0.5 self-start text-[11px] font-medium text-status-success underline decoration-dotted underline-offset-2 hover:no-underline disabled:opacity-50"
        >
          Reativar colaborador (readmitir)
        </button>
      )}
    </form>
  );
}
