// Tela Entrada: lista dos lançamentos com busca, filtros (folha inferior),
// chips dos filtros ativos, ordenação, total filtrado, detalhes e CSV.
// Botão "+" para lançar uma entrada nova; nos detalhes, corrigir ou apagar.
// "Importar extrato": lê OFX/CSV/PDF do banco e abre a lista para conferir.
// "Selecionar": marca vários lançamentos para trocar a categoria ou apagar.
// Também mostra os avisos de recorrentes e as parcelas futuras.
import { useEffect, useMemo, useState } from 'react';
import { gerarCsv } from '../../data/csv';
import { CHAVE_SEM_CATEGORIA, SEM_CATEGORIA } from '../../data/normalizar';
import type { Chave, Classificacao, Lancamento } from '../../data/tipos';
import { nomeDaCategoria, nomeDoTipo } from '../../metrics/categorias';
import {
  filtrarLancamentos,
  ordenarLancamentos,
  quantidadeDeFiltros,
  totalDosLancamentos,
  type CampoOrdenacao,
  type Direcao,
  type FiltroLancamentos,
} from '../../metrics/filtros';
import { descreverPeriodo } from '../../metrics/periodo';
import { Botao, Cartao, Chip, EstadoVazio, Moeda } from '../componentes/base';
import { BottomSheet } from '../componentes/BottomSheet';
import { FormLancamento } from '../componentes/FormLancamento';
import { BotaoImportarExtrato } from '../componentes/ImportarExtrato';
import { AvisoRecorrentes } from '../componentes/Recorrentes';
import { tiposDeFluxo } from '../../data/edicao';
import { trocarCategoriaEmLote } from '../../data/organizar';
import { IconeAdicionar, IconeBusca, IconeDownload, IconeEditar, IconeFiltro } from '../componentes/Icones';
import { useApp } from '../estado/AppEstado';
import { centavosParaCampo, dataBr, lerReaisDigitados, moeda } from '../formato';

const CLASSIFICACOES: Classificacao[] = ['Receita', 'Despesa', 'Despesa Futura', 'Investimentos', 'Sem categoria'];
const ORDENACOES: { valor: string; nome: string }[] = [
  { valor: 'data:desc', nome: 'Mais recentes' },
  { valor: 'data:asc', nome: 'Mais antigos' },
  { valor: 'valor:desc', nome: 'Maior valor' },
  { valor: 'valor:asc', nome: 'Menor valor' },
  { valor: 'fluxo:asc', nome: 'Fluxo (A–Z)' },
];
const POR_PAGINA = 100;

/** Liga/desliga um item numa lista (para os chips de filtro). */
function alternar<T>(lista: T[] | undefined, item: T): T[] {
  const l = lista ?? [];
  return l.includes(item) ? l.filter((x) => x !== item) : [...l, item];
}

