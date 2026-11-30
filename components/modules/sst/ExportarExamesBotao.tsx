"use client";

import { useEffect, useRef, useState } from "react";
import { BotaoPrimario } from "@/components/shared/PageHeader";

const OPCOES = [
  { tipo: "completo", rotulo: "Dados completos", detalhe: "Todo o histórico de todos + situação atual" },
  { tipo: "ativos", rotulo: "Ativos (em dia)", detalhe: "Exames vigentes, inclui os que vencem em 30 dias" },
  { tipo: "vencidos", rotulo: "Vencidos", detalhe: "Realizados e com a periodicidade estourada" },
  { tipo: "pendentes", rotulo: "Pendentes", detalhe: "Exigidos pela função e nunca realizados" },
  { tipo: "avencer", rotulo: "A vencer em 30 dias", detalhe: "Vigentes que vencem no próximo mês" },
];

/** Botão do cabeçalho: escolhe o recorte e baixa a planilha de exames dos colaboradores. */
export function ExportarExamesBotao() {
  const [aberto, setAberto] = useState(false);
  const [baixando, setBaixando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  async function baixar(tipo: string) {
    setBaixando(tipo);
    setErro(null);
    try {
      const res = await fetch(`/api/sst/exames/exportar?tipo=${tipo}`);
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.erro ?? "Não foi possível exportar.");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `exames-${tipo}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      setAberto(false);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao exportar.");
    } finally {
      setBaixando(null);
    }
  }

  return (
    <div ref={ref} className="relative">
      <BotaoPrimario onClick={() => setAberto((v) => !v)}>Exportar planilha ▾</BotaoPrimario>
      {aberto && (
        <div className="absolute right-0 z-30 mt-1 w-72 rounded-md border border-hairline bg-background p-1 shadow-card">
          {OPCOES.map((o) => (
            <button
              key={o.tipo}
              type="button"
              disabled={baixando !== null}
              onClick={() => void baixar(o.tipo)}
              className="flex w-full flex-col rounded px-2.5 py-1.5 text-left hover:bg-brand-primary-050 disabled:opacity-60"
            >
              <span className="text-[12.5px] font-medium text-foreground">{baixando === o.tipo ? "Gerando…" : o.rotulo}</span>
              <span className="text-[10.5px] font-light text-foreground-muted">{o.detalhe}</span>
            </button>
          ))}
          {erro && <p className="px-2.5 py-1 text-[11px] text-red-600">{erro}</p>}
        </div>
      )}
    </div>
  );
}
