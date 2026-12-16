// Parcelas, forma de pagamento, recorrentes, organizar (categorias, contas,
// regras, metas, lote), busca por valor e regras no extrato.
import { describe, expect, it } from 'vitest';
import { criarConta, dividirEmParcelas, lancarParcelado, mesmoDiaDepois, parcelasDaquiPraFrente, salvarLancamento, salvarPatrimonio } from '../../src/data/edicao';
import { prepararConferencia, regraQueVale, itensParaLancamentos } from '../../src/data/extrato/conciliar';
import { dadosIniciais } from '../../src/data/modeloInicial';
import {
  apagarCategoria, apagarConta, arquivarCategoria, arquivarConta, mudarTipoCategoria, renomearCategoria,
  renomearConta, salvarMeta, salvarRegra, trocarCategoriaEmLote, apagarEmLote,
} from '../../src/data/organizar';
import { lancarRecorrente, pendentes, pularRecorrente, salvarRecorrente } from '../../src/data/recorrentes';
import type { DadosApp } from '../../src/data/tipos';
import { filtrarLancamentos } from '../../src/metrics/filtros';
import { progressoMeta } from '../../src/metrics/metas';

const AGORA = '2026-12-16T12:00:00.000Z';
const novo = () => dadosIniciais(AGORA);
const lancar = (d: DadosApp, data: string, valor: number, fluxo: string, obs = '') =>
  salvarLancamento(d, { data, valorCentavos: valor, fluxo, observacao: obs }, AGORA);

