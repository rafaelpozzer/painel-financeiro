// =============================================================================
// Estado global do app (React Context):
// - dados do app (carregados do IndexedDB na abertura): vieram da planilha
//   e/ou foram lançados/editados aqui. Toda alteração é gravada na hora;
// - ações de edição (lançamentos, categorias, patrimônio) e de importação
//   (que MESCLA a planilha com o que já está no app — ver src/data/edicao.ts);
// - preferências (período, comparação, olho, metas editadas) — salvas no aparelho;
// - navegação entre telas (sincronizada com o "#" da URL, para o botão
//   Voltar do celular funcionar) e o filtro da tela Entrada (drill-down).
// Nenhuma conta financeira acontece aqui: só chamadas a src/data e src/metrics.
// =============================================================================

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { apagarTudo, carregarDados, gravarValor, lerValor, salvarDados } from '../../data/db';
import * as edicao from '../../data/edicao';
import type { DadosLancamento, ResumoMescla } from '../../data/edicao';
import type { Chave, DadosApp, ResumoImportacao } from '../../data/tipos';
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
  dados: DadosApp | null;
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
  resumoRecente: { resumo: ResumoImportacao; mescla: ResumoMescla } | null;
  fecharResumoRecente: () => void;
  apagarDados: () => Promise<void>;
  // Edição no app (cada uma grava no aparelho; erros de validação viram exceção).
  salvarLancamento: (d: DadosLancamento, id?: string) => Promise<void>;
  apagarLancamento: (id: string) => Promise<void>;
  criarCategoria: (nome: string, tipoChave: Chave) => Promise<void>;
  salvarPatrimonio: (mes: string, saldos: Record<Chave, number | null>, cotacao: number | null) => Promise<void>;
  apagarPatrimonio: (mes: string) => Promise<void>;
  /** Marca que um backup acabou de ser exportado. */
  registrarBackup: () => Promise<void>;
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
  const [hoje, setHoje] = useState(hojeIso);
  const [carregando, setCarregando] = useState(true);
  const [dados, setDadosEstado] = useState<DadosApp | null>(null);
  // Cópia sempre atual, para as ações não usarem uma versão antiga dos dados.
  const dadosRef = useRef<DadosApp | null>(null);
  const setDados = useCallback((d: DadosApp | null) => {
    dadosRef.current = d;
    setDadosEstado(d);
  }, []);
  const [prefs, setPrefs] = useState<Prefs>(PREFS_PADRAO);
  const [tela, setTela] = useState<Tela>(telaDoHash);
  const [filtro, setFiltro] = useState<FiltroLancamentos>({});
  const [importando, setImportando] = useState(false);
  const [erroImportacao, setErroImportacao] = useState<string | null>(null);
  const [resumoRecente, setResumoRecente] = useState<ValorContexto['resumoRecente']>(null);

  // Abertura: carrega dados e preferências do aparelho.
  useEffect(() => {
    Promise.all([carregarDados(), lerValor<Prefs>('prefs')])
      .then(([d, p]) => {
        // Dados de versões antigas do app (só importados) são convertidos.
        setDados(d ? edicao.migrar(d) : null);
        if (p) setPrefs({ ...PREFS_PADRAO, ...p });
      })
      .catch((e) => console.error('Falha ao ler o armazenamento local', e))
      .finally(() => setCarregando(false));
  }, [setDados]);

  // App instalado costuma ficar aberto por dias: ao voltar para ele, atualiza "hoje".
  useEffect(() => {
    const aoVoltar = () => document.visibilityState === 'visible' && setHoje(hojeIso());
    document.addEventListener('visibilitychange', aoVoltar);
    return () => document.removeEventListener('visibilitychange', aoVoltar);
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
      const { dados: mesclados, mescla } = edicao.mesclarImportacao(dadosRef.current, novos, new Date().toISOString());
      await salvarDados(mesclados);
      setDados(mesclados);
      setFiltro({});
      setResumoRecente({ resumo: novos.resumo, mescla });
    } catch (e) {
      console.error(e);
      setErroImportacao(e instanceof Error ? e.message : 'Não consegui ler este arquivo.');
    } finally {
      setImportando(false);
    }
  }, [setDados]);

  /** Aplica uma alteração pura aos dados, grava no aparelho e atualiza a tela. */
  const alterar = useCallback(
    async (fn: (d: DadosApp, agora: string) => DadosApp) => {
      const atual = dadosRef.current;
      if (!atual) throw new Error('Importe a planilha primeiro.');
      const novo = fn(atual, new Date().toISOString());
      if (novo === atual) return;
      await salvarDados(novo);
      setDados(novo);
    },
    [setDados],
  );

  const apagarDados = useCallback(async () => {
    await apagarTudo();
    setDados(null);
    setPrefs(PREFS_PADRAO);
    setFiltro({});
    irPara('resumo');
  }, [irPara, setDados]);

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
    salvarLancamento: (d, id) => alterar((x, agora) => edicao.salvarLancamento(x, d, agora, id)),
    apagarLancamento: (id) => alterar((x, agora) => edicao.apagarLancamento(x, id, agora)),
    criarCategoria: (nome, tipo) => alterar((x, agora) => edicao.criarCategoria(x, nome, tipo, agora)),
    salvarPatrimonio: (mes, saldos, cot) => alterar((x, agora) => edicao.salvarPatrimonio(x, mes, saldos, cot, agora)),
    apagarPatrimonio: (mes) => alterar((x, agora) => edicao.apagarPatrimonio(x, mes, agora)),
    registrarBackup: () => alterar((x, agora) => ({ ...x, ultimoBackup: agora })),
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
