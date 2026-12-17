"use client";

/** Em vez da tela genérica "This page couldn't load", mostra o motivo para facilitar o suporte. */
export default function FeriasError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md space-y-3 py-16 text-center">
      <h2 className="text-base font-semibold text-foreground">Não foi possível abrir Férias</h2>
      <p className="text-sm text-foreground-muted">Tente de novo. Se continuar, envie esta mensagem ao DP:</p>
      <p className="rounded border border-hairline bg-surface-page p-2 text-left font-mono text-[11px] break-words text-foreground-muted">
        {error.message || "Erro desconhecido"}
        {error.digest ? ` (código ${error.digest})` : ""}
      </p>
      {error.stack && (
        <pre className="max-h-40 overflow-auto rounded border border-hairline bg-surface-page p-2 text-left font-mono text-[10px] text-foreground-muted">
          {error.stack.split("\n").slice(0, 6).join("\n")}
        </pre>
      )}
      <button type="button" onClick={reset} className="rounded bg-brand-primary px-4 py-2 text-sm font-medium text-brand-white">
        Tentar de novo
      </button>
    </div>
  );
}
