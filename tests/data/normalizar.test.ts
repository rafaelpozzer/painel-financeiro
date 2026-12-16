// Testes da normalização com matrizes pequenas montadas à mão.
// Lembrete: matriz[0] = linha 1 da planilha; coluna 0 = A.
import { describe, expect, it } from 'vitest';
import {
  CHAVE_SEM_CATEGORIA,
  lerCategorias,
  lerLancamentos,
  lerOrcamento,
  lerPatrimonio,
} from '../../src/data/normalizar';
import type { Aviso, Matriz } from '../../src/data/tipos';

const AVISO_FORMULA = 'Cuidado! Campo automático, não preencher';

/** TabDespesas mínima, no mesmo layout da planilha (cabeçalho na linha 2). */
const matrizCategorias: Matriz = [
  [],
  ['nº', 'Fluxo', 'Descrição', 'Tipo de fluxo', 'Classficação'],
  [1, 'Aluguel', null, 'Necessidades básicas', 'Despesa'],
  [2, 'Supermercado', null, 'Necessidades Básicas', 'Despesa'], // maiúscula diferente
  [3, 'Assinaturas Mensais', 'Netflix etc.', 'Lazer', 'Despesa'],
  [4, 'Longo prazo', null, 'Longo Prazo', 'Despesa Futura'],
  [5, 'Liberdade Financeira', null, 'Investimentos', 'Investimentos'],
  [6, 'Salário', null, 'Receitas', 'Receita'],
  [7, '  aluguel ', null, 'Lazer', 'Despesa'], // duplicada (espaços/minúscula)
  [8, null, null, null, null],                // linha vazia
  [9, 'Esquisita', null, 'Lazer', 'Gasto'],   // classificação desconhecida
];

function categorias(avisos: Aviso[] = []) {
  return lerCategorias(matrizCategorias, 'Descrição das despesas', avisos);
}

describe('lerCategorias', () => {
  it('lê categorias e unifica grafias do tipo', () => {
    const cats = categorias();
    expect(cats.map((c) => c.nome)).toEqual([
      'Aluguel', 'Supermercado', 'Assinaturas Mensais', 'Longo prazo', 'Liberdade Financeira', 'Salário', 'Esquisita',
    ]);
    const [aluguel, mercado] = cats;
    expect(aluguel!.tipoChave).toBe(mercado!.tipoChave);
    expect(mercado!.tipoNome).toBe('Necessidades básicas'); // primeira grafia
    expect(cats.find((c) => c.nome === 'Longo prazo')!.classificacao).toBe('Despesa Futura');
  });

  it('avisa duplicada e classificação desconhecida', () => {
    const avisos: Aviso[] = [];
    const cats = categorias(avisos);
    expect(avisos.map((a) => [a.tipo, a.linha])).toEqual([
      ['categoria_duplicada', 9],
      ['classificacao_desconhecida', 11],
    ]);
    expect(cats.find((c) => c.nome === 'Esquisita')!.classificacao).toBe('Despesa');
  });

  it('aceita "Classificação" escrito certo e cabeçalho em outra linha', () => {
    const m: Matriz = [['Fluxo', 'Tipo de fluxo', 'Classificação'], ['X', 'Lazer', 'Despesa']];
    expect(lerCategorias(m, 'aba', [])).toHaveLength(1);
  });

  it('avisa quando não acha o cabeçalho', () => {
    const avisos: Aviso[] = [];
    expect(lerCategorias([['a', 'b']], 'aba', avisos)).toEqual([]);
    expect(avisos[0]!.tipo).toBe('cabecalho_ausente');
  });
});

