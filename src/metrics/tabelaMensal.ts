// =============================================================================
// Tabela da tela "Mensal": a mesma estrutura da aba Mensal da planilha,
// montada a partir da TabDespesas (categorias novas aparecem sozinhas).
//
//   Receitas              → categorias de receita + "Receita Total"
//   Necessidades Básicas  → categorias + total + "Despesas Essenciais/Receita"
//   Lazer                 → categorias + "Despesas Não Essenciais" + "/Receita"
//   Investimentos         → Educação, Longo Prazo e categorias de investimento
//   (outros tipos que você criar ganham uma seção própria)
//   Reservas Mensais      → Total de gastos, Poupança, Reserva (6× gastos)
// =============================================================================

import type { Categoria, Chave } from '../data/tipos';
import { CHAVE_SEM_CATEGORIA, SEM_CATEGORIA } from '../data/normalizar';
import { linhaMensal, totaisPorMes, TIPOS, type Base, type LinhaMensal } from './totais';

export interface LinhaTabela {
  /** Identificador para o clique (abrir os lançamentos). */
  filtro: { tipo: 'categoria' | 'tipo' | 'classificacao' | 'nenhum'; chaves: Chave[] };
  nome: string;
  valores: (number | null)[];
  formato: 'moeda' | 'percentual';
  destaque: 'normal' | 'total' | 'indicador';
}

export interface SecaoTabela {
  titulo: string;
  linhas: LinhaTabela[];
}

export interface TabelaMensal {
  meses: string[];
  secoes: SecaoTabela[];
  linhas: LinhaMensal[];
}

function linhasDeCategorias(cats: Categoria[], porMes: (c: Categoria) => (number | null)[]): LinhaTabela[] {
  return cats.map((c) => ({
    filtro: { tipo: 'categoria', chaves: [c.chave] },
    nome: c.nome,
    valores: porMes(c),
    formato: 'moeda',
    destaque: 'normal',
  }));
}

export function tabelaMensal(base: Base, meses: string[]): TabelaMensal {
  const totais = totaisPorMes(base, meses);
  const linhas = meses.map((m) => linhaMensal(m, totais.get(m)!));
  const valoresDaCategoria = (c: Categoria) => meses.map((m) => totais.get(m)!.porCategoria[c.chave] ?? 0);
  const col = <K extends keyof LinhaMensal>(k: K) => linhas.map((l) => l[k] as number | null);

  const doTipo = (tipo: Chave) => base.categorias.filter((c) => c.tipoChave === tipo);
  const nomeTipo = (tipo: Chave, padrao: string) => doTipo(tipo)[0]?.tipoNome ?? padrao;

  const secoes: SecaoTabela[] = [];

  // Receitas
  const receitas = base.categorias.filter((c) => c.classificacao === 'Receita');
  secoes.push({
    titulo: 'Receitas',
    linhas: [
      ...linhasDeCategorias(receitas, valoresDaCategoria),
      { filtro: { tipo: 'classificacao', chaves: ['Receita'] }, nome: 'Receita Total', valores: col('receitaTotal'), formato: 'moeda', destaque: 'total' },
    ],
  });

  // Necessidades básicas
  secoes.push({
    titulo: nomeTipo(TIPOS.essenciais, 'Necessidades básicas'),
    linhas: [
      ...linhasDeCategorias(doTipo(TIPOS.essenciais), valoresDaCategoria),
      { filtro: { tipo: 'tipo', chaves: [TIPOS.essenciais] }, nome: 'Necessidades Básicas', valores: col('necessidadesBasicas'), formato: 'moeda', destaque: 'total' },
      { filtro: { tipo: 'nenhum', chaves: [] }, nome: 'Despesas Essenciais/Receita', valores: col('essenciaisSobreReceita'), formato: 'percentual', destaque: 'indicador' },
    ],
  });

  // Lazer
  secoes.push({
    titulo: nomeTipo(TIPOS.naoEssenciais, 'Lazer'),
    linhas: [
      ...linhasDeCategorias(doTipo(TIPOS.naoEssenciais), valoresDaCategoria),
      { filtro: { tipo: 'tipo', chaves: [TIPOS.naoEssenciais] }, nome: 'Despesas Não Essenciais', valores: col('naoEssenciais'), formato: 'moeda', destaque: 'total' },
      { filtro: { tipo: 'nenhum', chaves: [] }, nome: 'Despesas Não Essenciais/Receita', valores: col('naoEssenciaisSobreReceita'), formato: 'percentual', destaque: 'indicador' },
    ],
  });

  // Investimentos (como na planilha: Educação, Longo Prazo e aportes)
  const invest = [
    ...doTipo(TIPOS.educacao),
    ...doTipo(TIPOS.longoPrazo),
    ...base.categorias.filter((c) => c.classificacao === 'Investimentos'),
  ];
  secoes.push({ titulo: 'Investimentos', linhas: linhasDeCategorias(invest, valoresDaCategoria) });

  // Tipos novos (que não estão nas regras da planilha) ganham seção própria.
  const conhecidos = new Set<Chave>([...receitas, ...invest].map((c) => c.tipoChave).concat(TIPOS.essenciais, TIPOS.naoEssenciais));
  for (const tipo of new Set(base.categorias.map((c) => c.tipoChave))) {
    if (conhecidos.has(tipo)) continue;
    const cats = doTipo(tipo);
    secoes.push({ titulo: cats[0]!.tipoNome, linhas: linhasDeCategorias(cats, valoresDaCategoria) });
  }

  // Sem categoria (só aparece se houver)
  const semCat = meses.map((m) => totais.get(m)!.semCategoria);
  if (semCat.some((v) => v !== 0)) {
    secoes.push({
      titulo: SEM_CATEGORIA,
      linhas: [{ filtro: { tipo: 'categoria', chaves: [CHAVE_SEM_CATEGORIA] }, nome: 'Fluxo não cadastrado', valores: semCat, formato: 'moeda', destaque: 'normal' }],
    });
  }

  // Reservas mensais
  secoes.push({
    titulo: 'Reservas Mensais',
    linhas: [
      { filtro: { tipo: 'classificacao', chaves: ['Despesa', 'Despesa Futura'] }, nome: 'Total de gastos', valores: col('totalGastos'), formato: 'moeda', destaque: 'total' },
      { filtro: { tipo: 'nenhum', chaves: [] }, nome: 'Poupança mensal', valores: col('poupanca'), formato: 'moeda', destaque: 'total' },
      { filtro: { tipo: 'nenhum', chaves: [] }, nome: 'Estimativa reserva de emergência (6x gastos)', valores: col('reservaEmergenciaEstimada'), formato: 'moeda', destaque: 'normal' },
    ],
  });

  return { meses, secoes, linhas };
}
