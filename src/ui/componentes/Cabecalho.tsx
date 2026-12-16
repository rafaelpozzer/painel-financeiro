// Barra superior fixa: seletor GLOBAL de período, modo de comparação e o
// botão de "olho" (ocultar valores em público).
import { useState } from 'react';
import { mesesComDados } from '../../metrics/totais';
import {
  descreverPeriodo,
  NOMES_ATALHOS,
  rotuloMesCurto,
  type AtalhoPeriodo,
  type ModoComparacao,
} from '../../metrics/periodo';
import { useApp } from '../estado/AppEstado';
import { BottomSheet } from './BottomSheet';
import { Chip } from './base';
import { IconeOlho, IconeOlhoFechado, IconeSeta } from './Icones';

const ATALHOS: AtalhoPeriodo[] = ['este-mes', 'mes-passado', 'ultimos-3', 'ultimos-6', 'ultimos-12', 'este-ano', 'ano-passado', 'personalizado'];
const COMPARACOES: { modo: ModoComparacao; nome: string }[] = [
  { modo: 'anterior', nome: 'Período anterior' },
  { modo: 'ano-passado', nome: 'Mesmo período do ano passado' },
  { modo: 'nenhuma', nome: 'Sem comparação' },
];
const NOME_CURTO_COMPARACAO: Record<ModoComparacao, string> = { anterior: 'vs. anterior', 'ano-passado': 'vs. ano passado', nenhuma: 'sem comparação' };

export function Cabecalho() {
  const { prefs, alterarPrefs, periodo, periodoComparacao, base, hoje } = useApp();
  const [aberto, setAberto] = useState(false);
  const meses = base ? mesesComDados(base) : [];
  if (meses.length && !meses.includes(hoje.slice(0, 7))) meses.push(hoje.slice(0, 7));
  const personalizado = prefs.personalizado ?? { mesInicio: meses[0] ?? hoje.slice(0, 7), mesFim: hoje.slice(0, 7) };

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

      <BottomSheet aberto={aberto} titulo="Período" aoFechar={() => setAberto(false)}>
        <div className="flex flex-wrap gap-2">
          {ATALHOS.map((a) => (
            <Chip key={a} ativo={prefs.atalho === a} aoTocar={() => {
              alterarPrefs(a === 'personalizado' ? { atalho: a, personalizado } : { atalho: a });
              if (a !== 'personalizado') setAberto(false);
            }}>
              {NOMES_ATALHOS[a]}
            </Chip>
          ))}
        </div>

        {prefs.atalho === 'personalizado' && (
          <div className="mt-4 grid grid-cols-2 gap-3">
            {(['mesInicio', 'mesFim'] as const).map((campo) => (
              <label key={campo} className="text-sm text-slate-600">
                {campo === 'mesInicio' ? 'De' : 'Até'}
                <select
                  className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3"
                  value={personalizado[campo]}
                  onChange={(e) => alterarPrefs({ personalizado: { ...personalizado, [campo]: e.target.value } })}
                >
                  {meses.map((m) => <option key={m} value={m}>{rotuloMesCurto(m)}</option>)}
                </select>
              </label>
            ))}
          </div>
        )}

        <h3 className="mb-2 mt-6 text-sm font-semibold text-slate-500">Comparar com</h3>
        <div className="flex flex-wrap gap-2">
          {COMPARACOES.map((c) => (
            <Chip key={c.modo} ativo={prefs.comparacao === c.modo} aoTocar={() => alterarPrefs({ comparacao: c.modo })}>{c.nome}</Chip>
          ))}
        </div>
        <p className="mt-4 text-xs text-slate-500">
          Mês em andamento é comparado com os mesmos dias do outro período (ex.: 1 a 16 de cada mês).
        </p>
      </BottomSheet>
    </header>
  );
}
