// =============================================================================
// Estado global do app (React Context):
// - dados importados (carregados do IndexedDB na abertura);
// - preferências (período, comparação, olho, metas editadas) — salvas no aparelho;
// - navegação entre telas (sincronizada com o "#" da URL, para o botão
//   Voltar do celular funcionar) e o filtro da tela Entrada (drill-down).
// Nenhuma conta financeira acontece aqui: só chamadas a src/data e src/metrics.
// =============================================================================

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apagarTudo, carregarDados, gravarValor, lerValor, salvarDados } from '../../data/db';
import type { DadosImportados, ResumoImportacao } from '../../data/tipos';
import type { FiltroLancamentos } from '../../metrics/filtros';
import { aplicarEdicao, type EdicaoOrcamento } from '../../metrics/orcamento';
import {
  periodoDeComparacao,
  periodoDoAtalho,
  type AtalhoPeriodo,
  type ModoComparacao,
  type Periodo,
} from '../../metrics/periodo';
import type { Base } from '../../metrics/totais';
import { hojeIso } from '../formato';

export type Tela =
  | 'resumo' | 'entrada' | 'mensal' | 'patrimonio' | 'analise' | 'mais'
  | 'gastos' | 'receitas' | 'orcamento';

const TELAS: Tela[] = ['resumo', 'entrada', 'mensal', 'patrimonio', 'analise', 'mais', 'gastos', 'receitas', 'orcamento'];

export interface Prefs {
  ocultarValores: boolean;
  atalho: AtalhoPeriodo;
  personalizado?: { mesInicio: string; mesFim: string };
  comparacao: ModoComparacao;
  edicaoOrcamento?: EdicaoOrcamento;
}

const PREFS_PADRAO: Prefs = { ocultarValores: false, atalho: 'ultimos-6', comparacao: 'anterior' };

interface ValorContexto {
  carregando: boolean;
  dados: DadosImportados | null;
  /** Dados prontos para as métricas (orçamento já com as edições do app). */
  base: Base | null;
  hoje: string;
  prefs: Prefs;
  alterarPrefs: (p: Partial<Prefs>) => void;
  periodo: Periodo;
  periodoComparacao: Periodo | null;
  tela: Tela;
  irPara: (t: Tela) => void;
  filtro: FiltroLancamentos;
  definirFiltro: (f: FiltroLancamentos) => void;
  /** Drill-down: abre a tela Entrada já filtrada. */
  abrirLancamentos: (f: FiltroLancamentos) => void;
  importando: boolean;
  erroImportacao: string | null;
  importarArquivo: (arquivo: File) => Promise<void>;
  /** Resumo da importação que acabou de acontecer (mostra a folha de resumo). */
  resumoRecente: ResumoImportacao | null;
  fecharResumoRecente: () => void;
  apagarDados: () => Promise<void>;
}

const Contexto = createContext<ValorContexto | null>(null);

export function useApp(): ValorContexto {
  const v = useContext(Contexto);
  if (!v) throw new Error('useApp fora do ProvedorApp');
  return v;
}

function telaDoHash(): Tela {
  const t = window.location.hash.replace(/^#\/?/, '') as Tela;
  return TELAS.includes(t) ? t : 'resumo';
}

export function ProvedorApp({ children }: { children: ReactNode }) {
  const [hoje] = useState(hojeIso);
  const [carregando, setCarregando] = useState(true);
  const [dados, setDados] = useState<DadosImportados | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(PREFS_PADRAO);
  const [tela, setTela] = useState<Tela>(telaDoHash);
  const [filtro, setFiltro] = useState<FiltroLancamentos>({});
  const [importando, setImportando] = useState(false);
  const [erroImportacao, setErroImportacao] = useState<string | null>(null);
  const [resumoRecente, setResumoRecente] = useState<ResumoImportacao | null>(null);

  // Abertura: carrega dados e preferências do aparelho.
  useEffect(() => {
    Promise.all([carregarDados(), lerValor<Prefs>('prefs')])
      .then(([d, p]) => {
        setDados(d ?? null);
        if (p) setPrefs({ ...PREFS_PADRAO, ...p });
      })
      .catch((e) => console.error('Falha ao ler o armazenamento local', e))
      .finally(() => setCarregando(false));
  }, []);

  // Botão Voltar do celular / navegador.
  useEffect(() => {
    const aoMudar = () => setTela(telaDoHash());
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, []);

  const irPara = useCallback((t: Tela) => {
    if (telaDoHash() !== t) window.location.hash = `/${t}`;
    setTela(t);
    window.scrollTo(0, 0);
  }, []);

  const alterarPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefs((atual) => {
      const novo = { ...atual, ...p };
      gravarValor('prefs', novo).catch((e) => console.error(e));
      return novo;
    });
  }, []);

  const abrirLancamentos = useCallback(
    (f: FiltroLancamentos) => {
      setFiltro(f);
      irPara('entrada');
    },
    [irPara],
  );

  const importarArquivo = useCallback(async (arquivo: File) => {
    setImportando(true);
    setErroImportacao(null);
    try {
      // O leitor de planilhas (SheetJS) é grande: só é carregado na hora de importar.
      const { lerPlanilha } = await import('../../data/lerPlanilha');
      const novos = lerPlanilha(await arquivo.arrayBuffer(), arquivo.name);
      if (novos.categorias.length === 0 && novos.lancamentos.length === 0) {
        throw new Error('Não encontrei as abas "Entrada" e "Descrição das despesas". Este é o arquivo certo?');
      }
      await salvarDados(novos);
      setDados(novos);
      setFiltro({});
      setResumoRecente(novos.resumo);
    } catch (e) {
      console.error(e);
      setErroImportacao(e instanceof Error ? e.message : 'Não consegui ler este arquivo.');
    } finally {
      setImportando(false);
    }
  }, []);

  const apagarDados = useCallback(async () => {
    await apagarTudo();
    setDados(null);
    setPrefs(PREFS_PADRAO);
    setFiltro({});
    irPara('resumo');
  }, [irPara]);

  const base = useMemo<Base | null>(
    () =>
      dados && {
        lancamentos: dados.lancamentos,
        categorias: dados.categorias,
        contas: dados.contas,
        patrimonio: dados.patrimonio,
        orcamento: aplicarEdicao(dados.orcamento, prefs.edicaoOrcamento ?? null),
      },
    [dados, prefs.edicaoOrcamento],
  );

  const periodo = useMemo(() => {
    try {
      return periodoDoAtalho(prefs.atalho, hoje, prefs.personalizado);
    } catch {
      return periodoDoAtalho('ultimos-6', hoje);
    }
  }, [prefs.atalho, prefs.personalizado, hoje]);
  const periodoComparacao = useMemo(() => periodoDeComparacao(periodo, prefs.comparacao), [periodo, prefs.comparacao]);

  const valor: ValorContexto = {
    carregando, dados, base, hoje, prefs, alterarPrefs, periodo, periodoComparacao,
    tela, irPara, filtro, definirFiltro: setFiltro, abrirLancamentos,
    importando, erroImportacao, importarArquivo,
    resumoRecente, fecharResumoRecente: () => setResumoRecente(null),
    apagarDados,
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