describe('lerLancamentos', () => {
  // Layout da TabEntradas: A Data | B Valor | C Fluxo | D Tipo | E Classif. | F Obs | G Mês/Ano
  const cab = ['Data', 'Valor (R$)', 'Fluxo', 'Tipo de Fluxo', 'Classificação', 'Observação', 'Mês/Ano'];
  const vazia = [null, null, null, AVISO_FORMULA, AVISO_FORMULA, null, 1];

  const matriz: Matriz = [
    [],
    cab,
    // Linha 3: serial + categoria com espaço/minúscula. Colunas de fórmula
    // trazem lixo de propósito: devem ser ignoradas.
    [46100, 1800, ' aluguel ', 'LIXO', 'LIXO', 'Aluguel de março', 1],
    [46101, 250.5, 'Supermercado', null, null, null, null],          // 4: sem cache
    ['15/03/2026', '-85,40', 'Supermercado', null, null, 'Estorno', null], // 5: texto + negativo
    vazia,                                                            // 6: vazia
    [46102, 189.9, 'Pet shop', '', '', 'Ração', null],                // 7: desconhecida
    [46103, 50, null, AVISO_FORMULA, AVISO_FORMULA, null, null],      // 8: sem fluxo
    ['31/02/2026', 10, 'Aluguel', null, null, null, null],            // 9: data inválida
    [46104, null, 'Aluguel', null, null, null, null],                 // 10: sem valor
    [null, 99, 'Aluguel', null, null, null, null],                    // 11: sem data
    [null, null, 'Aluguel', AVISO_FORMULA, AVISO_FORMULA, 'esqueci', 1], // 12: só fluxo
    [46105, 'abc', 'Aluguel', null, null, null, null],                // 13: valor inválido
    vazia,                                                            // 14: vazia
  ];

  it('normaliza, recalcula e avisa', () => {
    const avisos: Aviso[] = [];
    const { lancamentos, nLinhasVazias } = lerLancamentos(matriz, categorias(), 'Entrada', avisos);

    expect(nLinhasVazias).toBe(2);
    expect(lancamentos.map((l) => l.linha)).toEqual([3, 4, 5, 7, 8]);

    const [aluguel, mercado, estorno, pet, semFluxo] = lancamentos;
    expect(aluguel).toMatchObject({
      id: 'E-3',
      data: '2026-03-19',
      mes: '2026-03',
      valorCentavos: 180000,
      fluxo: 'aluguel',
      categoriaChave: 'aluguel',
      tipoChave: 'necessidades básicas',
      classificacao: 'Despesa',
      observacao: 'Aluguel de março',
    });
    expect(mercado!.valorCentavos).toBe(25050);
    expect(estorno).toMatchObject({ data: '2026-03-15', valorCentavos: -8540, classificacao: 'Despesa' });
    expect(pet).toMatchObject({ categoriaChave: null, tipoChave: CHAVE_SEM_CATEGORIA, classificacao: 'Sem categoria' });
    expect(semFluxo!.classificacao).toBe('Sem categoria');

    expect(avisos.map((a) => [a.tipo, a.linha])).toEqual([
      ['categoria_desconhecida', 7],
      ['fluxo_vazio', 8],
      ['data_invalida', 9],
      ['valor_vazio', 10],
      ['data_invalida', 11],
      ['linha_ignorada', 12],
      ['valor_invalido', 13],
    ]);
  });

  it('acha as colunas pelo nome, mesmo fora de ordem', () => {
    const m: Matriz = [['Observação', 'Fluxo', 'Valor (R$)', 'Data'], ['obs', 'Salário', 7200, 46100]];
    const { lancamentos } = lerLancamentos(m, categorias(), 'Entrada', []);
    expect(lancamentos[0]).toMatchObject({ valorCentavos: 720000, classificacao: 'Receita', observacao: 'obs' });
  });
});

