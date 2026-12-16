// =============================================================================
// Gera a planilha FALSA para desenvolver, testar e demonstrar o app.
//
//   npm run gerar:falsa
//   npm run gerar:falsa -- --fim 2026-12 --semente 7 --saida dados/outra.xlsx
//
// Parte do modelo vazio (dados/ControleFinanceiro_VR.xlsx) e grava
// dados/ControleFinanceiro_FALSO.xlsx (ignorado pelo git).
// Padrão: 24 meses terminando no mês atual, só até o dia de hoje.
// =============================================================================

import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { isoDe } from '../src/data/datas.ts';
import { gerarDadosFalsos } from './lib/dados-falsos.ts';
import { preencherModelo } from './lib/preencher-modelo.ts';

const { values } = parseArgs({
  options: {
    fim: { type: 'string' },
    semente: { type: 'string', default: '42' },
    modelo: { type: 'string', default: 'dados/ControleFinanceiro_VR.xlsx' },
    saida: { type: 'string', default: 'dados/ControleFinanceiro_FALSO.xlsx' },
  },
});

const hoje = new Date();
const mesAtual = isoDe(hoje.getFullYear(), hoje.getMonth() + 1, 1).slice(0, 7);
const fim = values.fim ?? mesAtual;

const dados = gerarDadosFalsos({
  fim,
  semente: Number(values.semente),
  // Se o último mês é o atual, só gera lançamentos até hoje.
  ateDia: fim === mesAtual ? hoje.getDate() : undefined,
});

const bytes = preencherModelo(readFileSync(values.modelo!), dados, { rendaPrevista: 9000 });
writeFileSync(values.saida!, bytes);

console.log(
  `Planilha falsa gravada em ${values.saida}: ${dados.lancamentos.length} lançamentos, ` +
    `${dados.patrimonio.length} meses de patrimônio (${dados.patrimonio[0]!.mes} a ${fim}).`,
);
