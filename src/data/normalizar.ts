// =============================================================================
// Normalização: transforma a matriz de células de cada aba em dados limpos.
//
// Todas as funções aqui são PURAS: recebem uma matriz (linhas × colunas, com
// índice 0 = linha 1 / coluna A da planilha) e devolvem dados + avisos.
// Nada aqui conhece o SheetJS; isso fica em lerPlanilha.ts.
//
// Princípios:
// - Colunas são achadas pelo NOME do cabeçalho, nunca pela posição.
// - Colunas de fórmula (Tipo de Fluxo, Classificação, Mês/Ano) são
//   IGNORADAS: recalculamos tudo a partir do Fluxo, da TabDespesas e da Data.
// =============================================================================

import { lerData, mesDe } from './datas';
import { celulaVazia, chaveDe, textoLimpo } from './texto';
import type {
  Aviso,
  Categoria,
  Chave,
  Classificacao,
  ContaPatrimonio,
  Lancamento,
  Matriz,
  Orcamento,
  SnapshotPatrimonio,
} from './tipos';
import { lerCentavos, lerNumeroTexto, paraCentavos } from './valores';

/** Nome do grupo usado para lançamentos sem categoria cadastrada. */
export const SEM_CATEGORIA = 'Sem categoria';
export const CHAVE_SEM_CATEGORIA = chaveDe(SEM_CATEGORIA);

/** Opções da leitura que dependem do arquivo inteiro. */
export interface OpcoesLeitura {
  /**
   * O arquivo usa o "sistema de datas 1904" (comum em planilhas antigas do
   * Mac): o número serial conta os dias a partir de 01/01/1904, e não de
   * 1900. Para converter, somamos 1462 dias (a diferença entre os dois).
   */
  data1904?: boolean;
}

/** Diferença, em dias, entre o sistema de datas 1904 e o 1900 do Excel. */
export const DIAS_1904 = 1462;

/** Lê a data de uma célula, corrigindo o número serial do sistema 1904. */
function lerDataCelula(valor: unknown, opcoes: OpcoesLeitura): string | null {
  if (opcoes.data1904) {
    if (typeof valor === 'number' && Number.isFinite(valor)) return lerData(valor + DIAS_1904);
    if (typeof valor === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(valor)) return lerData(Number(valor) + DIAS_1904);
  }
  return lerData(valor);
}

// -----------------------------------------------------------------------------
// Cabeçalhos
// -----------------------------------------------------------------------------

/** Posição de um cabeçalho encontrado: linha e índice de cada coluna. */
export interface Cabecalho {
  linha: number;                 // índice 0-based na matriz
  colunas: Record<string, number>; // nome lógico → índice da coluna
}

/**
 * Procura, nas primeiras `maxLinhas` linhas, uma linha que contenha TODAS as
 * colunas obrigatórias. Cada coluna lógica aceita nomes alternativos
 * (ex.: "Classficação" com o erro de digitação da planilha, ou "Classificação").
 *
 * @param obrigatorias nome lógico → nomes aceitos na planilha
 * @param opcionais    idem, mas não impedem achar o cabeçalho
 */
export function acharCabecalho(
  matriz: Matriz,
  obrigatorias: Record<string, string[]>,
  opcionais: Record<string, string[]> = {},
  maxLinhas = 15,
): Cabecalho | null {
  const limite = Math.min(matriz.length, maxLinhas);
  for (let l = 0; l < limite; l++) {
    const linha = matriz[l] ?? [];
    const chaves = linha.map(chaveDe);
    const colunas: Record<string, number> = {};
    let achouTodas = true;
    for (const [nome, aceitos] of Object.entries(obrigatorias)) {
      const idx = chaves.findIndex((c) => aceitos.map(chaveDe).includes(c));
      if (idx < 0) { achouTodas = false; break; }
      colunas[nome] = idx;
    }
    if (!achouTodas) continue;
    for (const [nome, aceitos] of Object.entries(opcionais)) {
      const idx = chaves.findIndex((c) => aceitos.map(chaveDe).includes(c));
      if (idx >= 0) colunas[nome] = idx;
    }
    return { linha: l, colunas };
  }
  return null;
}

/** Lê a célula [linha][coluna] com segurança (undefined vira null). */
function celula(matriz: Matriz, linha: number, coluna: number | undefined): unknown {
  if (coluna === undefined || coluna < 0) return null;
  return matriz[linha]?.[coluna] ?? null;
}

// -----------------------------------------------------------------------------
// TabDespesas (aba "Descrição das despesas")
// -----------------------------------------------------------------------------