describe('parcelas e forma de pagamento', () => {
  it('divide o total com a sobra na 1ª parcela', () => {
    expect(dividirEmParcelas(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(dividirEmParcelas(60000, 1)).toEqual([60000]);
  });

  it('mesmo dia nos meses seguintes (31 vira o último dia)', () => {
    expect(mesmoDiaDepois('2026-01-31', 1)).toBe('2026-02-28');
    expect(mesmoDiaDepois('2026-11-15', 2)).toBe('2027-01-15');
  });

  it('cria as parcelas futuras no crédito, com (1/3) na observação', () => {
    const { dados, ids } = lancarParcelado(novo(), { data: '2026-12-10', valorCentavos: 90000, fluxo: 'Extras (Casa)', observacao: 'Geladeira' }, 3, AGORA, 'G1');
    const ls = dados.lancamentos.filter((l) => ids.includes(l.id));
    expect(ls.map((l) => [l.data, l.valorCentavos, l.observacao, l.formaPagamento, l.parcela?.numero])).toEqual([
      ['2026-12-10', 30000, 'Geladeira (1/3)', 'Crédito', 1],
      ['2027-01-10', 30000, 'Geladeira (2/3)', 'Crédito', 2],
      ['2027-02-10', 30000, 'Geladeira (3/3)', 'Crédito', 3],
    ]);
    expect(parcelasDaquiPraFrente(dados, ls[1]!.id)).toEqual([ls[1]!.id, ls[2]!.id]);
  });

  it('recusa parcelas inválidas', () => {
    const d = { data: '2026-12-10', valorCentavos: 100, fluxo: 'Extras (Casa)', observacao: '' };
    expect(() => lancarParcelado(novo(), d, 0, AGORA)).toThrow(/Parcelas/);
    expect(() => lancarParcelado(novo(), d, 49, AGORA)).toThrow(/Parcelas/);
    expect(() => lancarParcelado(novo(), { ...d, valorCentavos: 2 }, 3, AGORA)).toThrow(/pequeno/);
  });

  it('forma de pagamento: grava, troca e apaga ao corrigir', () => {
    let d = salvarLancamento(novo(), { data: '2026-12-01', valorCentavos: 100, fluxo: 'Supermercado', observacao: '', formaPagamento: 'Pix' }, AGORA);
    const id = d.lancamentos[0]!.id;
    expect(d.lancamentos[0]!.formaPagamento).toBe('Pix');
    d = salvarLancamento(d, { data: '2026-12-01', valorCentavos: 100, fluxo: 'Supermercado', observacao: '' }, AGORA, id);
    expect(d.lancamentos[0]!.formaPagamento).toBe('Pix'); // undefined = mantém
    d = salvarLancamento(d, { data: '2026-12-01', valorCentavos: 100, fluxo: 'Supermercado', observacao: '', formaPagamento: null }, AGORA, id);
    expect('formaPagamento' in d.lancamentos[0]!).toBe(false);
  });
});

describe('recorrentes', () => {
  const comAluguel = () =>
    salvarRecorrente(novo(), { descricao: 'Aluguel', valorCentavos: 150000, categoriaChave: 'aluguel', dia: 5 }, AGORA, undefined, '2026-10');

  it('aviso a partir do dia; meses não resolvidos continuam pendentes', () => {
    const d = comAluguel();
    expect(pendentes(d.recorrentes, '2026-10-04')).toEqual([]);
    expect(pendentes(d.recorrentes, '2026-10-05').map((p) => p.mes)).toEqual(['2026-10']);
    expect(pendentes(d.recorrentes, '2026-12-16').map((p) => p.data)).toEqual(['2026-10-05', '2026-11-05', '2026-12-05']);
  });

  it('dia 31 em mês curto vence no último dia', () => {
    const d = salvarRecorrente(novo(), { descricao: 'X', valorCentavos: 1, categoriaChave: 'água', dia: 31 }, AGORA, undefined, '2027-02');
    expect(pendentes(d.recorrentes, '2027-02-28').map((p) => p.data)).toEqual(['2027-02-28']);
  });

  it('lançar e pular resolvem só aquele mês', () => {
    let d = comAluguel();
    const id = d.recorrentes![0]!.id;
    d = lancarRecorrente(d, id, '2026-10', { valorCentavos: 155000, data: '2026-10-06' }, AGORA);
    d = pularRecorrente(d, id, '2026-11', AGORA);
    expect(pendentes(d.recorrentes, '2026-12-16').map((p) => p.mes)).toEqual(['2026-12']);
    expect(d.lancamentos).toHaveLength(1);
    expect(d.lancamentos[0]).toMatchObject({ data: '2026-10-06', valorCentavos: 155000, fluxo: 'Aluguel', observacao: 'Aluguel' });
  });

  it('inativo não gera aviso; validação', () => {
    let d = comAluguel();
    const r = d.recorrentes![0]!;
    d = salvarRecorrente(d, { ...r, ativo: false }, AGORA, r.id);
    expect(pendentes(d.recorrentes, '2026-12-16')).toEqual([]);
    expect(() => salvarRecorrente(novo(), { descricao: 'x', valorCentavos: 0, categoriaChave: 'aluguel', dia: 5 }, AGORA)).toThrow(/valor/);
    expect(() => salvarRecorrente(novo(), { descricao: 'x', valorCentavos: 1, categoriaChave: 'aluguel', dia: 32 }, AGORA)).toThrow(/dia/);
  });
});

describe('organizar', () => {
  it('troca a categoria de vários lançamentos (receita/gasto reclassificados)', () => {
    let d = lancar(novo(), '2026-12-01', 100, 'Outros (Necessidades básicas)', 'a');
    d = lancar(d, '2026-12-02', 200, 'Outros (Necessidades básicas)', 'b');
    const ids = d.lancamentos.map((l) => l.id);
    d = trocarCategoriaEmLote(d, ids, 'transporte', AGORA);
    expect(d.lancamentos.map((l) => [l.fluxo, l.tipoChave])).toEqual([['Transporte', 'necessidades básicas'], ['Transporte', 'necessidades básicas']]);
    d = apagarEmLote(d, [ids[0]!], AGORA);
    expect(d.lancamentos).toHaveLength(1);
  });

  it('renomeia categoria levando lançamentos, regras e recorrentes', () => {
    let d = lancar(novo(), '2026-12-01', 100, 'Saúde');
    d = salvarRegra(d, 'farmacia', 'saúde', AGORA);
    d = salvarRecorrente(d, { descricao: 'Academia', valorCentavos: 9000, categoriaChave: 'saúde', dia: 10 }, AGORA);
    d = renomearCategoria(d, 'saúde', 'Saúde e academia', AGORA);
    expect(d.lancamentos[0]).toMatchObject({ fluxo: 'Saúde e academia', categoriaChave: 'saúde e academia' });
    expect(d.regrasExtrato![0]!.categoriaChave).toBe('saúde e academia');
    expect(d.recorrentes![0]!.categoriaChave).toBe('saúde e academia');
    expect(() => renomearCategoria(d, 'saúde e academia', 'Transporte', AGORA)).toThrow(/Já existe/);
  });

  it('muda tipo, arquiva e apaga (movendo os lançamentos)', () => {
    let d = lancar(novo(), '2026-12-01', 100, 'Saúde');
    d = mudarTipoCategoria(d, 'saúde', 'lazer', AGORA);
    expect(d.lancamentos[0]!.tipoChave).toBe('lazer');
    d = arquivarCategoria(d, 'saúde', true, AGORA);
    expect(d.categorias.find((c) => c.chave === 'saúde')!.arquivada).toBe(true);
    expect(() => apagarCategoria(d, 'saúde', AGORA)).toThrow(/1 lançamento/);
    d = apagarCategoria(d, 'saúde', AGORA, 'plano de saúde');
    expect(d.categorias.some((c) => c.chave === 'saúde')).toBe(false);
    expect(d.lancamentos[0]!.fluxo).toBe('Plano de saúde');
    d = apagarCategoria(d, 'água', AGORA); // sem lançamentos
    expect(d.categorias.some((c) => c.chave === 'água')).toBe(false);
  });

  it('contas: renomear leva os saldos; arquivar; apagar só sem saldo', () => {
    let d = criarConta(novo(), 'Banco X', 'BRL', AGORA);
    d = criarConta(d, 'Vazia', 'BRL', AGORA);
    d = salvarPatrimonio(d, '2026-11', { 'banco x': 100000 }, null, AGORA);
    d = salvarMeta(d, { nome: 'Reserva', contas: ['banco x'], alvo: { tipo: 'valor', centavos: 500000 } }, AGORA);
    d = renomearConta(d, 'banco x', 'Nubank', AGORA);
    expect(d.patrimonio[0]!.saldosCentavos).toEqual({ nubank: 100000, vazia: null });
    expect(d.metas![0]!.contas).toEqual(['nubank']);
    expect(() => apagarConta(d, 'nubank', AGORA)).toThrow(/Arquive/);
    d = arquivarConta(d, 'nubank', true, AGORA);
    expect(d.contas[0]!.arquivada).toBe(true);
    d = apagarConta(d, 'vazia', AGORA);
    expect(d.contas.map((c) => c.chave)).toEqual(['nubank']);
  });
});

describe('regras do extrato', () => {
  it('a regra mais específica ganha e vem antes do histórico', () => {
    let d = lancar(novo(), '2026-11-01', 2000, 'Transporte', 'UBER EATS PEDIDO');
    d = salvarRegra(d, 'uber', 'transporte', AGORA);
    d = salvarRegra(d, 'Uber Eats', 'alimentação (gastos extras)', AGORA);
    expect(regraQueVale('UBER EATS *123', d.regrasExtrato!)!.categoriaChave).toBe('alimentação (gastos extras)');
    const itens = prepararConferencia(
      [{ data: '2026-12-01', descricao: 'Uber Eats Pedido', valorCentavos: -3000 }, { data: '2026-12-02', descricao: 'UBER TRIP', valorCentavos: -1500 }],
      d.categorias, d.lancamentos, d.regrasExtrato,
    );
    expect(itens.map((i) => [i.categoriaChave, i.sugestao])).toEqual([['alimentação (gastos extras)', 'regra'], ['transporte', 'regra']]);
    expect(() => salvarRegra(d, 'x', 'transporte', AGORA)).toThrow(/2 letras/);
    expect(salvarRegra(d, 'UBER', 'saúde', AGORA).regrasExtrato).toHaveLength(2); // mesmo texto: troca
  });

  it('arquivada não é sugerida; fatura marca Crédito', () => {
    let d = lancar(novo(), '2026-11-01', 2000, 'Celular', 'TIM');
    d = arquivarCategoria(d, 'celular', true, AGORA);
    const [item] = prepararConferencia([{ data: '2026-12-01', descricao: 'TIM', valorCentavos: -2000 }], d.categorias, d.lancamentos);
    expect(item!.sugestao).toBe('padrao');
    const lista = itensParaLancamentos([{ ...item!, marcada: true }], d.categorias, 'Crédito');
    expect(lista[0]!.formaPagamento).toBe('Crédito');
  });
});

describe('busca e metas', () => {
  it('busca por valor, forma de pagamento e texto', () => {
    let d = salvarLancamento(novo(), { data: '2026-12-01', valorCentavos: 4590, fluxo: 'Supermercado', observacao: 'feira', formaPagamento: 'Pix' }, AGORA);
    d = lancar(d, '2026-12-02', 150000, 'Aluguel', 'dez');
    const buscar = (b: string) => filtrarLancamentos(d.lancamentos, { busca: b }).map((l) => l.fluxo);
    expect(buscar('45,90')).toEqual(['Supermercado']);
    expect(buscar('R$ 1.500')).toEqual(['Aluguel']);
    expect(buscar('pix')).toEqual(['Supermercado']);
    expect(buscar('alug')).toEqual(['Aluguel']);
    expect(buscar('99,99')).toEqual([]);
  });

  it('progresso da meta: valor fixo e meses de gasto', () => {
    let d = criarConta(novo(), 'Reserva', 'BRL', AGORA);
    d = criarConta(d, 'Corrente', 'BRL', AGORA);
    d = salvarPatrimonio(d, '2026-11', { reserva: 300000, corrente: 50000 }, null, AGORA);
    d = lancar(d, '2026-10-05', 100000, 'Aluguel');
    d = lancar(d, '2026-11-05', 100000, 'Aluguel');
    const base = { lancamentos: d.lancamentos, categorias: d.categorias, contas: d.contas, patrimonio: d.patrimonio, orcamento: d.orcamento };
    const valor = progressoMeta(base, { id: 'a', nome: 'R', contas: ['reserva'], alvo: { tipo: 'valor', centavos: 600000 } }, '2026-12-16');
    expect(valor).toMatchObject({ mes: '2026-11', saldo: 300000, alvo: 600000, fracao: 0.5, falta: 300000 });
    const meses = progressoMeta(base, { id: 'b', nome: 'R', contas: ['reserva', 'corrente'], alvo: { tipo: 'meses', meses: 6 } }, '2026-12-16');
    expect(meses).toMatchObject({ saldo: 350000, gastoMedio: 100000, alvo: 600000 });
    expect(() => salvarMeta(d, { nome: 'X', contas: [], alvo: { tipo: 'valor', centavos: 1 } }, AGORA)).toThrow(/conta/);
  });
});
