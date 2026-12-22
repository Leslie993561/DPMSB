"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Colaborador } from "@/lib/db/colaboradores";
import { formatarDataBr } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ColaboradorForm, DocumentosColaboradorPanel, type AcoesColaboradorForm } from "./ColaboradorForm";
import { ColaboradorDetalheLeitura } from "./ColaboradorDetalheLeitura";
import { FotoPerfil } from "./FotoPerfil";
import { FeriasColaboradorPanel } from "./FeriasColaboradorPanel";

type Aba = "dados" | "documentos" | "ferias" | "treinamentos" | "movimentacao";

/**
 * Abas do perfil. Treinamentos e Movimentação ficam PAUSADAS de propósito
 * (`ativa: false`): ainda não existe o conteúdo. Para liberar, basta trocar
 * `ativa` para true e renderizar o painel correspondente abaixo.
 * PENDENTE (solicitado pela Leslie): Treinamentos e Movimentação.
 */
const ABAS: { id: Aba; label: string; ativa: boolean }[] = [
  { id: "dados", label: "Dados", ativa: true },
  { id: "documentos", label: "Documentos", ativa: true },
  { id: "ferias", label: "Férias", ativa: true },
  { id: "treinamentos", label: "Treinamentos", ativa: false },
  { id: "movimentacao", label: "Movimentação", ativa: false },
];

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[9.5px] font-semibold tracking-[0.1em] text-brand-accent uppercase">{label}</div>
      <div className="truncate text-[12.5px] text-brand-white">{children || "—"}</div>
    </div>
  );
}

/**
 * Perfil completo do colaborador em modal (clicar no nome no Quadro): foto,
 * identificação e abas Dados / Documentos / Treinamentos / Movimentação.
 * A aba Dados reaproveita o formulário de cadastro inteiro (pessoais,
 * emergência, profissionais, bancários, benefícios, endereço, cônjuge,
 * dependentes, desligar e excluir).
 */
