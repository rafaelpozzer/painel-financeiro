// =============================================================================
// Grava dados (falsos) dentro do modelo .xlsx, preservando formatação,
// tabelas, validações e gráficos. Usa os utilitários de xlsx-xml.ts.
// =============================================================================

import { isoParaSerial } from '../../src/data/datas.ts';
import type { DadosFalsos } from './dados-falsos.ts';
import {
  AbaXml,
  abrirXlsx,
  caminhoDaAba,
  fecharXlsx,
  forcarRecalculo,
  gravarXml,
  lerXml,
  type ArquivosZip,
} from '../../src/data/xlsx-xml.ts';

/** Layout do modelo (é o nosso próprio arquivo; o APP não depende disto). */
const ENTRADA = { aba: 'Entrada', primeiraLinha: 3, ultimaLinha: 1500 };
const PATRIMONIO = { aba: 'Patrimônio', primeiraLinha: 5 };
const COLUNAS_PATRIMONIO = ['B', 'C', 'D', 'E', 'F'] as const; // contas em R$
const ABAS_COM_FORMULAS = ['Entrada', 'Mensal', 'Orçamento', 'Patrimônio'];

export interface OpcoesPreencher {
  /** Renda prevista (Orçamento!E13) em reais. Se omitida, mantém a do modelo. */
  rendaPrevista?: number;
}

export function preencherModelo(modelo: Uint8Array, dados: DadosFalsos, opcoes: OpcoesPreencher = {}): Uint8Array {
  const arquivos = abrirXlsx(modelo);

  escreverEntradas(arquivos, dados);
  const ultimaLinhaPatrimonio = escreverPatrimonio(arquivos, dados);
  ajustarGraficosDoPatrimonio(arquivos, ultimaLinhaPatrimonio);

  if (opcoes.rendaPrevista !== undefined) {
    const caminho = caminhoDaAba(arquivos, 'Orçamento');
    const aba = new AbaXml(lerXml(arquivos, caminho));
    aba.definir('E13', { numero: opcoes.rendaPrevista });
    gravarXml(arquivos, caminho, aba.toString());
  }

  // Simula uma planilha "sem cache": o app não pode depender das fórmulas.
  for (const nome of ABAS_COM_FORMULAS) {
    const caminho = caminhoDaAba(arquivos, nome);
    const aba = new AbaXml(lerXml(arquivos, caminho));
    aba.limparCacheDeFormulas();
    gravarXml(arquivos, caminho, aba.toString());
  }
  forcarRecalculo(arquivos);

  return fecharXlsx(arquivos);
}

function escreverEntradas(arquivos: ArquivosZip, dados: DadosFalsos): void {
  const capacidade = ENTRADA.ultimaLinha - ENTRADA.primeiraLinha + 1;
  if (dados.lancamentos.length > capacidade) {
    throw new Error(`São ${dados.lancamentos.length} lançamentos, mas a TabEntradas só tem ${capacidade} linhas.`);
  }
  const caminho = caminhoDaAba(arquivos, ENTRADA.aba);
  const aba = new AbaXml(lerXml(arquivos, caminho));
  dados.lancamentos.forEach((l, i) => {
    const r = ENTRADA.primeiraLinha + i;
    aba.definir(`A${r}`, { numero: isoParaSerial(l.data) });
    aba.definir(`B${r}`, { numero: l.valorCentavos / 100 });
    aba.definir(`C${r}`, { texto: l.fluxo });
    if (l.observacao) aba.definir(`F${r}`, { texto: l.observacao });
  });
  gravarXml(arquivos, caminho, aba.toString());
}

/** Escreve um mês por linha; cria linhas novas copiando o estilo da última. Devolve a última linha usada. */
function escreverPatrimonio(arquivos: ArquivosZip, dados: DadosFalsos): number {
  const caminho = caminhoDaAba(arquivos, PATRIMONIO.aba);
  const aba = new AbaXml(lerXml(arquivos, caminho));
  const ultimaDoModelo = aba.ultimaLinha();
  const estilo = (col: string) => aba.estiloDe(`${col}${ultimaDoModelo}`);
  const estilos = Object.fromEntries(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map((col) => [col, estilo(col)]));

  let r = PATRIMONIO.primeiraLinha;
  for (const p of dados.patrimonio) {
    const nova = r > ultimaDoModelo;
    const s = (col: string) => (nova ? estilos[col] : undefined);
    aba.definir(`A${r}`, { numero: isoParaSerial(`${p.mes}-01`) }, s('A'));
    COLUNAS_PATRIMONIO.forEach((col, i) => aba.definir(`${col}${r}`, { numero: p.saldosBrl[i]! / 100 }, s(col)));
    aba.definir(`G${r}`, { numero: p.exteriorUsdCentavos / 100 }, s('G'));
    aba.definir(`H${r}`, p.cotacao === null ? { vazio: true } : { numero: p.cotacao }, s('H'));
    if (nova) {
      aba.definir(`I${r}`, { formula: `IF(SUM(B${r}:F${r})=0,NA(),SUM(B${r}:F${r})+G${r}*H${r})` }, s('I'));
    }
    r++;
  }
  gravarXml(arquivos, caminho, aba.toString());
  return Math.max(r - 1, ultimaDoModelo);
}

/** Estende as faixas dos gráficos que usam a aba Patrimônio até a nova última linha. */
function ajustarGraficosDoPatrimonio(arquivos: ArquivosZip, ultimaLinha: number): void {
  for (const caminho of Object.keys(arquivos)) {
    if (!/^xl\/charts\/chart\d+\.xml$/.test(caminho)) continue;
    const xml = lerXml(arquivos, caminho);
    const novo = xml.replace(
      /(Patrim[^!<]*!\$[A-Z]+\$\d+:\$[A-Z]+\$)(\d+)/g,
      (_t, prefixo: string) => `${prefixo}${ultimaLinha}`,
    );
    if (novo !== xml) gravarXml(arquivos, caminho, novo);
  }
}
