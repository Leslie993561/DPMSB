"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/shared/Modal";
import { abreviarNome } from "@/lib/format";
import { EVENTO_FOTO_ALTERADA } from "./FotoRedonda";

interface FotoExtra {
  id: number;
  nome: string;
  parentesco: string;
}

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? (partes[partes.length - 1][0] ?? "") : "")).toUpperCase();
}

function LapisIcone({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden>
      <path d="M13.586 3.586a2 2 0 1 1 2.828 2.828l-.793.793-2.828-2.828.793-.793ZM11.379 5.793 3 14.172V17h2.828l8.38-8.379-2.83-2.828Z" />
    </svg>
  );
}

/** Foto redonda que se recarrega sozinha quando `versao` muda; cai nas iniciais se o colaborador ainda não tem foto. */
function Retrato(props: { id: number; nome: string; versao: number; tamanho: number }) {
  // key por versão/colaborador: cada foto nova começa sem o estado de "falhou".
  return <RetratoInterno key={`${props.id}-${props.versao}`} {...props} />;
}

function RetratoInterno({ id, nome, versao, tamanho }: { id: number; nome: string; versao: number; tamanho: number }) {
  const [semFoto, setSemFoto] = useState(false);
  const estilo = { width: tamanho, height: tamanho };
  if (semFoto) {
    return (
      <span
        style={{ ...estilo, fontSize: Math.round(tamanho * 0.36) }}
        className="inline-flex items-center justify-center rounded-full border border-hairline bg-brand-primary-100 font-semibold text-brand-primary-800"
      >
        {iniciais(nome)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/colaboradores/${id}/foto?v=${versao}`}
      alt={`Foto de ${nome}`}
      style={estilo}
      onError={() => setSemFoto(true)}
      className="rounded-full border border-hairline object-cover"
    />
  );
}

/**
 * Avatar do cabeçalho da edição do colaborador: a foto ao lado do nome e, discreto,
 * o lápis que abre a janela para trocar a foto e cadastrar outras (familiares).
 */
export function FotoPerfil({ colaboradorId, nome, somenteLeitura, tamanho = 36 }: { colaboradorId: number; nome: string; somenteLeitura: boolean; tamanho?: number }) {
  const [versao, setVersao] = useState(() => Date.now());
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <div className="relative shrink-0">
        <Retrato id={colaboradorId} nome={nome} versao={versao} tamanho={tamanho} />
        {!somenteLeitura && (
          <button
            type="button"
            onClick={() => setAberto(true)}
            title="Editar fotos"
            aria-label="Editar fotos do colaborador"
            className="absolute -right-1 -bottom-1 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-hairline bg-background text-foreground-muted opacity-70 shadow-card transition hover:text-brand-primary hover:opacity-100"
          >
            <LapisIcone className="h-2.5 w-2.5" />
          </button>
        )}
      </div>
      {aberto && (
        <EditorFotos
          colaboradorId={colaboradorId}
          nome={nome}
          versao={versao}
          onFotoTrocada={() => {
            setVersao(Date.now());
            window.dispatchEvent(new Event(EVENTO_FOTO_ALTERADA));
          }}
          onFechar={() => setAberto(false)}
        />
      )}
    </>
  );
}

function EditorFotos({
  colaboradorId,
  nome,
  versao,
  onFotoTrocada,
  onFechar,
}: {
  colaboradorId: number;
  nome: string;
  versao: number;
  onFotoTrocada: () => void;
  onFechar: () => void;
}) {
  const principalRef = useRef<HTMLInputElement>(null);
  const [trocando, setTrocando] = useState(false);
  const [erro, setErro] = useState("");

  const [extras, setExtras] = useState<FotoExtra[]>([]);
  const [versaoExtras, setVersaoExtras] = useState(() => Date.now());
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [nomePessoa, setNomePessoa] = useState("");
  const [parentesco, setParentesco] = useState("");
  const [enviando, setEnviando] = useState(false);
  const extraRef = useRef<HTMLInputElement>(null);

  const [recarregar, setRecarregar] = useState(0);
  useEffect(() => {
    let vivo = true;
    fetch(`/api/colaboradores/${colaboradorId}/fotos-extras`)
      .then((r) => r.json())
      .then((d: { fotos?: FotoExtra[] }) => {
        if (vivo) setExtras(d.fotos ?? []);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [colaboradorId, recarregar]);

  const previa = useMemo(() => (arquivo ? URL.createObjectURL(arquivo) : null), [arquivo]);
  useEffect(() => {
    return () => {
      if (previa) URL.revokeObjectURL(previa);
    };
  }, [previa]);

  async function trocarPrincipal(f: File | undefined) {
    if (!f) return;
    setErro("");
    setTrocando(true);
    try {
      const form = new FormData();
      form.append("arquivo", f);
      const resp = await fetch(`/api/colaboradores/${colaboradorId}/foto`, { method: "POST", body: form });
      const dados = (await resp.json().catch(() => ({}))) as { erro?: string };
      if (!resp.ok) {
        setErro(dados.erro ?? "Não foi possível salvar a foto.");
        return;
      }
      onFotoTrocada();
    } finally {
      setTrocando(false);
      if (principalRef.current) principalRef.current.value = "";
    }
  }

  async function adicionarExtra() {
    if (!arquivo) return setErro("Escolha a foto.");
    if (!nomePessoa.trim()) return setErro("Informe o nome de quem aparece na foto.");
    if (!parentesco.trim()) return setErro("Informe o grau de parentesco.");
    setErro("");
    setEnviando(true);
    try {
      const form = new FormData();
      form.append("arquivo", arquivo);
      form.append("nome", nomePessoa.trim());
      form.append("parentesco", parentesco.trim());
      const resp = await fetch(`/api/colaboradores/${colaboradorId}/fotos-extras`, { method: "POST", body: form });
      const dados = (await resp.json().catch(() => ({}))) as { erro?: string };
      if (!resp.ok) {
        setErro(dados.erro ?? "Não foi possível salvar a foto.");
        return;
      }
      setArquivo(null);
      setNomePessoa("");
      setParentesco("");
      if (extraRef.current) extraRef.current.value = "";
      setVersaoExtras(Date.now());
      setRecarregar((n) => n + 1);
    } finally {
      setEnviando(false);
    }
  }

  async function excluirExtra(f: FotoExtra) {
    if (!window.confirm(`Remover a foto de ${f.nome} (${f.parentesco})?`)) return;
    const resp = await fetch(`/api/colaboradores/${colaboradorId}/fotos-extras/${f.id}`, { method: "DELETE" });
    if (!resp.ok) return setErro("Não foi possível remover a foto.");
    setRecarregar((n) => n + 1);
  }

  const campo =
    "w-full rounded border border-hairline bg-background px-2 py-1.5 text-[12px] text-foreground dark:border-brand-neutral/30";

  return (
    <Modal aberto onFechar={onFechar} eyebrow="Fotos" titulo={abreviarNome(nome)} subtitulo="Foto do colaborador e outras fotos do perfil" largura="34rem">
      <input
        ref={principalRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void trocarPrincipal(e.target.files?.[0])}
      />

      {/* Foto principal */}
      <div className="flex flex-col items-center gap-2 pb-4">
        <div className="relative">
          <Retrato id={colaboradorId} nome={nome} versao={versao} tamanho={144} />
          {trocando && (
            <div className="absolute inset-0 flex items-center justify-center rounded-full bg-background/70 text-[11px] text-foreground-muted">
              Enviando...
            </div>
          )}
          {!trocando && (
            <button
              type="button"
              onClick={() => principalRef.current?.click()}
              title="Alterar foto"
              aria-label="Alterar foto do colaborador"
              className="absolute right-1 bottom-2 flex h-7 w-7 items-center justify-center rounded-full border border-hairline bg-background text-foreground-muted shadow-card transition hover:text-brand-primary"
            >
              <LapisIcone className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <p className="text-[12px] font-medium text-foreground">{nome}</p>
      </div>

      {erro && <p className="mb-3 rounded border border-status-danger bg-status-danger-bg px-3 py-2 text-[12px] text-status-danger">{erro}</p>}

      {/* Outras fotos */}
      <div className="border-t border-hairline pt-4">
        <h3 className="text-[12px] font-semibold text-foreground">Outras fotos do perfil</h3>
        <p className="mb-3 text-[11px] text-foreground-muted">Familiares e dependentes: escolha a foto e diga quem é e o grau de parentesco.</p>

        {extras.length > 0 && (
          <ul className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-3">
            {extras.map((f) => (
              <li key={f.id} className="group relative flex flex-col items-center gap-1 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/colaboradores/${colaboradorId}/fotos-extras/${f.id}?v=${versaoExtras}`}
                  alt={`Foto de ${f.nome}`}
                  className="h-20 w-20 rounded-full border border-hairline object-cover"
                />
                <p className="line-clamp-2 text-[11px] leading-tight font-medium text-foreground">{f.nome}</p>
                <p className="text-[10px] font-light text-foreground-muted">{f.parentesco}</p>
                <button
                  type="button"
                  onClick={() => void excluirExtra(f)}
                  title="Remover foto"
                  aria-label={`Remover foto de ${f.nome}`}
                  className="absolute top-0 right-2 flex h-5 w-5 items-center justify-center rounded-full border border-hairline bg-background text-[11px] leading-none text-foreground-muted opacity-0 transition group-hover:opacity-100 hover:text-status-danger"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-start gap-3 rounded-md border border-hairline bg-surface-page p-3">
          <button
            type="button"
            onClick={() => extraRef.current?.click()}
            title="Escolher foto"
            className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-dashed border-brand-primary/50 bg-background text-[22px] text-brand-primary transition-colors hover:bg-brand-primary-100"
          >
            {previa ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previa} alt="Prévia" className="h-full w-full object-cover" />
            ) : (
              "+"
            )}
          </button>
          <input
            ref={extraRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <input value={nomePessoa} onChange={(e) => setNomePessoa(e.target.value)} placeholder="Nome de quem aparece na foto" maxLength={120} className={campo} />
            <input value={parentesco} onChange={(e) => setParentesco(e.target.value)} placeholder="Grau de parentesco (ex.: filho, esposa)" maxLength={60} className={campo} />
            <button
              type="button"
              onClick={() => void adicionarExtra()}
              disabled={enviando}
              className="self-start rounded bg-brand-primary px-3 py-1.5 text-[12px] font-medium text-brand-white transition-colors hover:bg-brand-primary-hover disabled:opacity-50"
            >
              {enviando ? "Enviando..." : "Adicionar foto"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
