// Componentes pequenos reutilizados pelas telas.
import type { ReactNode } from 'react';
import type { Variacao } from '../../metrics/comparacao';
import { useApp } from '../estado/AppEstado';
import { moeda, percentual, pontosPercentuais } from '../formato';

/** Valor em R$ que respeita o "olho" (ocultar valores). */
export function Moeda({ centavos, className = '' }: { centavos: number; className?: string }) {
  const { prefs } = useApp();
  // Com o olho fechado nem a cor entrega se o valor é negativo.
  const cor = centavos < 0 && !prefs.ocultarValores ? 'text-gasto' : '';
  return <span className={`numeros whitespace-nowrap ${cor} ${className}`}>{moeda(centavos, prefs.ocultarValores)}</span>;
}

/** Selo ▲▼ com a variação em R$ e %, verde quando a mudança é boa. */
export function SeloVariacao({ v, subirEhBom, formato = 'moeda' }: { v: Variacao | null; subirEhBom: boolean; formato?: 'moeda' | 'percentual' }) {
  const { prefs } = useApp();
  if (!v) return null;
  if (v.delta === 0) return <span className="text-xs text-slate-500">= igual</span>;
  const subiu = v.delta > 0;
  const bom = subiu === subirEhBom;
  const texto =
    formato === 'percentual'
      ? pontosPercentuais(v.delta)
      : `${prefs.ocultarValores ? '' : `${subiu ? '+' : '−'}${moeda(Math.abs(v.delta))} `}${v.pct === null ? '' : `(${percentual(Math.abs(v.pct), 0)})`}`;
  return (
    <span className={`numeros text-xs font-medium ${bom ? 'text-receita' : 'text-gasto'}`}>
      {subiu ? '▲' : '▼'} {texto}
    </span>
  );
}

export function Cartao({ children, className = '', aoTocar, rotulo }: { children: ReactNode; className?: string; aoTocar?: () => void; rotulo?: string }) {
  const classes = `rounded-2xl bg-white p-4 shadow-sm ${className}`;
  return aoTocar ? (
    <button type="button" className={`${classes} text-left transition active:scale-[0.98] active:bg-slate-50`} onClick={aoTocar} aria-label={rotulo}>
      {children}
    </button>
  ) : (
    <section className={classes} aria-label={rotulo}>{children}</section>
  );
}

export function TituloSecao({ children, acao }: { children: ReactNode; acao?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{children}</h2>
      {acao}
    </div>
  );
}

export function Chip({ ativo, children, aoTocar, aoRemover }: { ativo?: boolean; children: ReactNode; aoTocar?: () => void; aoRemover?: () => void }) {
  const cls = ativo ? 'border-marca bg-marca-clara text-marca' : 'border-slate-300 bg-white text-slate-700';
  return (
    <span className={`inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border text-sm ${cls}`}>
      <button type="button" className="px-3 py-1.5" onClick={aoTocar} disabled={!aoTocar} aria-pressed={ativo}>{children}</button>
      {aoRemover && (
        <button type="button" className="-ml-2 flex min-h-11 min-w-11 items-center justify-center text-lg leading-none" onClick={aoRemover} aria-label={`Remover filtro ${String(children)}`}>×</button>
      )}
    </span>
  );
}

export function EstadoVazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <p className="text-base font-medium text-slate-700">{titulo}</p>
      {texto && <p className="mt-1 text-sm text-slate-500">{texto}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  );
}

export function Botao({ children, aoTocar, variante = 'primario', className = '', desativado }: {
  children: ReactNode; aoTocar?: () => void; variante?: 'primario' | 'secundario' | 'perigo'; className?: string; desativado?: boolean;
}) {
  const cores = {
    primario: 'bg-marca text-sobre active:bg-teal-800',
    secundario: 'bg-white text-slate-800 border border-slate-300 active:bg-slate-100',
    perigo: 'bg-white text-gasto border border-red-300 active:bg-red-50',
  }[variante];
  return (
    <button type="button" className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-medium disabled:opacity-50 ${cores} ${className}`}
      onClick={aoTocar} disabled={desativado}>
      {children}
    </button>
  );
}