describe('lerOrcamento', () => {
  // Mesmo layout da aba Orçamento (D/E com os %, E13/E14 com renda/dívidas).
  const linha = (d: unknown, e: unknown): unknown[] => [null, null, null, d, e];
  const matriz: Matriz = [
    [], [], [], [],
    linha('Tipo de fluxo', '%'),
    linha('Necessidades Básicas', 0.55),
    linha('Investimentos', 0.15),
    linha('Longo Prazo', 10), // escrito como 10 → 0,10
    linha('Educação', 0.1),
    linha('Lazer', 0.1),
    linha(null, 1),
    [],
    linha('Renda Prevista (Mensal)', 10000),
    linha('Dívidas', 1500),
  ];

  it('lê percentuais e renda pelos rótulos', () => {
    const orc = lerOrcamento(matriz, 'Orçamento', [])!;
    expect(orc.percentuais).toEqual({
      'necessidades básicas': 0.55,
      investimentos: 0.15,
      'longo prazo': 0.1,
      educação: 0.1,
      lazer: 0.1,
    });
    expect(orc.nomesTipos['necessidades básicas']).toBe('Necessidades Básicas');
    expect(orc.rendaPrevistaCentavos).toBe(1_000_000);
    expect(orc.dividasCentavos).toBe(150_000);
  });

  it('devolve null e avisa sem a tabela', () => {
    const avisos: Aviso[] = [];
    expect(lerOrcamento([['nada']], 'Orçamento', avisos)).toBeNull();
    expect(avisos).toHaveLength(1);
  });
});

describe('lerPatrimonio', () => {
  const cab = [null, 'Banco 1', 'Banco 2', 'Papel moeda', 'Corretora X', 'Inter', 'Exterior', 'Cotação US$', 'Riqueza'];
  const matriz: Matriz = [
    [], [], [],
    cab,
    [45658, 1000, 2000, 0, 0, 0, 100, 5, '#N/A'],  // jan/25: 3000 + 100 US$ × 5
    [45689, 1000, 0, 0, 0, 0, 100, null, null],     // fev/25: cotação vazia → US$ vale 0
    [45717, 0, 0, 0, 0, 0, 500, 5.5, null],         // mar/25: contas R$ zeradas → sem dado
    [45748, 0, 0, 0, 0, 0, 0, null, null],          // abr/25: tudo zero → sem dado
    [null, null, null, null, null, null, null, null, null],
  ];

  it('calcula a Riqueza com a cotação da própria linha', () => {
    const { contas, snapshots } = lerPatrimonio(matriz, 'Patrimônio', []);
    expect(contas.map((c) => `${c.nome}:${c.moeda}`)).toEqual([
      'Banco 1:BRL', 'Banco 2:BRL', 'Papel moeda:BRL', 'Corretora X:BRL', 'Inter:BRL', 'Exterior:USD',
    ]);
    expect(snapshots.map((s) => [s.mes, s.riquezaCentavos])).toEqual([
      ['2025-01', 350_000],
      ['2025-02', 100_000],
      ['2025-03', null],
      ['2025-04', null],
    ]);
    expect(snapshots[0]!.cotacaoUsd).toBe(5);
    expect(snapshots[0]!.saldosCentavos.exterior).toBe(10_000);
  });

  it('a conta em dólar é a da esquerda da Cotação, mesmo renomeada', () => {
    const m: Matriz = [
      ['Mês', 'Nubank', 'Wise (US$)', 'Cotação US$', 'Riqueza'],
      ['01/01/2026', 1000, 10, 5.25, null],
    ];
    const { contas, snapshots } = lerPatrimonio(m, 'Patrimônio', []);
    expect(contas.map((c) => c.moeda)).toEqual(['BRL', 'USD']);
    expect(snapshots[0]!.riquezaCentavos).toBe(100_000 + 5_250);
  });

  it('avisa mês repetido e saldo sem mês', () => {
    const avisos: Aviso[] = [];
    const m: Matriz = [cab, [45658, 1, 0, 0, 0, 0, 0, null], [45660, 2, 0, 0, 0, 0, 0, null], [null, 5, 0, 0, 0, 0, 0, null]];
    const { snapshots } = lerPatrimonio(m, 'Patrimônio', avisos);
    expect(snapshots).toHaveLength(1);
    expect(avisos).toHaveLength(2);
  });
});
