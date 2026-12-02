"use client";

import { useEffect, useRef, useState } from "react";
import type { Colaborador } from "@/lib/db/colaboradores";
import { abreviarNome } from "@/lib/format";

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? (partes[partes.length - 1][0] ?? "") : "")).toUpperCase();
}

/** Galeria de fotos dos colaboradores (comunicados internos). O lápis, discreto, troca a foto — só para quem edita. */
export function FotosGaleria({ colaboradores, somenteLeitura }: { colaboradores: Colaborador[]; somenteLeitura: boolean }) {
  const [versoes, setVersoes] = useState<Record<number, string>>({});
  const [enviando, setEnviando] = useState<number | null>(null);
  const [erro, setErro] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const alvoRef = useRef<number | null>(null);

  useEffect(() => {
    void fetch("/api/colaboradores/fotos")
      .then((r) => r.json())
      .then((d: { fotos?: Record<number, string> }) => setVersoes(d.fotos ?? {}))
      .catch(() => {});
  }, []);

  function escolher(id: number) {
    alvoRef.current = id;
    inputRef.current?.click();
  }

  async function enviar(arquivo: File | undefined) {
    const id = alvoRef.current;
    if (!arquivo || id === null) return;
    setErro("");
    setEnviando(id);
    try {
      const form = new FormData();
      form.append("arquivo", arquivo);
      const resp = await fetch(`/api/colaboradores/${id}/foto`, { method: "POST", body: form });
      const dados = (await resp.json().catch(() => ({}))) as { erro?: string };
      if (!resp.ok) {
        setErro(dados.erro ?? "Não foi possível salvar a foto.");
        return;
      }
      setVersoes((v) => ({ ...v, [id]: String(Date.now()) }));
    } finally {
      setEnviando(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="rounded-md border border-hairline bg-background p-4 shadow-card">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void enviar(e.target.files?.[0])}
      />
      {erro && <p className="mb-3 text-[12px] text-status-danger">{erro}</p>}
      {colaboradores.length === 0 ? (
        <p className="text-sm text-foreground-muted">Nenhum colaborador neste filtro.</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-4">
          {colaboradores.map((c) => {
            const versao = versoes[c.id];
            return (
              <li key={c.id} className="group flex flex-col items-center gap-1.5 text-center">
                <div className="relative">
                  {versao ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/colaboradores/${c.id}/foto?v=${encodeURIComponent(versao)}`}
                      alt={`Foto de ${c.nome}`}
                      className="h-24 w-24 rounded-full border border-hairline object-cover"
                    />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-full border border-hairline bg-brand-primary-100 text-lg font-semibold text-brand-primary-800">
                      {iniciais(c.nome)}
                    </div>
                  )}
                  {enviando === c.id && (
                    <div className="absolute inset-0 flex items-center justify-center rounded-full bg-background/70 text-[10px] text-foreground-muted">
                      Enviando...
                    </div>
                  )}
                  {!somenteLeitura && enviando !== c.id && (
                    <button
                      type="button"
                      onClick={() => escolher(c.id)}
                      title={versao ? "Alterar foto" : "Adicionar foto"}
                      aria-label={`${versao ? "Alterar" : "Adicionar"} foto de ${c.nome}`}
                      className="absolute -right-1 bottom-1 flex h-6 w-6 items-center justify-center rounded-full border border-hairline bg-background text-foreground-muted opacity-60 shadow-card transition hover:text-brand-primary hover:opacity-100 group-hover:opacity-100"
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor" className="h-3 w-3">
                        <path d="M13.586 3.586a2 2 0 1 1 2.828 2.828l-.793.793-2.828-2.828.793-.793ZM11.379 5.793 3 14.172V17h2.828l8.38-8.379-2.83-2.828Z" />
                      </svg>
                    </button>
                  )}
                </div>
                <p className="line-clamp-2 text-[11.5px] leading-tight font-medium text-foreground" title={c.nome}>
                  {abreviarNome(c.nome)}
                </p>
                {c.departamento && (
                  <p className="line-clamp-1 text-[10.5px] font-light text-foreground-muted">{c.departamento}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