const CLASSIFICACOES: Record<string, Classificacao> = {
  receita: 'Receita',
  receitas: 'Receita',
  despesa: 'Despesa',
  despesas: 'Despesa',
  'despesa futura': 'Despesa Futura',
  'despesas futuras': 'Despesa Futura',
  investimento: 'Investimentos',
  investimentos: 'Investimentos',
};

/** Converte o texto da coluna Classificação para o tipo fechado. */
export function lerClassificacao(texto: unknown): Classificacao | null {
  return CLASSIFICACOES[chaveDe(texto)] ?? null;
}

/**
 * Lê o cadastro de categorias. Cada linha com Fluxo preenchido vira uma
 * Categoria. Duplicadas (mesma chave) geram aviso e a primeira vale.
 */
export function lerCategorias(matriz: Matriz, aba: string, avisos: Aviso[]): Categoria[] {
  const cab = acharCabecalho(
    matriz,
    {
      fluxo: ['Fluxo'],
      tipo: ['Tipo de fluxo'],
      classificacao: ['Classficação', 'Classificação', 'Classificacao'],
    },
    { numero: ['nº', 'n°', 'no', 'número'], descricao: ['Descrição', 'Descricao'] },
  );
  if (!cab) {
    avisos.push({
      tipo: 'cabecalho_ausente',
      aba,
      mensagem: 'Não achei o cabeçalho da TabDespesas (Fluxo / Tipo de fluxo / Classificação).',
    });
    return [];
  }

  const categorias: Categoria[] = [];
  const vistas = new Set<Chave>();
  // Primeira grafia de cada tipo, para exibir ("Necessidades básicas").
  const nomeDoTipo = new Map<Chave, string>();

  for (let l = cab.linha + 1; l < matriz.length; l++) {
    const fluxo = celula(matriz, l, cab.colunas.fluxo);
    if (celulaVazia(fluxo)) continue;

    const chave = chaveDe(fluxo);
    const linhaPlanilha = l + 1;
    if (vistas.has(chave)) {
      avisos.push({
        tipo: 'categoria_duplicada',
        aba,
        linha: linhaPlanilha,
        mensagem: `A categoria "${textoLimpo(fluxo)}" aparece mais de uma vez. Usei a primeira.`,
      });
      continue;
    }

    const tipoTexto = textoLimpo(celula(matriz, l, cab.colunas.tipo));
    const tipoChave = chaveDe(tipoTexto) || CHAVE_SEM_CATEGORIA;
    if (!nomeDoTipo.has(tipoChave)) nomeDoTipo.set(tipoChave, tipoTexto || SEM_CATEGORIA);

    let classificacao = lerClassificacao(celula(matriz, l, cab.colunas.classificacao));
    if (!classificacao) {
      avisos.push({
        tipo: 'classificacao_desconhecida',
        aba,
        linha: linhaPlanilha,
        mensagem: `Classificação desconhecida para "${textoLimpo(fluxo)}". Considerei como Despesa.`,
      });
      classificacao = 'Despesa';
    }

    const numero = Number(celula(matriz, l, cab.colunas.numero));
    categorias.push({
      chave,
      nome: textoLimpo(fluxo),
      descricao: textoLimpo(celula(matriz, l, cab.colunas.descricao)),
      tipoChave,
      tipoNome: nomeDoTipo.get(tipoChave)!,
      classificacao,
      ordem: Number.isFinite(numero) && numero > 0 ? numero : categorias.length + 1,
    });
    vistas.add(chave);
  }
  return categorias;
}

// -----------------------------------------------------------------------------
// TabEntradas (aba "Entrada")
// -----------------------------------------------------------------------------

export interface ResultadoLancamentos {
  lancamentos: Lancamento[];
  nLinhasVazias: number;
}

/**
 * Lê os lançamentos. Regras:
 * - Sem Data E sem Valor → linha vazia (as ~1500 pré-formatadas). Se tiver
 *   Fluxo/Observação preenchidos mesmo assim, gera aviso "linha_ignorada".
 * - Data inválida ou ausente (com Valor) → aviso e linha ignorada.
 * - Valor vazio ou inválido (com Data) → aviso e linha ignorada.
 * - Fluxo vazio ou que não existe na TabDespesas → vai para "Sem categoria"
 *   e gera aviso.
 * - Tipo, Classificação e Mês são RECALCULADOS (as fórmulas são ignoradas).
 */
