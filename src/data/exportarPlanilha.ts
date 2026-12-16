// =============================================================================
// Backup: grava os dados do app dentro do MODELO da planilha (.xlsx).
//
// O resultado é a sua planilha de sempre (fórmulas, tabelas, validação da
// coluna Fluxo, gráficos), com os dados de hoje. Serve para:
// - guardar uma cópia fora do navegador (Drive, e-mail, computador);
// - abrir e conferir no Excel;
// - restaurar: importar este arquivo no app (num aparelho novo, por exemplo).
//
// Função pura: recebe os bytes do modelo vazio e os dados; devolve os bytes
// do .xlsx. Nada sai do aparelho.
//
// Layout do modelo (ControleFinanceiro_VR.xlsx):
// - "Descrição das despesas": TabDespesas a partir da linha 3 (A=nº, B=Fluxo,
//   C=Descrição, D=Tipo de fluxo, E=Classficação);
// - "Entrada": TabEntradas a partir da linha 3 (A=Data, B=Valor, C=Fluxo,
//   F=Observação; D, E e G são fórmulas);
// - "Patrimônio": cabeçalho na linha 4 (B..F = contas em R$, G = exterior em
//   US$, H = cotação, I = riqueza), meses a partir da linha 5;
// - "Orçamento": % por tipo em D6:E10, Renda Prevista em E13, Dívidas em E14.
//
// Com `extras`, o backup leva também uma cópia COMPLETA dos dados do app numa
// aba oculta ("_painel", veja backupEmbutido.ts). Importar esse arquivo pode
// então RESTAURAR tudo exatamente (ids, edições, apagados, metas).
// =============================================================================

import { ABA_BACKUP, assinaturaDados, codificarBackup } from './backupEmbutido';
import { isoParaSerial } from './datas';
import { lerPlanilha } from './lerPlanilha';
import { chaveDe } from './texto';
import type { Categoria, ContaPatrimonio, DadosApp, Lancamento, Orcamento, SnapshotPatrimonio } from './tipos';
import {
  AbaXml,
  abrirXlsx,
  adicionarAbaOculta,
  caminhoDaAba,
  fecharXlsx,
  forcarRecalculo,
  gravarXml,
  lerXml,
  type ArquivosZip,
} from './xlsx-xml';

export interface DadosParaExportar {
  categorias: readonly Categoria[];
  lancamentos: readonly Lancamento[];
  contas: readonly ContaPatrimonio[];
  patrimonio: readonly SnapshotPatrimonio[];
  orcamento: Orcamento | null;
}

const DESPESAS = { aba: 'Descrição das despesas', primeira: 3, ultimaDoModelo: 37 };
const ENTRADA = { aba: 'Entrada', primeira: 3, ultimaDoModelo: 1500 };
const PATRIMONIO = { aba: 'Patrimônio', cabecalho: 4, primeira: 5 };
const COLUNAS_BRL = ['B', 'C', 'D', 'E', 'F'] as const;
const ABAS_COM_FORMULAS = ['Entrada', 'Mensal', 'Orçamento', 'Patrimônio'];

// Fórmulas das colunas automáticas da TabEntradas (iguais às do modelo).
const FORMULA_TIPO = (col: number) =>
  `IF(TabEntradas[[#This Row],[Fluxo]]="","Cuidado! Campo automático, não preencher",IFERROR(VLOOKUP(TabEntradas[[#This Row],[Fluxo]],TabDespesas[[Fluxo]:[Classficação]],${col},FALSE),""))`;
const FORMULA_MES = 'DATE(YEAR(TabEntradas[[#This Row],[Data]]),MONTH(TabEntradas[[#This Row],[Data]]),1)';

/** O que vai na aba oculta do backup (para restaurar exatamente). */
export interface ExtrasBackup {
  /** Os dados COMPLETOS do app (os mesmos de `dados`, normalmente). */
  app: DadosApp;
  /** Metas do orçamento editadas no app (preferências). */
  edicaoOrcamento?: unknown;
  /** Data/hora do backup (ISO). Padrão: agora. */
  exportadoEm?: string;
}

