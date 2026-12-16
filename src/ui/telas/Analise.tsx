// Tela Análise: cards de insights, ordenados por impacto em R$.
// As regras ficam em src/insights (aqui só exibimos o resultado).
import { useMemo } from 'react';
import { gerarInsights } from '../../insights/regras';
import type { Insight, Severidade, Trecho } from '../../insights/tipos';
import { descreverPeriodo } from '../../metrics/periodo';
import { Cartao, EstadoVazio } from '../componentes/base';
import { useApp } from '../estado/AppEstado';
import { moeda, percentual, pontosPercentuais } from '../formato';

const ESTILO: Record<Severidade, { icone: string; cor: string; fundo: string; nome: string }> = {
  alerta: { icone: '!', cor: 'text-gasto', fundo: 'bg-gasto/10 text-gasto', nome: 'Alerta' },
  atencao: { icone: '●', cor: 'text-amber-700', fundo: 'bg-amber-50 text-amber-600', nome: 'Atenção' },
  positivo: { icone: '✓', cor: 'text-receita', fundo: 'bg-receita/10 text-receita', nome: 'Positivo' },
  info: { icone: 'i', cor: 'text-investido', fundo: 'bg-investido/10 text-investido', nome: 'Informação' },
};

const NUM = (casas: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

/** Mostra os trechos do texto, formatando os valores (e respeitando o "olho"). */
function Texto({ trechos, ocultar }: { trechos: Trecho[]; ocultar: boolean }) {
  return (
    <>
      {trechos.map((t, i) => {
        if (typeof t === 'string') return <span key={i}>{t}</span>;
        let s: string;
        if ('moeda' in t) s = moeda(t.moeda, ocultar);
        else if ('pct' in t) s = percentual(t.pct);
        else if ('pp' in t) s = pontosPercentuais(t.pp);
        else s = NUM(t.casas ?? 0).format(t.numero);
        return <span key={i} className="numeros whitespace-nowrap font-medium">{s}</span>;
      })}
    </>
  );
}

function CardInsight({ insight }: { insight: Insight }) {
  const { prefs, abrirLancamentos } = useApp();
  const e = ESTILO[insight.severidade];
  return (
    <Cartao rotulo={insight.titulo}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-start gap-2.5 text-[15px] font-semibold leading-snug">
          <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${e.fundo}`} aria-label={e.nome}>{e.icone}</span>
          <span className="pt-0.5">{insight.titulo}</span>
        </h2>
        {insight.destaque && (
          <span className={`shrink-0 pt-0.5 text-right text-sm font-semibold ${e.cor}`}><Texto trechos={insight.destaque} ocultar={prefs.ocultarValores} /></span>
        )}
      </div>
      <p className="mt-1.5 pl-[2.375rem] text-sm text-slate-600">
        <Texto trechos={insight.texto} ocultar={prefs.ocultarValores} />
      </p>
      {insight.filtro && (
        <button className="mt-2 min-h-9 pl-[2.375rem] text-sm font-medium text-marca" onClick={() => abrirLancamentos(insight.filtro!)}>
          Ver lançamentos ›
        </button>
      )}
    </Cartao>
  );
}

export function TelaAnalise() {
  const { base, periodo, periodoComparacao, hoje } = useApp();
  const { insights, falhas } = useMemo(
    () => gerarInsights({ base: base!, periodo, comparacao: periodoComparacao, hoje }),
    [base, periodo, periodoComparacao, hoje],
  );

  if (insights.length === 0) {
    return <EstadoVazio titulo="Ainda não há o que analisar" texto="Os insights precisam de alguns meses de lançamentos. Importe mais dados ou escolha um período maior." />;
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500">
        {insights.length} insights para {descreverPeriodo(periodo)}: primeiro os alertas, depois os pontos de atenção e as boas notícias; dentro de cada grupo, o maior impacto em R$ por mês.
      </p>
      {insights.map((i) => <CardInsight key={i.id} insight={i} />)}
      {falhas.length > 0 && (
        <p className="text-xs text-slate-400">Algumas análises não puderam ser calculadas: {falhas.join('; ')}</p>
      )}
    </div>
  );
}