export function lerLancamentos(
  matriz: Matriz,
  categorias: Categoria[],
  aba: string,
  avisos: Aviso[],
  opcoes: OpcoesLeitura = {},
): ResultadoLancamentos {
  const cab = acharCabecalho(
    matriz,
    { data: ['Data'], valor: ['Valor (R$)', 'Valor'], fluxo: ['Fluxo'] },
    { observacao: ['Observação', 'Observacao', 'Obs'] },
  );
  if (!cab) {
    avisos.push({
      tipo: 'cabecalho_ausente',
      aba,
      mensagem: 'Não achei o cabeçalho da TabEntradas (Data / Valor (R$) / Fluxo).',
    });
    return { lancamentos: [], nLinhasVazias: 0 };
  }

  const porChave = new Map(categorias.map((c) => [c.chave, c]));
  const lancamentos: Lancamento[] = [];
  let nLinhasVazias = 0;

  for (let l = cab.linha + 1; l < matriz.length; l++) {
    const linhaPlanilha = l + 1;
    const dataBruta = celula(matriz, l, cab.colunas.data);
    const valorBruto = celula(matriz, l, cab.colunas.valor);
    const fluxoBruto = celula(matriz, l, cab.colunas.fluxo);
    const obsBruta = celula(matriz, l, cab.colunas.observacao);

    // 1) Linha vazia (sem Data e sem Valor).
    if (celulaVazia(dataBruta) && celulaVazia(valorBruto)) {
      if (!celulaVazia(fluxoBruto) || !celulaVazia(obsBruta)) {
        avisos.push({
          tipo: 'linha_ignorada',
          aba,
          linha: linhaPlanilha,
          mensagem: 'Linha com Fluxo/Observação, mas sem Data e sem Valor. Ignorada.',
        });
      } else {
        nLinhasVazias++;
      }
      continue;
    }

    // 2) Data.
    const data = lerDataCelula(dataBruta, opcoes);
    if (!data) {
      avisos.push({
        tipo: 'data_invalida',
        aba,
        linha: linhaPlanilha,
        mensagem: celulaVazia(dataBruta)
          ? 'Lançamento sem Data. Ignorado.'
          : `Data inválida ("${textoLimpo(dataBruta)}"). Lançamento ignorado.`,
      });
      continue;
    }

    // 3) Valor.
    const valorCentavos = lerCentavos(valorBruto);
    if (valorCentavos === null) {
      avisos.push({ tipo: 'valor_vazio', aba, linha: linhaPlanilha, mensagem: 'Lançamento sem Valor. Ignorado.' });
      continue;
    }
    if (Number.isNaN(valorCentavos)) {
      avisos.push({
        tipo: 'valor_invalido',
        aba,
        linha: linhaPlanilha,
        mensagem: `Valor inválido ("${textoLimpo(valorBruto)}"). Lançamento ignorado.`,
      });
      continue;
    }

    // 4) Categoria (recalcula Tipo e Classificação a partir da TabDespesas).
    const fluxo = textoLimpo(fluxoBruto);
    const categoria = porChave.get(chaveDe(fluxo));
    if (!categoria) {
      avisos.push(
        fluxo === ''
          ? { tipo: 'fluxo_vazio', aba, linha: linhaPlanilha, mensagem: 'Lançamento sem Fluxo. Foi para "Sem categoria".' }
          : {
              tipo: 'categoria_desconhecida',
              aba,
              linha: linhaPlanilha,
              mensagem: `Fluxo "${fluxo}" não está em "Descrição das despesas". Foi para "Sem categoria".`,
            },
      );
    }

    lancamentos.push({
      id: `E-${linhaPlanilha}`,
      linha: linhaPlanilha,
      data,
      mes: mesDe(data),
      valorCentavos,
      fluxo,
      categoriaChave: categoria?.chave ?? null,
      tipoChave: categoria?.tipoChave ?? CHAVE_SEM_CATEGORIA,
      classificacao: categoria?.classificacao ?? 'Sem categoria',
      observacao: textoLimpo(obsBruta),
    });
  }

  return { lancamentos, nLinhasVazias };
}

// -----------------------------------------------------------------------------
// Orçamento
// -----------------------------------------------------------------------------

/** Procura uma célula cujo texto satisfaça `teste`. Devolve [linha, coluna]. */
function acharCelula(matriz: Matriz, teste: (chave: string, l: number, c: number) => boolean): [number, number] | null {
  for (let l = 0; l < matriz.length; l++) {
    const linha = matriz[l] ?? [];
    for (let c = 0; c < linha.length; c++) {
      if (teste(chaveDe(linha[c]), l, c)) return [l, c];
    }
  }
  return null;
}

