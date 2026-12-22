"use client";

import { useEffect, useState } from "react";
import type { PeriodoDoHistorico } from "@/lib/db/historicoFerias";
import type { StatusLancamento } from "@/lib/db/lancamentosFerias";
import { Badge, type CorBadge } from "@/components/shared/Badge";
import { AvisoAntecipada } from "@/components/modules/ferias/PeriodoDetalheModal";
import { formatarDataBr } from "@/lib/format";
import { cn } from "@/lib/cn";

const ROTULO_STATUS: Record<StatusLancamento, { label: string; cor: CorBadge }> = {
  programada: { label: "Programada", cor: "azul" },
  concluida: { label: "Concluída", cor: "verde" },
  cancelada: { label: "Cancelada", cor: "neutro" },
  alterada: { label: "Alterada", cor: "amarelo" },
};

const LINHA = "border-b border-brand-surface/60 last:border-0 dark:border-brand-neutral/20";

/**
 * Aba "Férias" do perfil do colaborador — somente leitura: períodos
 * aquisitivo/concessivo, quando foram tiradas e se estão concluídas ou
 * programadas. Programar, dar baixa e cancelar continuam no módulo Férias.
 */
export function FeriasColaboradorPanel({ colaboradorId }: { colaboradorId: number }) {
  const [periodos, setPeriodos] = useState<PeriodoDoHistorico[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    fetch(`/api/colaboradores/${colaboradorId}/historico-ferias`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.erro ?? "Não foi possível carregar o histórico de férias.");
        if (!cancelado) setPeriodos(d.periodos ?? []);
      })
      .catch((e: Error) => !cancelado && setErro(e.message));
    return () => {
      cancelado = true;
    };
  }, [colaboradorId]);

  if (erro) return <p className="text-[12.5px] text-status-danger">{erro}</p>;
  if (periodos === null) return <p className="text-[12.5px] text-foreground-muted">Carregando férias…</p>;
  if (periodos.length === 0) {
    return <p className="text-[12.5px] text-foreground-muted">Nenhum período aquisitivo cadastrado.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-brand-surface dark:border-brand-neutral/30">
      <table className="w-full min-w-[640px] text-[12.5px]">
        <thead>
          <tr className="border-b border-brand-surface text-left text-[10.5px] font-semibold tracking-wide text-foreground-muted uppercase dark:border-brand-neutral/30">
            <th className="px-3 py-2">Período aquisitivo</th>
            <th className="px-3 py-2">Período concessivo</th>
            <th className="px-3 py-2">Período de férias</th>
            <th className="px-3 py-2 text-right">Dias</th>
            <th className="px-3 py-2">Situação</th>
          </tr>
        </thead>
        <tbody>
          {periodos.flatMap((per) => {
            const aquisitivo = `${formatarDataBr(per.aquisitivoInicio)} – ${formatarDataBr(per.aquisitivoFim)}`;
            const concessivo = `${formatarDataBr(per.concessivoInicio)} – ${formatarDataBr(per.concessivoFim)}`;

            if (per.ferias.length === 0) {
              return [
                <tr key={`p${per.periodoId}`} className={LINHA}>
                  <td className="px-3 py-2 whitespace-nowrap text-foreground">{aquisitivo}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-foreground-muted">{concessivo}</td>
                  <td className="px-3 py-2 text-foreground-muted">—</td>
                  <td className="px-3 py-2 text-right text-foreground-muted">—</td>
                  <td className="px-3 py-2">
                    <Badge cor="neutro">Sem gozo</Badge>
                  </td>
                </tr>,
              ];
            }

            return per.ferias.map((f, i) => (
              <tr key={f.lancamentoId} className={cn(LINHA, f.status === "cancelada" && "opacity-60")}>
                <td className="px-3 py-2 whitespace-nowrap text-foreground">{i === 0 ? aquisitivo : ""}</td>
                <td className="px-3 py-2 whitespace-nowrap text-foreground-muted">{i === 0 ? concessivo : ""}</td>
                <td className="px-3 py-2 whitespace-nowrap text-foreground">
                  {f.inicio ? formatarDataBr(f.inicio) : "—"}
                  {f.fim ? ` – ${formatarDataBr(f.fim)}` : ""}
                  {f.status !== "cancelada" && f.inicio && f.inicio.slice(0, 10) < per.concessivoInicio.slice(0, 10) && (
                    <AvisoAntecipada concessivoInicio={formatarDataBr(per.concessivoInicio)} />
                  )}
                  {f.abonoInicio && (
                    <span className="block text-[10px] text-foreground-muted">
                      abono {formatarDataBr(f.abonoInicio)}
                      {f.abonoFim ? ` – ${formatarDataBr(f.abonoFim)}` : ""}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap text-foreground">
                  {f.dias}
                  {f.diasAbono > 0 && <span className="block text-[10px] text-foreground-muted">+{f.diasAbono} abono</span>}
                </td>
                <td className="px-3 py-2">
                  <Badge cor={ROTULO_STATUS[f.status].cor}>{ROTULO_STATUS[f.status].label}</Badge>
                </td>
              </tr>
            ));
          })}
        </tbody>
      </table>
    </div>
  );
}
