// Folha para lançar (ou corrigir) uma entrada, como uma linha nova da aba
// Entrada da planilha: Data, Valor, Fluxo (categoria) e Observação.
// Tipo de fluxo e Classificação vêm da categoria, como no Excel.
// As contas e a gravação ficam em src/data/edicao.ts (via AppEstado).
// Extras do app: forma de pagamento; no Crédito, compra parcelada (cria as
// parcelas dos meses seguintes); "Repetir todo mês" cria um recorrente.
import { useEffect, useMemo, useRef, useState } from 'react';
import { mesDe, somarMeses } from '../../data/datas';
import { categoriasFrequentes, dividirEmParcelas, lancarParcelado, MAX_PARCELAS, parcelasDaquiPraFrente, tiposDeFluxo, validarLancamento } from '../../data/edicao';
import { salvarRecorrente } from '../../data/recorrentes';
import { chaveDe } from '../../data/texto';
import { FORMAS_PAGAMENTO, type FormaPagamento, type Lancamento } from '../../data/tipos';
import { useApp } from '../estado/AppEstado';
import { hojeIso, lerReaisDigitados, moeda } from '../formato';
import { Botao, Chip } from './base';
import { BottomSheet } from './BottomSheet';

const NOVA = '__nova__';

/** Centavos → texto para o campo ("1234,5" → "1234,50"), sem o sinal. */
function paraCampo(centavos: number): string {
  return (Math.abs(centavos) / 100).toFixed(2).replace('.', ',');
}

