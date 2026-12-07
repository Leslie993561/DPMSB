"use client";

import { useState } from "react";

/**
 * Tela que aparece antes do conteúdo do link: a pessoa digita o e-mail, recebe uma
 * mensagem com o botão de liberação e, ao clicar, o conteúdo abre neste navegador.
 * Vale para colaborador já cadastrado e para pré-cadastro de novo colaborador.
 */
export function LiberacaoEmail({ token, erroInicial }: { token: string; erroInicial?: string | null }) {
  const [email, setEmail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState<string | null>(erroInicial ?? null);

  async function pedirLiberacao(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const res = await fetch(`/api/convites/token/${token}/liberacao`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(data.erro ?? "Não foi possível enviar o e-mail.");
        return;
      }
      setEnviado(true);
    } catch {
      setErro("Falha de comunicação com o servidor.");
    } finally {
      setEnviando(false);
    }
  }

  if (enviado) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center">
        <span className="text-2xl">📧</span>
        <p className="text-[14px] font-semibold text-foreground">Verifique seu e-mail</p>
        <p className="max-w-sm text-[12.5px] text-foreground-muted">
          Se <strong className="text-foreground">{email.trim()}</strong> for o e-mail autorizado para este link, você vai receber uma
          mensagem com o botão <strong>Liberar meu cadastro</strong>. Clique nele para abrir o formulário (o botão vale por 30 minutos).
        </p>
        <button type="button" onClick={() => setEnviado(false)} className="mt-2 text-[12px] font-medium text-brand-primary hover:underline">
          Usar outro e-mail
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={pedirLiberacao} className="flex flex-col gap-3 py-2">
      <div className="flex flex-col items-center gap-1 text-center">
        <span className="text-2xl">🔐</span>
        <p className="text-[14px] font-semibold text-foreground">Confirme seu e-mail para continuar</p>
        <p className="max-w-sm text-[12.5px] text-foreground-muted">
          Digite o e-mail para o qual o RH enviou este link. Vamos mandar uma mensagem com um botão para liberar o seu cadastro.
        </p>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-[10.5px] font-medium text-foreground-muted">E-mail</span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="seu.nome@empresa.com.br"
          className="w-full rounded border border-hairline bg-background px-2.5 py-1.5 text-[13px] text-foreground placeholder:text-foreground-muted/60"
        />
      </label>
      {erro && <p className="rounded-md bg-status-danger/10 px-3 py-2 text-[12px] text-status-danger">{erro}</p>}
      <button
        type="submit"
        disabled={enviando || !email.trim()}
        className="rounded-md bg-brand-primary px-3 py-2 text-[13px] font-semibold text-brand-white hover:bg-brand-primary-hover disabled:opacity-50"
      >
        {enviando ? "Enviando…" : "Enviar e-mail de liberação"}
      </button>
    </form>
  );
}
