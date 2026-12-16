// Auxiliares dos testes de métricas: monta uma Base pequena à mão, ou a
// Base da planilha falsa (lida do .xlsx gerado em memória).
import { readFileSync } from 'node:fs';
import { lerPlanilha } from '../../src/data/lerPlanilha';
import { lerCategorias } from '../../src/data/normalizar';
import { chaveDe } from '../../src/data/texto';
import type { Categoria, Lancamento, Matriz, SnapshotPatrimonio } from '../../src/data/tipos';
import type { Base } from '../../src/metrics/totais';
import { gerarDadosFalsos } from '../../scripts/lib/dados-falsos';
import { preencherModelo } from '../../scripts/lib/preencher-modelo';

const CATEGORIAS_PEQUENAS: Matriz = [
  ['Fluxo', 'Tipo de fluxo', 'Classficação'],
  ['Aluguel', 'Necessidades básicas', 'Despesa'],
  ['Supermercado', 'Necessidades básicas', 'Despesa'],
  ['Assinaturas Mensais', 'Lazer', 'Despesa'],
  ['Entretenimento mensal', 'Lazer', 'Despesa'],
  ['Educação', 'Educação', 'Despesa'],
  ['Longo prazo', 'Longo Prazo', 'Despesa Futura'],
  ['Liberdade Financeira', 'Investimentos', 'Investimentos'],
  ['Salário', 'Receitas', 'Receita'],
  ['Outros (Renda)', 'Receitas', 'Receita'],
];

let linha = 100;
/** Cria um lançamento a partir de data, valor em REAIS e nome do fluxo. */
export function lanc(categorias: Categoria[], data: string, reais: number, fluxo: string, observacao = ''): Lancamento {
  const c = categorias.find((x) => x.chave === chaveDe(fluxo));
  linha++;
  return {
    id: `E-${linha}`,
    linha,
    data,
    mes: data.slice(0, 7),
    valorCentavos: Math.round(reais * 100),
    fluxo,
    categoriaChave: c?.chave ?? null,
    tipoChave: c?.tipoChave ?? 'sem categoria',
    classificacao: c?.classificacao ?? 'Sem categoria',
    observacao,
  };
}

/** Base pequena montada à mão. Lançamentos: [data, reais, fluxo, obs?]. */
export function basePequena(
  itens: [string, number, string, string?][],
  extras: Partial<Base> = {},
): Base {
  const categorias = lerCategorias(CATEGORIAS_PEQUENAS, 'teste', []);
  return {
    categorias,
    lancamentos: itens.map(([d, v, f, o]) => lanc(categorias, d, v, f, o)),
    contas: [],
    patrimonio: [] as SnapshotPatrimonio[],
    orcamento: null,
    ...extras,
  };
}

/**
 * Base da planilha falsa idêntica à que foi aberta no Excel em 16/12/2026
 * (semente 42, fim dez/2026, lançamentos até o dia 16).
 */
export function baseFalsa(): Base {
  const dados = gerarDadosFalsos({ fim: '2026-12', semente: 42, ateDia: 16 });
  const bytes = preencherModelo(readFileSync('dados/ControleFinanceiro_VR.xlsx'), dados, { rendaPrevista: 9000 });
  return lerPlanilha(bytes, 'falsa.xlsx', new Date('2026-12-16T12:00:00Z'));
}

/** Reais → centavos (para escrever os esperados em reais nos testes). */
export const c = (reais: number) => Math.round(reais * 100);