export function FormLancamento({ aberto, aoFechar, editando }: {
  aberto: boolean;
  aoFechar: () => void;
  /** Lançamento a corrigir; sem ele, cria um novo. */
  editando?: Lancamento | null;
}) {
  const { dados, salvarLancamento, apagarLancamento, criarCategoria, alterar, removerLancamentos } = useApp();
  const [forma, setForma] = useState<FormaPagamento | ''>('');
  const [parcelas, setParcelas] = useState('1');
  const [repetir, setRepetir] = useState(false);
  const [data, setData] = useState(hojeIso);
  const [valor, setValor] = useState('');
  const [estorno, setEstorno] = useState(false);
  const [fluxo, setFluxo] = useState('');
  const [observacao, setObservacao] = useState('');
  const [novaNome, setNovaNome] = useState('');
  const [novaTipo, setNovaTipo] = useState('');
  const [erros, setErros] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  const [aviso, setAviso] = useState('');
  const campoValor = useRef<HTMLInputElement>(null);

  const categorias = dados?.categorias ?? [];
  const tipos = useMemo(() => tiposDeFluxo(categorias), [categorias]);
  const frequentes = useMemo(() => (dados ? categoriasFrequentes(dados).filter((c) => !c.arquivada) : []), [dados]);
  // Parcela de uma compra: quantas desta em diante existem (para "apagar as próximas").
  const daquiPraFrente = useMemo(() => (dados && editando?.parcela ? parcelasDaquiPraFrente(dados, editando.id) : []), [dados, editando]);

  // Ao abrir: preenche com o lançamento editado ou limpa para um novo.
  useEffect(() => {
    if (!aberto) return;
    setData(editando?.data ?? hojeIso());
    setValor(editando ? paraCampo(editando.valorCentavos) : '');
    setEstorno(editando ? editando.valorCentavos < 0 : false);
    setFluxo(editando?.categoriaChave ? editando.fluxo : '');
    setObservacao(editando?.observacao ?? '');
    setForma(editando?.formaPagamento ?? '');
    setParcelas('1');
    setRepetir(false);
    setNovaNome('');
    setNovaTipo('');
    setErros([]);
    setConfirmarApagar(false);
    setAviso('');
    // Lançamento novo: o cursor já vai para o valor (abre o teclado).
    if (!editando) setTimeout(() => campoValor.current?.focus(), 50);
  }, [aberto, editando]);

  // Mostra embaixo do campo como o valor foi entendido ("1.500" = R$ 1.500,00).
  const valorLido = lerReaisDigitados(valor);

  const criando = fluxo === NOVA;
  const nParcelas = Number(parcelas);
  const parcelado = !editando && forma === 'Crédito' && !estorno && Number.isInteger(nParcelas) && nParcelas > 1;
  const categoriaEscolhida = categorias.find((c) => c.nome === fluxo);

  const salvar = async (outro: boolean) => {
    const centavos = lerReaisDigitados(valor);
    const valorFinal = centavos === undefined ? NaN : Math.abs(centavos) * (estorno ? -1 : 1);
    const nomeFluxo = criando ? novaNome.trim() : fluxo;
    const lista = criando
      ? [
          ...(!novaNome.trim() ? ['Informe o nome da nova categoria.'] : []),
          ...(!novaTipo ? ['Escolha o tipo de fluxo da nova categoria.'] : []),
          ...(categorias.some((c) => c.nome.toLowerCase() === novaNome.trim().toLowerCase()) ? [`Já existe a categoria "${novaNome.trim()}".`] : []),
        ]
      : [];
    // Categoria nova: a checagem dela é a de cima; o resto (data, valor) é
    // validado com uma categoria existente qualquer no lugar.
    const fluxoParaValidar = criando ? (categorias[0]?.nome ?? '') : fluxo;
    if (!editando && forma === 'Crédito' && !estorno && !(Number.isInteger(nParcelas) && nParcelas >= 1 && nParcelas <= MAX_PARCELAS)) {
      lista.push(`Parcelas: de 1 a ${MAX_PARCELAS}.`);
    }
    const todos = [...lista, ...validarLancamento({ data, valorCentavos: valorFinal, fluxo: fluxoParaValidar, observacao }, categorias)];
    setErros(todos);
    if (todos.length) return;

    setSalvando(true);
    try {
      if (criando) await criarCategoria(nomeFluxo, novaTipo);
      const d = { data, valorCentavos: valorFinal, fluxo: nomeFluxo, observacao, formaPagamento: forma || null };
      if (parcelado) await alterar((x, agora) => lancarParcelado(x, d, nParcelas, agora).dados);
      else await salvarLancamento(d, editando?.id);
      // "Repetir todo mês": o próximo aviso é no mesmo dia do mês que vem.
      if (repetir && !editando && !estorno) {
        await alterar((x, agora) =>
          salvarRecorrente(x, {
            descricao: observacao.trim() || nomeFluxo,
            valorCentavos: Math.abs(valorFinal),
            categoriaChave: chaveDe(nomeFluxo),
            dia: Number(data.slice(8, 10)),
            formaPagamento: forma || null,
          }, agora, undefined, somarMeses(mesDe(data), 1)),
        );
      }
      if (outro) {
        // Mantém a data (costuma ser o mesmo dia) e limpa o resto.
        setValor('');
        setEstorno(false);
        setFluxo(criando ? nomeFluxo : '');
        setObservacao('');
        setParcelas('1');
        setRepetir(false);
        setAviso('Lançamento salvo. Pode lançar o próximo.');
        campoValor.current?.focus();
      } else {
        aoFechar();
      }
    } catch (e) {
      setErros([e instanceof Error ? e.message : 'Não consegui salvar.']);
    } finally {
      setSalvando(false);
    }
  };

  const apagar = async (proximas = false) => {
    if (!editando) return;
    setSalvando(true);
    try {
      if (proximas) await removerLancamentos(daquiPraFrente);
      else await apagarLancamento(editando.id);
      aoFechar();
    } finally {
      setSalvando(false);
    }
  };

  const campo = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3';

  return (
    <BottomSheet
      aberto={aberto}
      titulo={editando ? 'Corrigir lançamento' : 'Novo lançamento'}
      aoFechar={aoFechar}
      rodape={
        <div className="flex gap-2">
          {!editando && <Botao variante="secundario" className="flex-1" desativado={salvando} aoTocar={() => salvar(true)}>Salvar e outro</Botao>}
          <Botao className="flex-1" desativado={salvando} aoTocar={() => salvar(false)}>{salvando ? 'Salvando…' : 'Salvar'}</Botao>
        </div>
      }
    >
      {/* <form>: o Enter/OK do teclado do celular salva. */}
      <form id="form-lancamento" noValidate className="space-y-4 text-sm" onSubmit={(e) => { e.preventDefault(); if (!salvando) void salvar(false); }}>
        {aviso && <p className="rounded-xl bg-emerald-50 p-3 text-emerald-800" role="status">{aviso}</p>}

        <div>
          <label htmlFor="lanc-valor" className="mb-1 block font-medium text-slate-600">Valor (R$)</label>
          <input ref={campoValor} id="lanc-valor" inputMode="decimal" enterKeyHint="done" autoComplete="off" placeholder="0,00"
            className={`${campo} numeros text-2xl font-semibold`} value={valor}
            onChange={(e) => { setValor(e.target.value); setAviso(''); }} />
          {valor.trim() !== '' && (
            <p className={`mt-1 numeros text-xs ${valorLido === undefined ? 'text-gasto' : 'text-slate-500'}`} aria-live="polite">
              {valorLido === undefined ? 'Valor não reconhecido (ex.: 1.500,00 ou 45,90)' : `= ${moeda(Math.abs(valorLido))}`}
            </p>
          )}
          <label className="mt-2 flex items-center gap-2 text-slate-600">
            <input type="checkbox" className="size-5" checked={estorno} onChange={(e) => setEstorno(e.target.checked)} />
            Estorno/ajuste (entra negativo e reduz o total da categoria)
          </label>
        </div>

        <div>
          <p className="mb-1 font-medium text-slate-600">Forma de pagamento (opcional)</p>
          <div className="flex flex-wrap gap-2">
            {FORMAS_PAGAMENTO.map((fp) => (
              <Chip key={fp} ativo={forma === fp} aoTocar={() => setForma(forma === fp ? '' : fp)}>{fp}</Chip>
            ))}
          </div>
          {!editando && forma === 'Crédito' && !estorno && (
            <div className="mt-2 rounded-xl bg-slate-50 p-3">
              <label htmlFor="lanc-parcelas" className="mb-1 block font-medium text-slate-600">Em quantas parcelas?</label>
              <div className="flex items-center gap-2">
                <input id="lanc-parcelas" inputMode="numeric" className={`${campo} numeros w-24`} value={parcelas}
                  onChange={(e) => setParcelas(e.target.value.replace(/\D/g, '').slice(0, 2))} />
                <span className="text-slate-600">
                  {parcelado && valorLido !== undefined && valorLido > 0
                    ? `${nParcelas}x de ${moeda(dividirEmParcelas(Math.abs(valorLido), nParcelas)[1]!)}`
                    : 'à vista'}
                </span>
              </div>
              {parcelado && (
                <p className="mt-1 text-xs text-slate-500">
                  O valor acima é o TOTAL da compra. O app cria uma parcela por mês, no mesmo dia; as dos meses seguintes
                  só entram nos painéis quando o mês chegar.
                </p>
              )}
            </div>
          )}
          {editando?.parcela && (
            <p className="mt-1 text-xs text-slate-500">Parcela {editando.parcela.numero} de {editando.parcela.total} de uma compra no crédito.</p>
          )}
        </div>

        <div>
          <p className="mb-1 font-medium text-slate-600">Categoria (Fluxo)</p>
          {frequentes.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {frequentes.map((c) => (
                <Chip key={c.chave} ativo={fluxo === c.nome} aoTocar={() => setFluxo(c.nome)}>{c.nome}</Chip>
              ))}
            </div>
          )}
          <select aria-label="Categoria" className={campo} value={fluxo} onChange={(e) => setFluxo(e.target.value)}>
            <option value="">Escolha…</option>
            {tipos.map((t) => (
              <optgroup key={t.chave} label={t.nome}>
                {categorias.filter((c) => c.tipoChave === t.chave && (!c.arquivada || c.nome === fluxo)).map((c) => <option key={c.chave} value={c.nome}>{c.nome}</option>)}
              </optgroup>
            ))}
            <option value={NOVA}>+ Criar categoria nova…</option>
          </select>
          {categoriaEscolhida && (
            <p className="mt-1 text-xs text-slate-500">{categoriaEscolhida.tipoNome} · {categoriaEscolhida.classificacao}</p>
          )}
          {editando && !editando.categoriaChave && !fluxo && (
            <p className="mt-1 text-xs text-amber-700">Na planilha estava "{editando.fluxo || 'vazio'}", que não existe na lista. Escolha uma categoria.</p>
          )}
          {criando && (
            <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3">
              <input aria-label="Nome da nova categoria" placeholder="Nome (ex.: Pet shop)" className={campo}
                value={novaNome} onChange={(e) => setNovaNome(e.target.value)} />
              <select aria-label="Tipo de fluxo da nova categoria" className={campo} value={novaTipo} onChange={(e) => setNovaTipo(e.target.value)}>
                <option value="">Tipo de fluxo…</option>
                {tipos.map((t) => <option key={t.chave} value={t.chave}>{t.nome} ({t.classificacao})</option>)}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="lanc-data" className="mb-1 block font-medium text-slate-600">Data</label>
            <input id="lanc-data" type="date" className={campo} value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          <div className="flex items-end gap-1">
            <Botao variante="secundario" className="flex-1 px-2" aoTocar={() => setData(hojeIso())}>Hoje</Botao>
            <Botao variante="secundario" className="flex-1 px-2" aoTocar={() => {
              const d = new Date(); d.setDate(d.getDate() - 1);
              const p = (n: number) => String(n).padStart(2, '0');
              setData(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`);
            }}>Ontem</Botao>
          </div>
        </div>

        <div>
          <label htmlFor="lanc-obs" className="mb-1 block font-medium text-slate-600">Observação (opcional)</label>
          <input id="lanc-obs" enterKeyHint="done" className={campo} placeholder="ex.: mercado do mês" value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        </div>

        {!editando && !estorno && (
          <label className="flex items-start gap-2 text-slate-600">
            <input type="checkbox" className="mt-0.5 size-5" checked={repetir} onChange={(e) => setRepetir(e.target.checked)} />
            <span>
              Repetir todo mês (ex.: aluguel, assinatura, salário)
              {repetir && /^\d{4}-\d{2}-\d{2}$/.test(data) && (
                <span className="block text-xs text-slate-500">
                  Todo dia {Number(data.slice(8, 10))} o app lembra de lançar, a partir do mês que vem. Veja em Mais → Lançamentos recorrentes.
                </span>
              )}
            </span>
          </label>
        )}

        {erros.length > 0 && (
          <ul className="space-y-1 rounded-xl border border-red-300 bg-red-50 p-3 text-gasto" role="alert">
            {erros.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}

        {editando && (
          <div className="border-t border-slate-200 pt-4">
            {confirmarApagar ? (
              <div className="space-y-2">
                <p className="text-slate-600">
                  Apagar este lançamento?{editando.origem && ' Ele veio da planilha: reimportar a planilha não vai trazê-lo de volta.'}
                </p>
                <div className="flex gap-2">
                  <Botao variante="secundario" className="flex-1" aoTocar={() => setConfirmarApagar(false)}>Cancelar</Botao>
                  <Botao variante="perigo" className="flex-1" desativado={salvando} aoTocar={() => apagar(false)}>
                    {daquiPraFrente.length > 1 ? 'Só esta' : 'Apagar'}
                  </Botao>
                </div>
                {daquiPraFrente.length > 1 && (
                  <Botao variante="perigo" className="w-full" desativado={salvando} aoTocar={() => apagar(true)}>
                    Esta e as próximas ({daquiPraFrente.length} parcelas)
                  </Botao>
                )}
              </div>
            ) : (
              <Botao variante="perigo" className="w-full" aoTocar={() => setConfirmarApagar(true)}>Apagar lançamento</Botao>
            )}
          </div>
        )}
        {/* Botão invisível: sem ele o Enter do teclado não envia um formulário com vários campos. */}
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true" />
      </form>
    </BottomSheet>
  );
}