/** Primeiro número nas até 3 células à direita de [l, c]. */
function numeroADireita(matriz: Matriz, l: number, c: number): number | null {
  for (let k = 1; k <= 3; k++) {
    const v = celula(matriz, l, c + k);
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    const centavos = lerCentavos(v);
    if (centavos !== null && !Number.isNaN(centavos)) return centavos / 100;
  }
  return null;
}

/**
 * Lê as metas da aba Orçamento, procurando pelos rótulos:
 * - bloco "Tipo de fluxo" | "%" (a % fica à direita do tipo);
 * - "Renda Prevista (Mensal)" e "Dívidas" (valor à direita).
 * Percentuais escritos como 55 (em vez de 0,55) são convertidos.
 */
export function lerOrcamento(matriz: Matriz, aba: string, avisos: Aviso[]): Orcamento | null {
  const inicio = acharCelula(
    matriz,
    (ch, l, c) => ch === 'tipo de fluxo' && chaveDe(celula(matriz, l, c + 1)) === '%',
  );
  if (!inicio) {
    avisos.push({ tipo: 'orcamento', aba, mensagem: 'Não achei a tabela "Tipo de fluxo | %" do Orçamento.' });
    return null;
  }

  const [l0, c0] = inicio;
  const percentuais: Record<Chave, number> = {};
  const nomesTipos: Record<Chave, string> = {};
  for (let l = l0 + 1; l < matriz.length; l++) {
    const rotulo = celula(matriz, l, c0);
    if (celulaVazia(rotulo)) break;
    const bruto = celula(matriz, l, c0 + 1);
    let pct = typeof bruto === 'number' ? bruto : Number(String(bruto ?? '').replace('%', '').replace(',', '.'));
    if (!Number.isFinite(pct)) {
      avisos.push({ tipo: 'orcamento', aba, linha: l + 1, mensagem: `Percentual inválido para "${textoLimpo(rotulo)}".` });
      continue;
    }
    if (pct > 1) pct = pct / 100; // "55" → 0,55
    percentuais[chaveDe(rotulo)] = pct;
    nomesTipos[chaveDe(rotulo)] = textoLimpo(rotulo);
  }

  const posRenda = acharCelula(matriz, (ch) => ch.startsWith('renda prevista'));
  const posDividas = acharCelula(matriz, (ch) => ch === 'dívidas' || ch === 'dividas');
  const renda = posRenda ? numeroADireita(matriz, posRenda[0], posRenda[1]) : null;
  const dividas = posDividas ? numeroADireita(matriz, posDividas[0], posDividas[1]) : null;
  if (renda === null) {
    avisos.push({ tipo: 'orcamento', aba, mensagem: 'Não achei a "Renda Prevista (Mensal)". Considerei R$ 0,00.' });
  }

  return {
    percentuais,
    nomesTipos,
    rendaPrevistaCentavos: paraCentavos(renda ?? 0),
    dividasCentavos: paraCentavos(dividas ?? 0),
  };
}

// -----------------------------------------------------------------------------
// Patrimônio
// -----------------------------------------------------------------------------

export interface ResultadoPatrimonio {
  contas: ContaPatrimonio[];
  snapshots: SnapshotPatrimonio[];
}

const ROTULOS_MES = ['mês', 'mes', 'data', 'mês/ano', 'mes/ano'];

/**
 * Lê a evolução patrimonial. O cabeçalho é a linha que tem "Cotação US$" e
 * "Riqueza". Regras:
 * - Contas = colunas entre o mês e "Riqueza", exceto "Cotação US$".
 * - A conta em DÓLAR é a coluna imediatamente à esquerda de "Cotação US$"
 *   (hoje "Exterior"); assim você pode renomeá-la à vontade.
 * - Riqueza = Σ contas em R$ + dólares × cotação DA MESMA LINHA.
 *   Cotação vazia → a parte em dólar conta como zero (igual à planilha).
 * - Se as contas em R$ somam zero, o mês é "sem dado" (riqueza = null).
 * - A coluna "Riqueza" da planilha é ignorada (é fórmula); recalculamos.
 */
/**
 * Riqueza de um mês, com a regra da planilha:
 * contas em R$ somadas + dólares × cotação; se as contas em R$ somam zero,
 * o mês é "sem dado" (null), e não zero. Cotação vazia → exterior vale zero.
 */
export function calcularRiqueza(
  contas: readonly ContaPatrimonio[],
  saldosCentavos: Record<Chave, number | null>,
  cotacaoUsd: number | null,
): number | null {
  let somaBrl = 0;
  let usdCentavos = 0;
  for (const conta of contas) {
    const v = saldosCentavos[conta.chave] ?? 0;
    if (conta.moeda === 'BRL') somaBrl += v;
    else usdCentavos += v;
  }
  return somaBrl === 0 ? null : somaBrl + Math.round(usdCentavos * (cotacaoUsd ?? 0));
}

