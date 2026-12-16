// Barra superior fixa: seletor GLOBAL de período, modo de comparação e o
// botão de "olho" (ocultar valores em público).
// O período pode ser um atalho ("Este ano", "Tudo"...) ou meses marcados um a
// um com caixinhas: "Todos", uma por ano e uma por mês.
import { useEffect, useRef, useState } from 'react';
import {
  descreverPeriodo,
  mesesDoPeriodo,
  NOMES_ATALHOS,
  type AtalhoPeriodo,
  type ModoComparacao,
} from '../../metrics/periodo';
import { alternarGrupo, alternarMes, estadoDoGrupo, mesesDisponiveis, mesesPorAno, type EstadoCaixa } from '../../metrics/selecao';
import { useApp } from '../estado/AppEstado';
import { BottomSheet } from './BottomSheet';
import { Chip } from './base';
import { IconeOlho, IconeOlhoFechado, IconeSeta } from './Icones';

const ATALHOS: AtalhoPeriodo[] = ['este-mes', 'mes-passado', 'ultimos-3', 'ultimos-6', 'ultimos-12', 'este-ano', 'ano-passado', 'tudo'];
const COMPARACOES: { modo: ModoComparacao; nome: string }[] = [
  { modo: 'anterior', nome: 'Período anterior' },
  { modo: 'ano-passado', nome: 'Mesmo período do ano passado' },
  { modo: 'nenhuma', nome: 'Sem comparação' },
];
const NOME_CURTO_COMPARACAO: Record<ModoComparacao, string> = { anterior: 'vs. anterior', 'ano-passado': 'vs. ano passado', nenhuma: 'sem comparação' };
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Caixinha de marcar com o estado "alguns" (traço) para ano e "Todos". */
function Caixa({ estado, aoTocar, children, forte }: { estado: EstadoCaixa; aoTocar: () => void; children: string; forte?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = estado === 'alguns';
  }, [estado]);
  return (
    <label className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 active:bg-slate-100 ${forte ? 'font-semibold' : ''}`}>
      <input ref={ref} type="checkbox" className="h-5 w-5 accent-teal-700" checked={estado === 'todos'} onChange={aoTocar} />
      {children}
    </label>
  );
}

export function Cabecalho() {
  const { prefs, alterarPrefs, periodo, periodoComparacao, base, hoje } = useApp();
  const [aberto, setAberto] = useState(false);
  const disponiveis = base ? mesesDisponiveis(base, hoje) : [hoje.slice(0, 7)];
  const anos = mesesPorAno(disponiveis);

  // Caixinhas mostram os meses do período atual (mesmo quando veio de um atalho).
  const marcados = prefs.atalho === 'selecao' ? (prefs.mesesEscolhidos ?? []) : mesesDoPeriodo(periodo);
  const escolher = (meses: string[]) => alterarPrefs({ atalho: 'selecao', mesesEscolhidos: meses });
  const semNenhum = prefs.atalho === 'selecao' && marcados.length === 0;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-2">
        <button className="flex min-h-11 flex-1 items-center gap-1 rounded-xl px-2 text-left active:bg-slate-100" onClick={() => setAberto(true)} aria-label="Escolher período">
          <span className="flex flex-col leading-tight">
            <span className="flex items-center gap-1 font-semibold">
              {NOMES_ATALHOS[prefs.atalho]} <IconeSeta width={16} height={16} />
            </span>
            <span className="text-xs text-slate-500">
              {descreverPeriodo(periodo)}
              {periodoComparacao && ` · ${NOME_CURTO_COMPARACAO[prefs.comparacao]} (${descreverPeriodo(periodoComparacao)})`}
            </span>
          </span>
        </button>
        <button
          className="rounded-full p-2.5 text-slate-600 active:bg-slate-100"
          onClick={() => alterarPrefs({ ocultarValores: !prefs.ocultarValores })}
          aria-label={prefs.ocultarValores ? 'Mostrar valores' : 'Ocultar valores'}
          aria-pressed={prefs.ocultarValores}
        >
          {prefs.ocultarValores ? <IconeOlhoFechado /> : <IconeOlho />}
        </button>
      </div>

      <BottomSheet
        aberto={aberto}
        titulo="Período"
        aoFechar={() => setAberto(false)}
        rodape={
          <button className="min-h-11 w-full rounded-xl bg-marca font-semibold text-sobre active:bg-teal-800" onClick={() => setAberto(false)}>
            Pronto
          </button>
        }
      >
        <h3 className="mb-2 text-sm font-semibold text-slate-500">Atalhos</h3>
        <div className="flex flex-wrap gap-2">
          {ATALHOS.map((a) => (
            <Chip key={a} ativo={prefs.atalho === a} aoTocar={() => alterarPrefs({ atalho: a })}>
              {NOMES_ATALHOS[a]}
            </Chip>
          ))}
        </div>

        <h3 className="mb-1 mt-6 text-sm font-semibold text-slate-500">Ou marque os meses</h3>
        <Caixa forte estado={estadoDoGrupo(disponiveis, marcados)} aoTocar={() => escolher(alternarGrupo(disponiveis, marcados))}>
          {`Todos (${disponiveis.length} meses)`}
        </Caixa>
        {semNenhum && (
          <p className="mx-2 mb-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Nenhum mês marcado: mostrando os últimos 6 meses.
          </p>
        )}
        {anos.map(({ ano, meses }) => (
          <div key={ano} className="mt-2 rounded-xl border border-slate-200 p-1">
            <Caixa forte estado={estadoDoGrupo(meses, marcados)} aoTocar={() => escolher(alternarGrupo(meses, marcados))}>
              {ano}
            </Caixa>
            <div className="grid grid-cols-4 gap-x-1">
              {meses.map((m) => (
                <Caixa key={m} estado={marcados.includes(m) ? 'todos' : 'nenhum'} aoTocar={() => escolher(alternarMes(m, marcados))}>
                  {MESES_CURTOS[Number(m.slice(5, 7)) - 1]!}
                </Caixa>
              ))}
            </div>
          </div>
        ))}

        <h3 className="mb-2 mt-6 text-sm font-semibold text-slate-500">Comparar com</h3>
        <div className="flex flex-wrap gap-2">
          {COMPARACOES.map((c) => (
            <Chip key={c.modo} ativo={prefs.comparacao === c.modo} aoTocar={() => alterarPrefs({ comparacao: c.modo })}>{c.nome}</Chip>
          ))}
        </div>
        <p className="mt-4 text-xs text-slate-500">
          Mês em andamento é comparado com os mesmos dias do outro período (ex.: 1 a 16 de cada mês).
          {' '}Com meses soltos, cada mês é comparado com o mês correspondente do outro período.
        </p>
      </BottomSheet>
    </header>
  );
}