export function exportarPlanilha(modelo: Uint8Array, dados: DadosParaExportar, extras?: ExtrasBackup): Uint8Array {
  const arquivos = abrirXlsx(modelo);

  const ultimaCategoria = escreverCategorias(arquivos, dados.categorias);
  escreverEntradas(arquivos, dados.lancamentos, ultimaCategoria);
  escreverPatrimonio(arquivos, dados.contas, dados.patrimonio);
  if (dados.orcamento) escreverOrcamento(arquivos, dados.orcamento);

  // Os valores em cache das fórmulas do modelo estão velhos: o Excel recalcula ao abrir.
  for (const nome of ABAS_COM_FORMULAS) {
    const caminho = caminhoDaAba(arquivos, nome);
    const aba = new AbaXml(lerXml(arquivos, caminho));
    aba.limparCacheDeFormulas();
    gravarXml(arquivos, caminho, aba.toString());
  }
  forcarRecalculo(arquivos);

  if (extras) {
    // A assinatura é do que o app LÊ das abas visíveis deste mesmo arquivo:
    // lemos o arquivo pronto (sem compressão, mais rápido) antes de pôr a cópia.
    const lido = lerPlanilha(fecharXlsx(arquivos, 0), 'backup.xlsx');
    const linhas = codificarBackup(
      { app: extras.app, edicaoOrcamento: extras.edicaoOrcamento, exportadoEm: extras.exportadoEm ?? new Date().toISOString() },
      assinaturaDados(lido),
    );
    adicionarAbaOculta(arquivos, ABA_BACKUP, linhas);
  }
  return fecharXlsx(arquivos);
}

// ---------------------------------------------------------------------------

