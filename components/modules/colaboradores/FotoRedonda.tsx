"use client";

import { useEffect, useState } from "react";

/** Mapa { colaboradorId: atualizadoEm } de quem tem foto — a versão entra na URL para o navegador renovar o cache ao trocar a foto. */
export const EVENTO_FOTO_ALTERADA = "colaborador-foto-alterada";

export function useFotosVersoes(): Record<number, string> {
  const [versoes, setVersoes] = useState<Record<number, string>>({});
  useEffect(() => {
    const carregar = () =>
      void fetch("/api/colaboradores/fotos")
        .then((r) => r.json())
        .then((d: { fotos?: Record<number, string> }) => setVersoes(d.fotos ?? {}))
        .catch(() => {});
    carregar();
    // Trocar a foto na janela de edição atualiza a miniatura da tabela sem recarregar a página.
    window.addEventListener(EVENTO_FOTO_ALTERADA, carregar);
    return () => window.removeEventListener(EVENTO_FOTO_ALTERADA, carregar);
  }, []);
  return versoes;
}

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? (partes[partes.length - 1][0] ?? "") : "")).toUpperCase();
}

/** Miniatura redonda da foto do colaborador (iniciais quando ainda não tem foto). */
export function FotoRedonda({ id, nome, versao, tamanho = 28 }: { id: number; nome: string; versao?: string; tamanho?: number }) {
  const estilo = { width: tamanho, height: tamanho };
  if (!versao) {
    return (
      <span
        style={{ ...estilo, fontSize: Math.round(tamanho * 0.36) }}
        className="inline-flex items-center justify-center rounded-full border border-hairline bg-brand-primary-100 font-semibold text-brand-primary-800"
        aria-hidden
      >
        {iniciais(nome)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/colaboradores/${id}/foto?v=${encodeURIComponent(versao)}`}
      alt={`Foto de ${nome}`}
      loading="lazy"
      style={estilo}
      className="inline-block rounded-full border border-hairline object-cover"
    />
  );
}
