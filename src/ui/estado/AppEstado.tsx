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
import {
  apagarCopiaAnterior,
  apagarTudo,
  carregarDados,
  enfileirar,
  gravarValor,
  lerCopiaAnterior,
  lerValor,
  salvarCopiaAnterior,
  salvarDados,
} from '../../data/db';
import * as edicao from '../../data/edicao';
import { dadosIniciais } from '../../data/modeloInicial';
import { pendentes as calcularPendentes, type Pendente } from '../../data/recorrentes';
import type { DadosLancamento, ResumoMescla } from '../../data/edicao';
import type { Chave, DadosApp, DadosImportados, Lancamento, ResumoImportacao } from '../../data/tipos';
import type { FiltroLancamentos } from '../../metrics/filtros';
import { aplicarEdicao, type EdicaoOrcamento } from '../../metrics/orcamento';
import {
  periodoDeComparacao,
  periodoDoAtalho,
  type AtalhoPeriodo,
  type ModoComparacao,
  type Periodo,
} from '../../metrics/periodo';
import { mesesDisponiveis } from '../../metrics/selecao';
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
  /** Meses marcados um a um no seletor (atalho = "selecao"). */
  mesesEscolhidos?: string[];
  /** Período da tela Patrimônio: 'tudo' (padrão), 'topo', 'ultimos-12' ou um ano. */
  periodoPatrimonio?: string;
  comparacao: ModoComparacao;
  edicaoOrcamento?: EdicaoOrcamento;
}

const PREFS_PADRAO: Prefs = { ocultarValores: false, atalho: 'ultimos-6', comparacao: 'anterior' };

interface ValorContexto {
  carregando: boolean;
  /** Erro ao LER os dados do aparelho: o app bloqueia importação e gravação. */
  erroCarregar: string | null;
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
  /** Arquivo lido é um backup do app e já há dados aqui: falta escolher restaurar ou mesclar. */
  backupAguardando: { exportadoEm: string; lancamentos: number } | null;
  decidirBackup: (modo: 'restaurar' | 'mesclar' | 'cancelar') => Promise<void>;
  /** Há uma cópia de antes da última importação (para desfazer). */
  podeDesfazerImportacao: boolean;
  desfazerImportacao: () => Promise<void>;
  /** Remove de uma vez vários lançamentos (ex.: os que sumiram do arquivo). */
  removerLancamentos: (ids: string[]) => Promise<void>;
  /** true/false = o navegador garantiu (ou não) que não apaga os dados sozinho; null = não sabe. */
  armazenamentoProtegido: boolean | null;
  /** Resumo da importação que acabou de acontecer (mostra a folha de resumo). */
  resumoRecente: { resumo: ResumoImportacao; mescla: ResumoMescla; backupDesatualizado?: boolean } | null;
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
  /** Primeiro acesso sem planilha: cria categorias e metas do modelo, sem lançamentos. */
  comecarDoZero: () => Promise<void>;
  /** Adiciona vários lançamentos de uma vez (extrato). Devolve os ids (para desfazer). */
  adicionarLancamentos: (lista: DadosLancamento[]) => Promise<string[]>;
  /** Cria uma conta no patrimônio. */
  criarConta: (nome: string, moeda: 'BRL' | 'USD') => Promise<void>;
  /**
   * Aplica uma alteração pura aos dados (funções de src/data/organizar.ts,
   * recorrentes.ts, edicao.ts), grava no aparelho e atualiza a tela.
   */
  alterar: (fn: (d: DadosApp, agora: string) => DadosApp) => Promise<void>;
  /** Recorrentes com aviso em aberto (do mais antigo ao mais novo). */
  pendentesRecorrentes: Pendente[];
  /** Lançamentos com data depois de hoje (parcelas futuras): fora dos painéis até o dia chegar. */
  futuros: Lancamento[];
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
  const [erroCarregar, setErroCarregar] = useState<string | null>(null);
  const erroCarregarRef = useRef<string | null>(null);
  erroCarregarRef.current = erroCarregar;
  const [podeDesfazerImportacao, setPodeDesfazerImportacao] = useState(false);
  const [armazenamentoProtegido, setArmazenamentoProtegido] = useState<boolean | null>(null);
  // Backup lido esperando a escolha restaurar/mesclar.
  const pendente = useRef<DadosImportados | null>(null);
  const [backupAguardando, setBackupAguardando] = useState<ValorContexto['backupAguardando']>(null);
  // Canal para avisar outras abas/janelas do app abertas no mesmo aparelho.
  const canal = useRef<BroadcastChannel | null>(null);