export function TelaEntrada() {
  const { base, periodo, filtro, definirFiltro, prefs, alterar, removerLancamentos, futuros } = useApp();
  // Modo seleção (vários de uma vez).
  const [selecionando, setSelecionando] = useState(false);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [loteCategoria, setLoteCategoria] = useState('');
  const [confirmarApagarLote, setConfirmarApagarLote] = useState(false);
  const [erroLote, setErroLote] = useState('');
  const [verFuturos, setVerFuturos] = useState(false);
  const sairDaSelecao = () => {
    setSelecionando(false);
    setSelecionados(new Set());
    setLoteCategoria('');
    setConfirmarApagarLote(false);
    setErroLote('');
  };
  const alternarSelecao = (id: string) =>
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  const aplicarLote = async (acao: 'categoria' | 'apagar') => {
    setErroLote('');
    try {
      const ids = [...selecionados];
      if (acao === 'categoria') await alterar((d, agora) => trocarCategoriaEmLote(d, ids, loteCategoria, agora));
      else await removerLancamentos(ids);
      sairDaSelecao();
    } catch (e) {
      setErroLote(e instanceof Error ? e.message : 'Não consegui aplicar.');
    }
  };
  const [ordem, setOrdem] = useState('data:desc');
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [detalhe, setDetalhe] = useState<Lancamento | null>(null);
  const [limite, setLimite] = useState(POR_PAGINA);
  // Formulário: aberto para um novo (null) ou para corrigir um lançamento.
  const [form, setForm] = useState<{ editando: Lancamento | null } | null>(null);

  // O período do drill-down (se houver) vence o período global.
  const periodoEfetivo = filtro.periodo ?? periodo;
  const [campo, direcao] = ordem.split(':') as [CampoOrdenacao, Direcao];
  const lista = useMemo(
    () => ordenarLancamentos(filtrarLancamentos(base!.lancamentos, { ...filtro, periodo: periodoEfetivo }), campo, direcao),
    [base, filtro, periodoEfetivo, campo, direcao],
  );
  const total = totalDosLancamentos(lista);
  const nFiltros = quantidadeDeFiltros(filtro) + (filtro.periodo ? 1 : 0);

  const mudar = (f: Partial<FiltroLancamentos>) => {
    definirFiltro({ ...filtro, ...f });
    setLimite(POR_PAGINA);
  };

  const baixarCsv = () => {
    const blob = new Blob([gerarCsv(lista, base!.categorias)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: `lancamentos_${periodoEfetivo.inicio}_${periodoEfetivo.fim}.csv` });
    a.click();
    // Alguns Androids ainda estão lendo o arquivo logo após o clique.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  // Chips dos filtros ativos (cada um com ×).
  const chips: { chave: string; texto: string; remover: () => void }[] = [];
  if (filtro.periodo) chips.push({ chave: 'p', texto: `Período: ${descreverPeriodo(filtro.periodo)}`, remover: () => mudar({ periodo: undefined }) });
  filtro.tipos?.forEach((t) => chips.push({ chave: `t${t}`, texto: nomeDoTipo(base!, t), remover: () => mudar({ tipos: alternar(filtro.tipos, t) }) }));
  filtro.categorias?.forEach((c) => chips.push({ chave: `c${c}`, texto: nomeDaCategoria(base!, c), remover: () => mudar({ categorias: alternar(filtro.categorias, c) }) }));
  filtro.classificacoes?.forEach((c) => chips.push({ chave: `k${c}`, texto: c, remover: () => mudar({ classificacoes: alternar(filtro.classificacoes, c) }) }));
  if (filtro.valorMin !== undefined || filtro.valorMax !== undefined) {
    const t = [filtro.valorMin !== undefined && `≥ ${moeda(filtro.valorMin, prefs.ocultarValores)}`, filtro.valorMax !== undefined && `≤ ${moeda(filtro.valorMax, prefs.ocultarValores)}`].filter(Boolean).join(' e ');
    chips.push({ chave: 'v', texto: t, remover: () => mudar({ valorMin: undefined, valorMax: undefined }) });
  }

  return (
    <div className="space-y-3">
      <AvisoRecorrentes />
      <div>
        <BotaoImportarExtrato className="w-full" />
        {base!.lancamentos.length === 0 && (
          <p className="mt-2 text-center text-xs text-slate-500">
            Importe o extrato do banco (OFX, CSV ou PDF) ou toque no + para lançar à mão.
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <label className="flex min-h-11 flex-1 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3">
          <IconeBusca width={18} height={18} className="text-slate-400" />
          <input
            type="search"
            className="w-full bg-transparent outline-none"
            placeholder="Buscar: texto, categoria ou valor"
            aria-label="Buscar por observação, categoria, forma de pagamento ou valor"
            value={filtro.busca ?? ''}
            onChange={(e) => mudar({ busca: e.target.value || undefined })}
          />
        </label>
        <Botao variante="secundario" aoTocar={() => setFiltrosAbertos(true)}>
          <IconeFiltro width={18} height={18} />
          {nFiltros > 0 ? `(${nFiltros})` : <span className="sr-only">Filtros</span>}
        </Botao>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((c) => <Chip key={c.chave} ativo aoRemover={c.remover}>{c.texto}</Chip>)}
          <button className="min-h-9 px-2 text-sm font-medium text-marca" onClick={() => definirFiltro({})}>Limpar</button>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-sm">
        <p className="text-slate-600">
          <b><Moeda centavos={total} /></b> · {lista.length} {lista.length === 1 ? 'item' : 'itens'}
          <span className="block text-xs text-slate-500">{descreverPeriodo(periodoEfetivo)}</span>
        </p>
        <div className="flex items-center gap-1">
          <select aria-label="Ordenar" className="min-h-10 rounded-lg border border-slate-300 bg-white px-2" value={ordem} onChange={(e) => setOrdem(e.target.value)}>
            {ORDENACOES.map((o) => <option key={o.valor} value={o.valor}>{o.nome}</option>)}
          </select>
          <button className="rounded-lg p-2 text-slate-600 active:bg-slate-200" onClick={baixarCsv} aria-label="Exportar CSV dos lançamentos filtrados" disabled={!lista.length}>
            <IconeDownload />
          </button>
        </div>
      </div>
      {lista.length > 0 && (
        <div className="flex items-center justify-between gap-2 text-sm">
          {selecionando ? (
            <>
              <span className="text-slate-600">{selecionados.size} selecionado(s)</span>
              <span className="flex gap-3">
                <button type="button" className="min-h-9 font-medium text-marca" onClick={() => setSelecionados(new Set(lista.slice(0, limite).map((l) => l.id)))}>Todos da lista</button>
                <button type="button" className="min-h-9 font-medium text-slate-600" onClick={sairDaSelecao}>Cancelar</button>
              </span>
            </>
          ) : (
            <>
              {futuros.length > 0 ? (
                <button type="button" className="min-h-9 text-left text-slate-600 underline" onClick={() => setVerFuturos(true)}>
                  {futuros.length} parcela(s) a vencer
                </button>
              ) : <span />}
              <button type="button" className="min-h-9 font-medium text-marca" onClick={() => setSelecionando(true)}>Selecionar vários</button>
            </>
          )}
        </div>
      )}

      {lista.length === 0 ? (
        <EstadoVazio
          titulo="Sem lançamentos neste período"
          texto={nFiltros ? 'Nenhum lançamento combina com os filtros.' : 'Escolha outro período no topo.'}
          acao={nFiltros ? <Botao variante="secundario" aoTocar={() => definirFiltro({})}>Limpar filtros</Botao> : undefined}
        />
      ) : (
        <Cartao className="p-0">
          <ul className="divide-y divide-slate-100">
            {lista.slice(0, limite).map((l) => (
              <li key={l.id}>
                <button className={`flex w-full items-start gap-3 px-4 py-3 text-left active:bg-slate-50 ${selecionados.has(l.id) ? 'bg-marca-clara' : ''}`}
                  aria-pressed={selecionando ? selecionados.has(l.id) : undefined}
                  onClick={() => (selecionando ? alternarSelecao(l.id) : setDetalhe(l))}>
                  {selecionando && (
                    <input type="checkbox" readOnly tabIndex={-1} aria-hidden="true" className="mt-0.5 size-5 shrink-0" checked={selecionados.has(l.id)} />
                  )}
                  <span className="numeros w-11 shrink-0 pt-0.5 text-xs text-slate-500">{dataBr(l.data).slice(0, 5)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{l.fluxo || SEM_CATEGORIA}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {nomeDoTipo(base!, l.tipoChave)}{l.formaPagamento && ` · ${l.formaPagamento}`}{l.observacao && ` · ${l.observacao}`}
                    </span>
                  </span>
                  <Moeda centavos={l.valorCentavos}
                    className={`pt-0.5 text-sm font-medium ${l.classificacao === 'Receita' ? 'text-receita' : ''}`} />
                </button>
              </li>
            ))}
          </ul>
          {lista.length > limite && (
            <button className="w-full border-t border-slate-100 py-3 text-sm font-medium text-marca" onClick={() => setLimite(limite + POR_PAGINA)}>
              Mostrar mais ({lista.length - limite} restantes)
            </button>
          )}
        </Cartao>
      )}

      <FolhaFiltros aberto={filtrosAbertos} aoFechar={() => setFiltrosAbertos(false)} filtro={filtro} mudar={mudar} />

      <BottomSheet aberto={detalhe !== null} titulo="Lançamento" aoFechar={() => setDetalhe(null)}
        rodape={<Botao variante="secundario" className="w-full" aoTocar={() => { setForm({ editando: detalhe }); setDetalhe(null); }}>
          <IconeEditar width={18} height={18} /> Corrigir ou apagar
        </Botao>}>
        {detalhe && (
          <dl className="space-y-3 text-sm">
            <div><dt className="text-slate-500">Valor</dt><dd className="text-2xl font-semibold"><Moeda centavos={detalhe.valorCentavos} /></dd></div>
            {detalhe.valorCentavos < 0 && <p className="rounded-lg bg-slate-100 p-2 text-xs">Valor negativo: estorno/ajuste, reduz o total da categoria.</p>}
            {[
              ['Data', dataBr(detalhe.data)],
              ['Fluxo', detalhe.fluxo || '—'],
              ['Tipo de fluxo', nomeDoTipo(base!, detalhe.tipoChave)],
              ['Classificação', detalhe.classificacao],
              ['Observação', detalhe.observacao || '—'],
              ['Forma de pagamento', detalhe.formaPagamento ?? '—'],
              ...(detalhe.parcela ? [['Parcela', `${detalhe.parcela.numero} de ${detalhe.parcela.total}`]] : []),
              ['Origem', detalhe.linha ? `Planilha, aba Entrada, linha ${detalhe.linha}` : 'Lançado no app'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                <dt className="text-slate-500">{k}</dt><dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </BottomSheet>
      {prefs.ocultarValores && <p className="text-center text-xs text-slate-400">Valores ocultos. Toque no olho no topo para mostrar.</p>}

      {/* Espaço para o botão "+" (ou a barra da seleção) não cobrir o último item. */}
      <div className={selecionando ? 'h-48' : 'h-16'} aria-hidden="true" />
      {selecionando && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 border-t border-slate-200 bg-white p-3 shadow-lg">
          <div className="mx-auto max-w-3xl space-y-2 text-sm">
            <div className="flex gap-2">
              <select aria-label="Nova categoria para os selecionados" className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-2"
                value={loteCategoria} onChange={(e) => setLoteCategoria(e.target.value)}>
                <option value="">Trocar categoria para…</option>
                {tiposDeFluxo(base!.categorias).map((t) => (
                  <optgroup key={t.chave} label={t.nome}>
                    {base!.categorias.filter((c) => c.tipoChave === t.chave && !c.arquivada).map((c) => <option key={c.chave} value={c.chave}>{c.nome}</option>)}
                  </optgroup>
                ))}
              </select>
              <Botao desativado={!loteCategoria || selecionados.size === 0} aoTocar={() => aplicarLote('categoria')}>Aplicar</Botao>
            </div>
            {confirmarApagarLote ? (
              <div className="flex gap-2">
                <Botao variante="secundario" className="flex-1" aoTocar={() => setConfirmarApagarLote(false)}>Não</Botao>
                <Botao variante="perigo" className="flex-1" aoTocar={() => aplicarLote('apagar')}>Apagar {selecionados.size}</Botao>
              </div>
            ) : (
              <Botao variante="perigo" className="w-full" desativado={selecionados.size === 0} aoTocar={() => setConfirmarApagarLote(true)}>
                Apagar selecionados
              </Botao>
            )}
            {erroLote && <p className="text-gasto" role="alert">{erroLote}</p>}
          </div>
        </div>
      )}
      <BottomSheet aberto={verFuturos} titulo="Parcelas a vencer" aoFechar={() => setVerFuturos(false)}>
        <p className="text-sm text-slate-600">
          Parcelas de compras no crédito com data futura. Elas entram nos painéis quando o dia chegar. Toque numa para
          corrigir ou apagar.
        </p>
        <ul className="mt-3 divide-y divide-slate-100">
          {futuros.map((l) => (
            <li key={l.id}>
              <button type="button" className="flex w-full items-center justify-between gap-3 py-3 text-left text-sm"
                onClick={() => { setVerFuturos(false); setForm({ editando: l }); }}>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{l.observacao || l.fluxo}</span>
                  <span className="block text-xs text-slate-500">{dataBr(l.data)} · {l.fluxo}</span>
                </span>
                <Moeda centavos={l.valorCentavos} className="shrink-0" />
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm font-medium">Total: <Moeda centavos={totalDosLancamentos(futuros)} /></p>
      </BottomSheet>
      {!selecionando && <button
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex size-14 items-center justify-center rounded-full bg-marca text-sobre shadow-lg active:bg-teal-800 md:right-[max(1rem,calc(50vw-24rem+1rem))]"
        aria-label="Novo lançamento"
        onClick={() => setForm({ editando: null })}
      >
        <IconeAdicionar width={28} height={28} />
      </button>}
      <FormLancamento aberto={form !== null} editando={form?.editando} aoFechar={() => setForm(null)} />
    </div>
  );
}

function FolhaFiltros({ aberto, aoFechar, filtro, mudar }: {
  aberto: boolean; aoFechar: () => void; filtro: FiltroLancamentos; mudar: (f: Partial<FiltroLancamentos>) => void;
}) {
  const { base } = useApp();
  const categorias = base!.categorias;
  const tipos = [...new Set(categorias.map((c) => c.tipoChave))];
  // Categorias mostradas: as dos tipos escolhidos (ou todas).
  const visiveis = filtro.tipos?.length ? categorias.filter((c) => filtro.tipos!.includes(c.tipoChave)) : categorias;
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  // Ao abrir, os campos mostram a faixa que está valendo (e ficam vazios se
  // o chip da faixa foi removido) — senão um "Aplicar" traria a faixa de volta.
  useEffect(() => {
    if (!aberto) return;
    setMin(centavosParaCampo(filtro.valorMin));
    setMax(centavosParaCampo(filtro.valorMax));
  }, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <BottomSheet aberto={aberto} titulo="Filtros" aoFechar={aoFechar}
      rodape={<Botao className="w-full" aoTocar={() => { mudar({ valorMin: lerReaisDigitados(min), valorMax: lerReaisDigitados(max) }); aoFechar(); }}>Aplicar</Botao>}>
      <Grupo titulo="Tipo de fluxo">
        {[...tipos, CHAVE_SEM_CATEGORIA].map((t: Chave) => (
          <Chip key={t} ativo={filtro.tipos?.includes(t)} aoTocar={() => mudar({ tipos: alternar(filtro.tipos, t) })}>{nomeDoTipo(base!, t)}</Chip>
        ))}
      </Grupo>
      <Grupo titulo="Classificação">
        {CLASSIFICACOES.map((c) => (
          <Chip key={c} ativo={filtro.classificacoes?.includes(c)} aoTocar={() => mudar({ classificacoes: alternar(filtro.classificacoes, c) })}>{c}</Chip>
        ))}
      </Grupo>
      <Grupo titulo="Categoria">
        {visiveis.map((c) => (
          <Chip key={c.chave} ativo={filtro.categorias?.includes(c.chave)} aoTocar={() => mudar({ categorias: alternar(filtro.categorias, c.chave) })}>{c.nome}</Chip>
        ))}
      </Grupo>
      <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-500">Faixa de valor (R$)</h3>
      <div className="grid grid-cols-2 gap-3">
        <input inputMode="decimal" placeholder="Mínimo" className="min-h-11 rounded-xl border border-slate-300 px-3" value={min} onChange={(e) => setMin(e.target.value)} />
        <input inputMode="decimal" placeholder="Máximo" className="min-h-11 rounded-xl border border-slate-300 px-3" value={max} onChange={(e) => setMax(e.target.value)} />
      </div>
    </BottomSheet>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <>
      <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-500 first:mt-0">{titulo}</h3>
      <div className="flex flex-wrap gap-2">{children}</div>
    </>
  );
}
