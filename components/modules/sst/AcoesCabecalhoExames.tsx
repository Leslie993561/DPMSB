"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { formatarMoeda } from "@/lib/format";
import { AnexarDocumentosFaturaModal } from "@/components/modules/sst/ExamesPageClient";
import { ExportarExamesBotao } from "@/components/modules/sst/ExportarExamesBotao";

/** Ações do cabeçalho de Exames Ocupacionais: anexar documentos da fatura, importar a fatura (PDF) e exportar planilha. */
export function AcoesCabecalhoExames() {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [anexandoDocs, setAnexandoDocs] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  async function importar(arquivo: File) {
    setEnviando(true);
    setAviso(null);
    const form = new FormData();
    form.append("arquivo", arquivo);
    const resp = await fetch("/api/sst/exames/faturas", { method: "POST", body: form });
    const dados = (await resp.json().catch(() => ({}))) as {
      erro?: string;
      fechamento?: string;
      total?: number;
      asos?: number;
      substituiu?: boolean;
      divergeDaSoma?: boolean;
    };
    setEnviando(false);
    if (!resp.ok) {
      setAviso({ tipo: "erro", texto: dados.erro ?? "Não foi possível importar a fatura." });
      return;
    }
    setAviso({
      tipo: "ok",
      texto: `Fatura de ${dados.fechamento} ${dados.substituiu ? "substituída" : "importada"}: ${dados.asos} ASO(s), total ${formatarMoeda(dados.total ?? 0)}.${dados.divergeDaSoma ? " Atenção: a soma dos ASOs difere do total impresso na fatura." : ""}`,
    });
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setAnexandoDocs(true)}
          title="Anexar fatura, NF e boleto do mês"
          aria-label="Anexar documentos do mês"
          className="rounded-md border border-hairline px-2.5 py-1.5 text-[14px] text-brand-primary hover:bg-brand-primary-100"
        >
          📎
        </button>
        <label
          className={cn(
            "cursor-pointer rounded bg-brand-primary px-3 py-1.5 text-[12.5px] font-medium text-brand-white shadow-card hover:bg-brand-primary-hover",
            enviando && "pointer-events-none opacity-60",
          )}
        >
          {enviando ? "Importando…" : "Importar fatura (PDF)"}
          <input
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              e.target.value = "";
              if (arquivo) void importar(arquivo);
            }}
          />
        </label>
        <ExportarExamesBotao />
      </div>
      {aviso && (
        <p className={cn("max-w-md rounded-md px-2 py-1 text-right text-[11px]", aviso.tipo === "ok" ? "bg-status-success-bg text-status-success" : "bg-status-danger-bg text-status-danger")}>
          {aviso.texto}
        </p>
      )}
      {anexandoDocs && <AnexarDocumentosFaturaModal onFechar={() => setAnexandoDocs(false)} onSalvo={() => setAnexandoDocs(false)} />}
    </div>
  );
}