  // Abertura: carrega dados e preferências do aparelho.
  useEffect(() => {
    Promise.all([carregarDados(), lerValor<Prefs>('prefs'), lerCopiaAnterior()])
      .then(([d, p, anterior]) => {
        // Dados de versões antigas do app (só importados) são convertidos.
        setDados(d ? edicao.migrar(d) : null);
        if (p) setPrefs({ ...PREFS_PADRAO, ...p });
        setPodeDesfazerImportacao(!!anterior);
      })
      .catch((e) => {
        // NÃO segue como se estivesse vazio: uma importação agora apagaria
        // por cima o que está guardado. A tela mostra o erro e "Tentar de novo".
        console.error('Falha ao ler o armazenamento local', e);
        setErroCarregar(e instanceof Error ? e.message : String(e));
      })
      .finally(() => setCarregando(false));
    navigator.storage?.persisted?.().then(setArmazenamentoProtegido, () => undefined);
  }, [setDados]);

  /** Pede ao navegador para não apagar os dados quando o aparelho ficar sem espaço. */
  const protegerArmazenamento = useCallback(() => {
    if (armazenamentoProtegido || !navigator.storage?.persist) return;
    navigator.storage.persist().then(setArmazenamentoProtegido, () => undefined);
  }, [armazenamentoProtegido]);

  /** Relê os dados do aparelho (outra aba/janela do app pode ter gravado). */
  const recarregarDoAparelho = useCallback(async () => {
    const d = await enfileirar(() => carregarDados());
    const atual = dadosRef.current;
    if (!d) {
      if (atual) setDados(null);
      return;
    }
    const migrado = edicao.migrar(d);
    if (!atual || migrado.alteradoEm !== atual.alteradoEm) setDados(migrado);
  }, [setDados]);

