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

/**
 * Selo ▲▼ com fundo claro: verde quando a mudança é boa, vermelho quando é
 * ruim. "compacto" mostra só o % (ou o valor, quando não há %).
 */
export function SeloVariacao({ v, subirEhBom, formato = 'moeda', compacto = false }: {
  v: Variacao | null; subirEhBom: boolean; formato?: 'moeda' | 'percentual'; compacto?: boolean;
}) {
  const { prefs } = useApp();
  if (!v) return null;
  const base = 'numeros inline-flex items-center gap-0.5 whitespace-nowrap rounded-full font-semibold';
  const tam = compacto ? 'px-1.5 py-px text-[11px]' : 'px-2 py-0.5 text-xs';
  if (v.delta === 0) return <span className={`${base} ${tam} bg-slate-100 text-slate-500`}>= igual</span>;
  const subiu = v.delta > 0;
  const bom = subiu === subirEhBom;
  const valor = prefs.ocultarValores ? '' : moeda(Math.abs(v.delta));
  const pct = v.pct === null ? '' : percentual(Math.abs(v.pct), 0);
  const texto =
    formato === 'percentual'
      ? pontosPercentuais(v.delta).replace(/^[+−]/, '')
      : compacto
        ? pct || valor
        : [valor, pct && (valor ? `(${pct})` : pct)].filter(Boolean).join(' ');
  if (!texto) return null;
  return (
    <span className={`${base} ${tam} ${bom ? 'bg-receita/10 text-receita' : 'bg-gasto/10 text-gasto'}`}
      aria-label={`${subiu ? 'subiu' : 'caiu'} ${texto} em relação ao período de comparação`}>
      {subiu ? '▲' : '▼'} {texto}
    </span>
  );
}

/** Cartão: fundo branco, cantos bem arredondados e borda fina (sem sombra). */
export function Cartao({ children, className = '', aoTocar, rotulo }: { children: ReactNode; className?: string; aoTocar?: () => void; rotulo?: string }) {
  // Quem passa um padding próprio (ex.: p-0 numa lista) não leva o p-4 padrão.
  const padding = /(^|\s)p-\S+/.test(className) ? '' : 'p-4 ';
  const classes = `rounded-[18px] border border-slate-200 bg-white ${padding}${className}`;
  return aoTocar ? (
    <button type="button" className={`${classes} text-left transition active:scale-[0.99] active:bg-slate-50`} onClick={aoTocar} aria-label={rotulo}>
      {children}
    </button>
  ) : (
    <section className={classes} aria-label={rotulo}>{children}</section>
  );
}

/** Título de seção, em letras normais (sem caixa-alta). */
export function TituloSecao({ children, acao }: { children: ReactNode; acao?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 className="text-[15px] font-semibold text-slate-800">{children}</h2>
      {acao}
    </div>
  );
}

/** Número em destaque de uma tela (ex.: poupança, riqueza, total). */
export function Destaque({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`mt-0.5 text-[2rem] leading-tight font-bold tracking-tight ${className}`}>{children}</p>;
}

/** Legenda de gráfico fora do canvas: quadradinho colorido + nome. */
export function Legenda({ itens }: { itens: { cor: string; nome: string }[] }) {
  return (
    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500" aria-hidden="true">
      {itens.map((i) => (
        <span key={i.nome} className="flex items-center gap-1"><i className="size-2.5 rounded-[3px]" style={{ background: i.cor }} />{i.nome}</span>
      ))}
    </p>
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
