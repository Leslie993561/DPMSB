"use client";

import { useRef, useState } from "react";
import { BotaoPrimario } from "@/components/shared/PageHeader";

interface Resumo {
  gerados: number;
  semCpf: string[];
  naoIdentificadas: number[];
  paginas: number;
}

/** Envia o PDF do Recibo de Pagamento e baixa um ZIP com um PDF por colaborador, nomeado com o CPF. */
export function SepararRecibosBotao({ tipo = "pagamento" }: { tipo?: "pagamento" | "ferias" } = {}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [processando, setProcessando] = useState(false);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(arquivo: File) {
    setProcessando(true);
    setErro(null);
    setResumo(null);
    try {
      const form = new FormData();
      form.append("arquivo", arquivo);
      form.append("tipo", tipo);
      const res = await fetch("/api/folha-breakdown/separar-recibos", { method: "POST", body: form });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.erro ?? "Não foi possível separar o PDF.");
      }
      const cab = res.headers.get("X-Resumo");
      if (cab) setResumo(JSON.parse(decodeURIComponent(cab)) as Resumo);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "recibos-separados.zip";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao separar o PDF.");
    } finally {
      setProcessando(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void enviar(f);
        }}
      />
      <BotaoPrimario disabled={processando} onClick={() => inputRef.current?.click()}>
        {processando ? "Separando…" : "Separar recibos por CPF"}
      </BotaoPrimario>
      {erro && <p className="max-w-xs text-right text-[11px] text-red-600">{erro}</p>}
      {resumo && (
        <p className="max-w-xs text-right text-[11px] text-foreground-muted">
          {resumo.gerados} arquivo(s) gerado(s) de {resumo.paginas} página(s).
          {resumo.semCpf.length > 0 && <> Sem CPF (nome não encontrado no cadastro): {resumo.semCpf.join(", ")}.</>}
          {resumo.naoIdentificadas.length > 0 && <> Páginas não identificadas: {resumo.naoIdentificadas.join(", ")}.</>}
        </p>
      )}
    </div>
  );
}