/** Ajusta a faixa (ref) de uma tabela do Excel e do seu filtro automático. */
function ajustarTabela(arquivos: ArquivosZip, nomeTabela: string, ultimaLinha: number): void {
  for (const caminho of Object.keys(arquivos)) {
    if (!/^xl\/tables\/table\d+\.xml$/.test(caminho)) continue;
    const xml = lerXml(arquivos, caminho);
    if (!new RegExp(`\\bname="${nomeTabela}"`).test(xml)) continue;
    gravarXml(arquivos, caminho, xml.replace(/(\bref="[A-Z]+\d+:[A-Z]+)\d+"/g, `$1${ultimaLinha}"`));
    return;
  }
  throw new Error(`Tabela ${nomeTabela} não encontrada no modelo.`);
}

/** Estilos (atributo s) de uma linha-modelo, para copiar em linhas novas. */
function estilosDaLinha(aba: AbaXml, linha: number, colunas: readonly string[]): Record<string, string | null> {
  return Object.fromEntries(colunas.map((c) => [c, aba.estiloDe(`${c}${linha}`)]));
}

function escreverCategorias(arquivos: ArquivosZip, categorias: readonly Categoria[]): number {
  const caminho = caminhoDaAba(arquivos, DESPESAS.aba);
  const aba = new AbaXml(lerXml(arquivos, caminho));
  const colunas = ['A', 'B', 'C', 'D', 'E'];
  const estilos = estilosDaLinha(aba, DESPESAS.ultimaDoModelo, colunas);
  const ultima = Math.max(DESPESAS.ultimaDoModelo, DESPESAS.primeira + categorias.length - 1);

  for (let r = DESPESAS.primeira; r <= ultima; r++) {
    const c = categorias[r - DESPESAS.primeira];
    const s = (col: string) => (r > DESPESAS.ultimaDoModelo ? estilos[col] : undefined);
    if (!c) {
      colunas.forEach((col) => aba.definir(`${col}${r}`, { vazio: true }, s(col)));
      continue;
    }
    aba.definir(`A${r}`, { numero: r - DESPESAS.primeira + 1 }, s('A'));
    aba.definir(`B${r}`, { texto: c.nome }, s('B'));
    aba.definir(`C${r}`, c.descricao ? { texto: c.descricao } : { vazio: true }, s('C'));
    aba.definir(`D${r}`, { texto: c.tipoNome }, s('D'));
    aba.definir(`E${r}`, { texto: c.classificacao }, s('E'));
  }
  gravarXml(arquivos, caminho, aba.toString());
  if (ultima > DESPESAS.ultimaDoModelo) ajustarTabela(arquivos, 'TabDespesas', ultima);
  return ultima;
}

function escreverEntradas(arquivos: ArquivosZip, lancamentos: readonly Lancamento[], ultimaCategoria: number): void {
  const caminho = caminhoDaAba(arquivos, ENTRADA.aba);
  const aba = new AbaXml(lerXml(arquivos, caminho));
  const estilos = estilosDaLinha(aba, ENTRADA.ultimaDoModelo, ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  const ultima = Math.max(ENTRADA.ultimaDoModelo, ENTRADA.primeira + lancamentos.length - 1);

  // Na ordem da planilha: por data (como você lançaria no Excel).
  const ordenados = [...lancamentos].sort((a, b) => a.data.localeCompare(b.data));
  ordenados.forEach((l, i) => {
    const r = ENTRADA.primeira + i;
    const nova = r > ENTRADA.ultimaDoModelo;
    const s = (col: string) => (nova ? estilos[col] : undefined);
    aba.definir(`A${r}`, { numero: isoParaSerial(l.data) }, s('A'));
    aba.definir(`B${r}`, { numero: l.valorCentavos / 100 }, s('B'));
    aba.definir(`C${r}`, l.fluxo ? { texto: l.fluxo } : { vazio: true }, s('C'));
    if (l.observacao) aba.definir(`F${r}`, { texto: l.observacao }, s('F'));
    if (nova) {
      // Linhas além do modelo: cria as colunas automáticas também.
      aba.definir(`D${r}`, { formula: FORMULA_TIPO(3) }, s('D'));
      aba.definir(`E${r}`, { formula: FORMULA_TIPO(4) }, s('E'));
      aba.definir(`G${r}`, { formula: FORMULA_MES }, s('G'));
    }
  });

  let xml = aba.toString();
  // A lista suspensa da coluna Fluxo acompanha as categorias e as linhas.
  xml = xml
    .replace(/('Descrição das despesas'!\$B\$\d+:\$B\$)\d+/, `$1${ultimaCategoria}`)
    .replace(/(<xm:sqref>C\d+:C)\d+(<\/xm:sqref>)/, `$1${ultima}$2`);
  gravarXml(arquivos, caminho, xml);
  if (ultima > ENTRADA.ultimaDoModelo) ajustarTabela(arquivos, 'TabEntradas', ultima);
}

function escreverPatrimonio(arquivos: ArquivosZip, contas: readonly ContaPatrimonio[], patrimonio: readonly SnapshotPatrimonio[]): void {
  const brl = contas.filter((c) => c.moeda === 'BRL');
  const usd = contas.filter((c) => c.moeda === 'USD');
  if (brl.length > COLUNAS_BRL.length || usd.length > 1) {
    throw new Error(
      `O modelo da planilha tem lugar para ${COLUNAS_BRL.length} contas em R$ e 1 no exterior, ` +
        `mas há ${brl.length} em R$ e ${usd.length} em US$.`,
    );
  }

  const caminho = caminhoDaAba(arquivos, PATRIMONIO.aba);
  const aba = new AbaXml(lerXml(arquivos, caminho));

  // Cabeçalho: nomes das contas (colunas sobrando ficam sem nome e são ignoradas na leitura).
  COLUNAS_BRL.forEach((col, i) => {
    const conta = brl[i];
    aba.definir(`${col}${PATRIMONIO.cabecalho}`, conta ? { texto: conta.nome } : { vazio: true });
  });
  if (usd[0]) aba.definir(`G${PATRIMONIO.cabecalho}`, { texto: usd[0].nome });

  const ultimaDoModelo = aba.ultimaLinha();
  const colunas = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
  const estilos = estilosDaLinha(aba, ultimaDoModelo, colunas);
  const ultima = Math.max(ultimaDoModelo, PATRIMONIO.primeira + patrimonio.length - 1);

  for (let r = PATRIMONIO.primeira; r <= ultima; r++) {
    const p = patrimonio[r - PATRIMONIO.primeira];
    const nova = r > ultimaDoModelo;
    const s = (col: string) => (nova ? estilos[col] : undefined);
    if (!p) {
      // Linha do modelo que sobrou: fica em branco (a leitura a ignora).
      colunas.slice(0, 8).forEach((col) => aba.definir(`${col}${r}`, { vazio: true }, s(col)));
      continue;
    }
    const valor = (v: number | null | undefined) => (v === null || v === undefined ? { vazio: true as const } : { numero: v / 100 });
    aba.definir(`A${r}`, { numero: isoParaSerial(`${p.mes}-01`) }, s('A'));
    COLUNAS_BRL.forEach((col, i) => aba.definir(`${col}${r}`, brl[i] ? valor(p.saldosCentavos[brl[i]!.chave]) : { vazio: true }, s(col)));
    aba.definir(`G${r}`, usd[0] ? valor(p.saldosCentavos[usd[0].chave]) : { vazio: true }, s('G'));
    aba.definir(`H${r}`, p.cotacaoUsd === null ? { vazio: true } : { numero: p.cotacaoUsd }, s('H'));
    if (nova) aba.definir(`I${r}`, { formula: `IF(SUM(B${r}:F${r})=0,NA(),SUM(B${r}:F${r})+G${r}*H${r})` }, s('I'));
  }
  gravarXml(arquivos, caminho, aba.toString());

  // O gráfico da riqueza acompanha as linhas.
  for (const c of Object.keys(arquivos)) {
    if (!/^xl\/charts\/chart\d+\.xml$/.test(c)) continue;
    const xml = lerXml(arquivos, c);
    const novo = xml.replace(/(Patrim[^!<]*!\$[A-Z]+\$\d+:\$[A-Z]+\$)(\d+)/g, (_t, prefixo: string) => `${prefixo}${ultima}`);
    if (novo !== xml) gravarXml(arquivos, c, novo);
  }
}

function escreverOrcamento(arquivos: ArquivosZip, orcamento: Orcamento): void {
  const caminho = caminhoDaAba(arquivos, 'Orçamento');
  const xml = lerXml(arquivos, caminho);
  const aba = new AbaXml(xml);
  // Rótulos da coluna D (linhas 6 a 10): acha a linha de cada tipo pelo texto.
  for (let r = 6; r <= 10; r++) {
    const rotulo = textoDaCelula(arquivos, xml, `D${r}`);
    const pct = rotulo === null ? undefined : orcamento.percentuais[chaveDe(rotulo)];
    if (pct !== undefined) aba.definir(`E${r}`, { numero: pct });
  }
  aba.definir('E13', { numero: orcamento.rendaPrevistaCentavos / 100 });
  aba.definir('E14', { numero: orcamento.dividasCentavos / 100 });
  gravarXml(arquivos, caminho, aba.toString());
}

/** Texto de uma célula (texto compartilhado ou inline). */
function textoDaCelula(arquivos: ArquivosZip, xmlAba: string, ref: string): string | null {
  const m = new RegExp(`<c\\s+r="${ref}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`).exec(xmlAba);
  if (!m || !m[2]) return null;
  if (/\bt="s"/.test(m[1]!)) {
    const indice = Number(/<v>(\d+)<\/v>/.exec(m[2])?.[1]);
    const compartilhados = lerXml(arquivos, 'xl/sharedStrings.xml');
    const item = [...compartilhados.matchAll(/<si>([\s\S]*?)<\/si>/g)][indice]?.[1] ?? '';
    return [...item.matchAll(/<t\b[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join('');
  }
  return /<t\b[^>]*>([^<]*)<\/t>/.exec(m[2])?.[1] ?? null;
}