export function lerPatrimonio(matriz: Matriz, aba: string, avisos: Aviso[], opcoes: OpcoesLeitura = {}): ResultadoPatrimonio {
  const cab = acharCabecalho(matriz, { cotacao: ['Cotação US$', 'Cotação', 'Cotacao US$'], riqueza: ['Riqueza'] });
  if (!cab) {
    avisos.push({ tipo: 'patrimonio', aba, mensagem: 'Não achei o cabeçalho do Patrimônio ("Cotação US$" / "Riqueza").' });
    return { contas: [], snapshots: [] };
  }

  const cabecalho = matriz[cab.linha] ?? [];
  const colCotacao = cab.colunas.cotacao!;
  const colRiqueza = cab.colunas.riqueza!;

  // Coluna do mês: rotulada ("Mês"/"Data") ou a coluna antes da primeira conta.
  let colMes = cabecalho.findIndex((v) => ROTULOS_MES.includes(chaveDe(v)));
  let primeiraConta: number;
  if (colMes >= 0) {
    primeiraConta = colMes + 1;
  } else {
    primeiraConta = cabecalho.findIndex((v) => !celulaVazia(v));
    colMes = Math.max(0, primeiraConta - 1);
  }

  const colUsd = colCotacao - 1;
  const contas: ContaPatrimonio[] = [];
  for (let c = primeiraConta; c < colRiqueza; c++) {
    if (c === colCotacao || celulaVazia(cabecalho[c])) continue;
    contas.push({
      chave: chaveDe(cabecalho[c]),
      nome: textoLimpo(cabecalho[c]),
      moeda: c === colUsd ? 'USD' : 'BRL',
      ordem: contas.length,
    });
  }
  const colunaDaConta = new Map(
    contas.map((conta) => [conta.chave, cabecalho.findIndex((v) => chaveDe(v) === conta.chave)]),
  );

  const snapshots: SnapshotPatrimonio[] = [];
  const mesesVistos = new Set<string>();
  for (let l = cab.linha + 1; l < matriz.length; l++) {
    const linhaPlanilha = l + 1;
    const mesBruto = celula(matriz, l, colMes);
    const valoresLinha = contas.map((conta) => celula(matriz, l, colunaDaConta.get(conta.chave)));
    if (celulaVazia(mesBruto)) {
      if (valoresLinha.every(celulaVazia)) continue; // linha em branco
      avisos.push({ tipo: 'patrimonio', aba, linha: linhaPlanilha, mensagem: 'Linha com saldos, mas sem mês. Ignorada.' });
      continue;
    }
    const data = lerDataCelula(mesBruto, opcoes);
    if (!data) {
      avisos.push({ tipo: 'patrimonio', aba, linha: linhaPlanilha, mensagem: `Mês inválido ("${textoLimpo(mesBruto)}"). Ignorado.` });
      continue;
    }
    const mes = mesDe(data);
    if (mesesVistos.has(mes)) {
      avisos.push({ tipo: 'patrimonio', aba, linha: linhaPlanilha, mensagem: `O mês ${mes} aparece mais de uma vez. Usei o primeiro.` });
      continue;
    }
    mesesVistos.add(mes);

    const saldosCentavos: Record<Chave, number | null> = {};
    contas.forEach((conta, i) => {
      const v = lerCentavos(valoresLinha[i]);
      const saldo = v === null || Number.isNaN(v) ? null : v;
      if (v !== null && Number.isNaN(v)) {
        avisos.push({ tipo: 'patrimonio', aba, linha: linhaPlanilha, mensagem: `Valor inválido em "${conta.nome}". Considerei vazio.` });
      }
      saldosCentavos[conta.chave] = saldo;
    });

    const cotBruta = celula(matriz, l, colCotacao);
    // Cotação em texto: ponto é sempre decimal ("5.123" = 5,123), sem arredondar.
    const cotacaoUsd =
      typeof cotBruta === 'number'
        ? Number.isFinite(cotBruta) ? cotBruta : null
        : typeof cotBruta === 'string' ? lerNumeroTexto(cotBruta, true) ?? null : null;

    snapshots.push({
      linha: linhaPlanilha,
      mes,
      saldosCentavos,
      cotacaoUsd,
      riquezaCentavos: calcularRiqueza(contas, saldosCentavos, cotacaoUsd),
    });
  }

  snapshots.sort((a, b) => a.mes.localeCompare(b.mes));
  return { contas, snapshots };
}