  // Duas janelas abertas (app instalado + aba do Chrome): quando uma grava,
  // a outra relê, para nunca gravar por cima com uma cópia velha.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const c = new BroadcastChannel('painel-financeiro-dados');
    c.onmessage = () => void recarregarDoAparelho().catch(console.error);
    canal.current = c;
    return () => c.close();
  }, [recarregarDoAparelho]);
  const avisarOutrasJanelas = () => canal.current?.postMessage('alterado');

  // App instalado costuma ficar aberto por dias: ao voltar para ele, atualiza "hoje".
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return;
      setHoje(hojeIso());
      // Ao voltar para o app, confere se outra janela mudou os dados.
      if (!erroCarregarRef.current) recarregarDoAparelho().catch(console.error);
    };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => document.removeEventListener('visibilitychange', aoVoltar);
  }, [recarregarDoAparelho]);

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
      if (erroCarregarRef.current) throw new Error('Os dados guardados não puderam ser lidos. Toque em "Tentar de novo" antes de importar.');
      // Backup do app com dados já aqui: pergunta antes (restaurar substitui tudo).
      if (novos.backup && dadosRef.current) {
        pendente.current = novos;
        setBackupAguardando({ exportadoEm: novos.backup.exportadoEm, lancamentos: novos.backup.app.lancamentos.length });
        return;
      }
      await aplicarImportacao(novos, novos.backup ? 'restaurar' : 'mesclar');
    } catch (e) {
      console.error(e);
      setErroImportacao(e instanceof Error ? e.message : 'Não consegui ler este arquivo.');
    } finally {
      setImportando(false);
    }
  }, [setDados]);

  /**
   * Grava o resultado de uma importação. Antes, guarda uma cópia do que havia
   * (para "Desfazer importação"). Tudo passa pela fila de gravação.
   */
  const aplicarImportacao = useCallback(
    async (novos: DadosImportados, modo: 'restaurar' | 'mesclar') => {
      await enfileirar(async () => {
        const atual = dadosRef.current;
        const agora = new Date().toISOString();
        let resultado: DadosApp;
        let mescla: ResumoMescla;
        if (modo === 'restaurar' && novos.backup) {
          resultado = edicao.restaurarBackup(novos.backup.app, agora);
          const r = edicao.mesclarImportacao(null, novos, agora).mescla; // só para o resumo
          mescla = { ...r, primeiraImportacao: !atual, mescladoPorId: false, lancamentosNovos: resultado.lancamentos.length };
        } else {
          ({ dados: resultado, mescla } = edicao.mesclarImportacao(atual, novos, agora));
        }
        if (atual) await salvarCopiaAnterior(atual);
        else await apagarCopiaAnterior();
        await salvarDados(resultado);
        setDados(resultado);
        setPodeDesfazerImportacao(!!atual);
        if (modo === 'restaurar' && novos.backup?.edicaoOrcamento !== undefined) {
          alterarPrefs({ edicaoOrcamento: novos.backup.edicaoOrcamento as EdicaoOrcamento | undefined });
        }
        setFiltro({});
        setResumoRecente({ resumo: novos.resumo, mescla, backupDesatualizado: novos.backupDesatualizado });
      });
      avisarOutrasJanelas();
      protegerArmazenamento();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setDados, protegerArmazenamento],
  );

  const decidirBackup = useCallback(
    async (modo: 'restaurar' | 'mesclar' | 'cancelar') => {
      const novos = pendente.current;
      pendente.current = null;
      setBackupAguardando(null);
      if (!novos || modo === 'cancelar') return;
      setImportando(true);
      try {
        await aplicarImportacao(novos, modo);
      } catch (e) {
        console.error(e);
        setErroImportacao(e instanceof Error ? e.message : 'Não consegui importar.');
      } finally {
        setImportando(false);
      }
    },
    [aplicarImportacao],
  );

  /** Volta os dados para como estavam antes da última importação. */
  const desfazerImportacao = useCallback(async () => {
    await enfileirar(async () => {
      const anterior = await lerCopiaAnterior();
      if (!anterior) throw new Error('Não há importação para desfazer.');
      const restaurado = { ...anterior, alteradoEm: new Date().toISOString() };
      await salvarDados(restaurado);
      await apagarCopiaAnterior();
      setDados(restaurado);
      setPodeDesfazerImportacao(false);
      setResumoRecente(null);
    });
    avisarOutrasJanelas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setDados]);

  /** Aplica uma alteração pura aos dados, grava no aparelho e atualiza a tela. */
  // Fila: cada alteração parte do resultado da anterior (duas ações rápidas
  // seguidas nunca se atropelam, e uma não desfaz a outra).
  const alterar = useCallback(
    async (fn: (d: DadosApp, agora: string) => DadosApp) => {
      if (erroCarregarRef.current) throw new Error('Os dados guardados não puderam ser lidos. Recarregue o app.');
      const mudou = await enfileirar(async () => {
        const atual = dadosRef.current;
        if (!atual) throw new Error('Importe a planilha primeiro.');
        const novo = fn(atual, new Date().toISOString());
        if (novo === atual) return false;
        await salvarDados(novo);
        setDados(novo);
        return true;
      });
      if (mudou) {
        avisarOutrasJanelas();
        protegerArmazenamento();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setDados, protegerArmazenamento],
  );

  const comecarDoZero = useCallback(async () => {
    if (erroCarregarRef.current) throw new Error('Os dados guardados não puderam ser lidos. Recarregue o app.');
    await enfileirar(async () => {
      if (dadosRef.current) return; // já tem dados (ex.: outra janela): não apaga nada
      const novos = dadosIniciais(new Date().toISOString());
      await salvarDados(novos);
      setDados(novos);
    });
    avisarOutrasJanelas();
    protegerArmazenamento();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setDados, protegerArmazenamento]);

  const apagarDados = useCallback(async () => {
    await enfileirar(() => apagarTudo());
    avisarOutrasJanelas(); // as outras janelas releem e ficam vazias também
    setPodeDesfazerImportacao(false);
    setDados(null);
    setPrefs(PREFS_PADRAO);
    setFiltro({});
    irPara('resumo');
  }, [irPara, setDados]);

  // Parcelas futuras ficam FORA dos painéis até a data chegar (senão meses
  // futuros apareceriam nas médias, no orçamento e nos insights).
  const futuros = useMemo(() => (dados ? dados.lancamentos.filter((l) => l.data > hoje) : []), [dados, hoje]);
  const pendentesRecorrentes = useMemo(() => calcularPendentes(dados?.recorrentes, hoje), [dados, hoje]);

  const base = useMemo<Base | null>(
    () =>
      dados && {
        lancamentos: futuros.length ? dados.lancamentos.filter((l) => l.data <= hoje) : dados.lancamentos,
        categorias: dados.categorias,
        contas: dados.contas,
        patrimonio: dados.patrimonio,
        orcamento: aplicarEdicao(dados.orcamento, prefs.edicaoOrcamento ?? null),
      },
    [dados, prefs.edicaoOrcamento, futuros, hoje],
  );

  const periodo = useMemo(() => {
    try {
      return periodoDoAtalho(prefs.atalho, hoje, prefs.personalizado, {
        primeiroMes: base ? mesesDisponiveis(base, hoje)[0] : undefined,
        mesesEscolhidos: prefs.mesesEscolhidos,
      });
    } catch {
      return periodoDoAtalho('ultimos-6', hoje);
    }
  }, [prefs.atalho, prefs.personalizado, prefs.mesesEscolhidos, base, hoje]);
  const periodoComparacao = useMemo(() => periodoDeComparacao(periodo, prefs.comparacao), [periodo, prefs.comparacao]);

  const valor: ValorContexto = {
    carregando, erroCarregar, dados, base, hoje, prefs, alterarPrefs, periodo, periodoComparacao,
    tela, irPara, filtro, definirFiltro: setFiltro, abrirLancamentos,
    importando, erroImportacao, importarArquivo,
    backupAguardando, decidirBackup, podeDesfazerImportacao, desfazerImportacao, armazenamentoProtegido,
    removerLancamentos: (ids) => alterar((x, agora) => edicao.removerLancamentos(x, ids, agora)),
    resumoRecente, fecharResumoRecente: () => setResumoRecente(null),
    apagarDados,
    salvarLancamento: (d, id) => alterar((x, agora) => edicao.salvarLancamento(x, d, agora, id)),
    apagarLancamento: (id) => alterar((x, agora) => edicao.apagarLancamento(x, id, agora)),
    criarCategoria: (nome, tipo) => alterar((x, agora) => edicao.criarCategoria(x, nome, tipo, agora)),
    salvarPatrimonio: (mes, saldos, cot) => alterar((x, agora) => edicao.salvarPatrimonio(x, mes, saldos, cot, agora)),
    apagarPatrimonio: (mes) => alterar((x, agora) => edicao.apagarPatrimonio(x, mes, agora)),
    registrarBackup: () => alterar((x, agora) => ({ ...x, ultimoBackup: agora })),
    comecarDoZero,
    adicionarLancamentos: async (lista) => {
      let ids: string[] = [];
      await alterar((x, agora) => {
        const r = edicao.adicionarLancamentos(x, lista, agora);
        ids = r.ids;
        return r.dados;
      });
      return ids;
    },
    criarConta: (nome, moeda) => alterar((x, agora) => edicao.criarConta(x, nome, moeda, agora)),
    alterar,
    pendentesRecorrentes,
    futuros,
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