export function ColaboradorPerfilModal({
  colaborador,
  colaboradores,
  somenteLeitura,
  onFechar,
  onSalvo,
}: {
  colaborador: Colaborador;
  colaboradores: Colaborador[];
  somenteLeitura: boolean;
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const [aba, setAba] = useState<Aba>("dados");
  const [menuAberto, setMenuAberto] = useState(false);
  const acoesRef = useRef<AcoesColaboradorForm>(null);
  function acionar(acao: "desligar" | "excluir") {
    setMenuAberto(false);
    setAba("dados");
    acoesRef.current?.[acao]();
  }
  const desligado = colaborador.status === "desligado";
  const lider = colaborador.gestorId
    ? (colaboradores.find((c) => c.id === colaborador.gestorId)?.nome ?? null)
    : (colaborador.liderDiretoNome ?? null);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-brand-dark-900/40 p-4" onClick={onFechar}>
      <div
        className="flex max-h-[90vh] w-full max-w-[56rem] flex-col overflow-hidden rounded-xl bg-background shadow-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative shrink-0 bg-brand-dark-900 px-6 py-5">
          <button
            type="button"
            onClick={onFechar}
            title="Fechar"
            className="absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-brand-white transition-colors hover:bg-white/20"
          >
            <span aria-hidden className="text-sm leading-none">
              ✕
            </span>
          </button>
          {!somenteLeitura && !desligado && (
            <div className="absolute top-[5.25rem] right-4 z-10">
              <LinkAutocadastro colaborador={colaborador} />
            </div>
          )}
          {!somenteLeitura && !desligado && (
            <div className="absolute top-12 right-3 z-10">
              <button
                type="button"
                onClick={() => setMenuAberto((v) => !v)}
                title="Mais ações"
                aria-label="Mais ações"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-lg leading-none font-bold text-brand-white transition-colors hover:bg-white/20"
              >
                ⋮
              </button>
              {menuAberto && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuAberto(false)} />
                  <div className="absolute top-full right-0 z-20 mt-1 w-48 rounded-md border border-hairline bg-background py-1 text-[12px] shadow-drawer">
                    <button
                      type="button"
                      onClick={() => acionar("desligar")}
                      className="block w-full px-3 py-1.5 text-left font-medium text-status-danger hover:bg-surface-page"
                    >
                      Desligar colaborador
                    </button>
                    <button
                      type="button"
                      onClick={() => acionar("excluir")}
                      className="block w-full px-3 py-1.5 text-left font-medium text-status-danger hover:bg-surface-page"
                    >
                      Excluir colaborador
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
          <div className="flex items-center gap-5">
            <FotoPerfil
              key={colaborador.id}
              colaboradorId={colaborador.id}
              nome={colaborador.nome}
              somenteLeitura={somenteLeitura}
              tamanho={88}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate pr-8 text-[19px] font-bold tracking-wide text-brand-white uppercase">
                {colaborador.nome}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[12px] text-brand-surface">
                <span>{[colaborador.cargo, colaborador.departamento].filter(Boolean).join(" ") || "—"}</span>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-3">
                <Info label="Líder direto">
                  <span className="uppercase">{lider}</span>
                </Info>
                <Info label="Admissão">{formatarDataBr(colaborador.dataAdmissao)}</Info>
                <Info label="Matrícula">{colaborador.matricula}</Info>
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 gap-1 border-b border-hairline bg-background px-4">
          {ABAS.filter((a) => !(somenteLeitura && a.id === "documentos")).map((a) => (
            <button
              key={a.id}
              type="button"
              disabled={!a.ativa}
              onClick={() => setAba(a.id)}
              title={a.ativa ? undefined : "Em breve"}
              className={cn(
                "-mb-px border-b-2 px-4 py-2.5 text-[12.5px] font-medium transition-colors",
                aba === a.id
                  ? "border-brand-primary text-brand-primary-800"
                  : "border-transparent text-foreground-muted hover:text-foreground",
                !a.ativa && "cursor-not-allowed opacity-40 hover:text-foreground-muted",
              )}
            >
              {a.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {!somenteLeitura ? (
            <div className={aba === "dados" ? undefined : "hidden"}>
              <ColaboradorForm
                colaboradores={colaboradores}
                colaboradorEditando={colaborador}
                onCancelar={onFechar}
                onSalvo={onSalvo}
                modoPerfil
                acoesRef={acoesRef}
              />
            </div>
          ) : (
            aba === "dados" && <ColaboradorDetalheLeitura colaborador={colaborador} />
          )}
          {aba === "ferias" && <FeriasColaboradorPanel colaboradorId={colaborador.id} />}
          {aba === "documentos" && !somenteLeitura && (
            <DocumentosColaboradorPanel
              colaboradorId={colaborador.id}
              nome={colaborador.nome}
              cargo={colaborador.cargo}
              departamento={colaborador.departamento}
              desligado={desligado}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Link de autocadastro dos dados pessoais. O e-mail da pessoa já está no
 * cadastro, então não pede nada: "Copiar link" gera o convite e copia; "Enviar
 * por e-mail" manda para o e-mail pessoal e o profissional.
 */
function LinkAutocadastro({ colaborador }: { colaborador: Colaborador }) {
  const [aberto, setAberto] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const botaoRef = useRef<HTMLButtonElement>(null);
  const [carregando, setCarregando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  // O popover vai para o <body> (portal) para não ser cortado pelo overflow-hidden do modal.
  function abrirFechar() {
    if (!aberto && botaoRef.current) {
      const r = botaoRef.current.getBoundingClientRect();
      const largura = 288; // w-72
      setPos({
        top: r.bottom + 8,
        left: Math.max(8, Math.min(r.right - largura, window.innerWidth - largura - 8)),
      });
    }
    setAberto((v) => !v);
  }
  const emails = [colaborador.emailPessoal, colaborador.email].filter((e): e is string => Boolean(e?.trim()));

  async function gerar(): Promise<{ link: string; token: string } | null> {
    setCarregando(true);
    setAviso(null);
    try {
      const res = await fetch("/api/convites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ colaboradorId: colaborador.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAviso({ tipo: "erro", texto: data.erro ?? "Não foi possível gerar o link." });
        return null;
      }
      return data;
    } finally {
      setCarregando(false);
    }
  }

  async function copiar() {
    const convite = await gerar();
    if (!convite) return;
    await navigator.clipboard.writeText(convite.link);
    setAviso({ tipo: "ok", texto: "Link copiado (válido por 72 horas)." });
  }

  async function enviar() {
    const convite = await gerar();
    if (!convite) return;
    setCarregando(true);
    try {
      const res = await fetch(`/api/convites/${convite.token}/enviar-email`, { method: "POST" });
      const d = await res.json();
      setAviso(
        d.emailEnviadoPara
          ? { tipo: "ok", texto: `E-mail enviado para ${d.emailEnviadoPara}.` }
          : { tipo: "erro", texto: d.erroEmail ?? "Não foi possível enviar o e-mail agora." },
      );
    } catch {
      setAviso({ tipo: "erro", texto: "Não foi possível enviar o e-mail agora." });
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="relative">
      <button
        ref={botaoRef}
        type="button"
        onClick={abrirFechar}
        title="Link de autocadastro dos dados pessoais"
        aria-label="Link de autocadastro dos dados pessoais"
        className="flex h-5 w-5 items-center justify-center rounded-full border border-brand-surface/60 text-brand-white transition-colors hover:bg-white/15"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" className="ml-px h-2.5 w-2.5" aria-hidden>
          <path d="M5 3.5v13L16.5 10 5 3.5Z" />
        </svg>
      </button>
      {aberto && createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setAberto(false)} />
          <div
            style={{ top: pos.top, left: pos.left }}
            className="fixed z-[70] w-72 rounded-md border border-hairline bg-background p-3 text-[11.5px] text-foreground shadow-drawer"
          >
            <p className="font-semibold text-brand-primary-800 uppercase">Autocadastro (dados pessoais)</p>
            <p className="mt-1 text-foreground-muted">
              {emails.length
                ? `O e-mail já está no cadastro: ${emails.join(" e ")}.`
                : "Sem e-mail no cadastro — copie o link e envie por outro canal."}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                disabled={carregando}
                onClick={() => void copiar()}
                className="rounded bg-brand-primary px-2.5 py-1 font-medium text-brand-white hover:bg-brand-primary-800 disabled:opacity-60"
              >
                Copiar link
              </button>
              {emails.length > 0 && (
                <button
                  type="button"
                  disabled={carregando}
                  onClick={() => void enviar()}
                  className="rounded border border-hairline px-2.5 py-1 font-medium text-brand-primary-800 hover:bg-surface-page disabled:opacity-60"
                >
                  Enviar por e-mail
                </button>
              )}
            </div>
            {aviso && (
              <p className={cn("mt-2", aviso.tipo === "ok" ? "text-status-success" : "text-status-danger")}>{aviso.texto}</p>
            )}
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}
