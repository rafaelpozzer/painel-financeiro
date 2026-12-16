// Lançamentos recorrentes:
// - <AvisoRecorrentes />: cartão "Para lançar: N" (Resumo e Entrada). Abre a
//   lista dos avisos em aberto; cada um é LANÇADO (valor e data ajustáveis)
//   ou PULADO ("não lançar este mês"). O aviso só some quando resolvido.
// - <GerenciarRecorrentes />: lista em Mais, para criar, mudar e apagar.
// As regras ficam em src/data/recorrentes.ts.
import { useMemo, useState } from 'react';
import { mesDe, somarMeses } from '../../data/datas';
import { tiposDeFluxo } from '../../data/edicao';
import { apagarRecorrente, lancarRecorrente, pularRecorrente, salvarRecorrente, type Pendente } from '../../data/recorrentes';
import { FORMAS_PAGAMENTO, type FormaPagamento, type Recorrente } from '../../data/tipos';
import { rotuloMesCurto } from '../../metrics/periodo';
import { useApp } from '../estado/AppEstado';
import { centavosParaCampo, dataBr, lerReaisDigitados, moeda } from '../formato';
import { Botao, Chip } from './base';
import { BottomSheet } from './BottomSheet';

const campo = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3';

export function AvisoRecorrentes() {
  const { pendentesRecorrentes, prefs } = useApp();
  const [aberto, setAberto] = useState(false);
  const n = pendentesRecorrentes.length;
  if (n === 0) return null;
  const total = pendentesRecorrentes.reduce((s, p) => s + p.recorrente.valorCentavos, 0);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-left">
        <span>
          <span className="block font-semibold text-amber-900">Para lançar: {n} {n === 1 ? 'conta do mês' : 'contas do mês'}</span>
          <span className="block text-sm text-amber-800">
            {pendentesRecorrentes.slice(0, 3).map((p) => p.recorrente.descricao).join(', ')}{n > 3 ? '…' : ''} · {moeda(total, prefs.ocultarValores)}
          </span>
        </span>
        <span className="shrink-0 text-sm font-medium text-amber-900">Ver</span>
      </button>
      {aberto && <FolhaPendentes aoFechar={() => setAberto(false)} />}
    </>
  );
}

function FolhaPendentes({ aoFechar }: { aoFechar: () => void }) {
  const { pendentesRecorrentes } = useApp();
  return (
    <BottomSheet aberto titulo="Contas do mês para lançar" aoFechar={aoFechar}
      rodape={<Botao variante="secundario" className="w-full" aoTocar={aoFechar}>Fechar</Botao>}>
      <p className="text-sm text-slate-600">
        Confira o valor (ex.: a conta de luz muda) e toque em <b>Lançar</b>. Se este mês não teve, toque em <b>Não lançar</b>.
        O aviso só some depois que você escolher.
      </p>
      {pendentesRecorrentes.length === 0 && <p className="mt-4 font-medium">Tudo resolvido. ✓</p>}
      <ul className="mt-3 space-y-3">
        {pendentesRecorrentes.map((p) => <ItemPendente key={`${p.recorrente.id}-${p.mes}`} p={p} />)}
      </ul>
    </BottomSheet>
  );
}

function ItemPendente({ p }: { p: Pendente }) {
  const { alterar, base } = useApp();
  const [valor, setValor] = useState(centavosParaCampo(p.recorrente.valorCentavos));
  const [data, setData] = useState(p.data);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const categoria = base!.categorias.find((c) => c.chave === p.recorrente.categoriaChave);
  const lido = lerReaisDigitados(valor);

  const fazer = async (lancar: boolean) => {
    setErro('');
    setSalvando(true);
    try {
      if (lancar) {
        if (lido === undefined || lido <= 0) throw new Error('Valor inválido.');
        await alterar((d, agora) => lancarRecorrente(d, p.recorrente.id, p.mes, { valorCentavos: lido, data }, agora));
      } else {
        await alterar((d, agora) => pularRecorrente(d, p.recorrente.id, p.mes, agora));
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui salvar.');
      setSalvando(false);
    }
  };

  return (
    <li className="rounded-xl border border-slate-200 p-3 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{p.recorrente.descricao}</span>
        <span className="text-xs text-slate-500">{rotuloMesCurto(p.mes)} · vence {dataBr(p.data).slice(0, 5)}</span>
      </div>
      <p className="text-xs text-slate-500">{categoria?.nome ?? 'Categoria apagada'}{p.recorrente.formaPagamento && ` · ${p.recorrente.formaPagamento}`}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <input aria-label="Valor" inputMode="decimal" className={`${campo} numeros`} value={valor} onChange={(e) => setValor(e.target.value)} />
        <input aria-label="Data" type="date" className={campo} value={data} onChange={(e) => setData(e.target.value)} />
      </div>
      {erro && <p className="mt-1 text-gasto" role="alert">{erro}</p>}
      <div className="mt-2 flex gap-2">
        <Botao variante="secundario" className="flex-1" desativado={salvando} aoTocar={() => fazer(false)}>Não lançar</Botao>
        <Botao className="flex-1" desativado={salvando} aoTocar={() => fazer(true)}>Lançar</Botao>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Gerenciar (tela Mais)
// ---------------------------------------------------------------------------

export function GerenciarRecorrentes() {
  const { dados, prefs } = useApp();
  const [editando, setEditando] = useState<Recorrente | null | 'novo'>(null);
  const lista = dados?.recorrentes ?? [];
  const nomeCat = (chave: string) => dados?.categorias.find((c) => c.chave === chave)?.nome ?? 'Categoria apagada';
  return (
    <div>
      <p className="text-sm text-slate-600">
        Contas que se repetem todo mês. No dia, o app avisa no Resumo e na Entrada para você confirmar o lançamento.
      </p>
      {lista.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {lista.map((r) => (
            <li key={r.id}>
              <button type="button" className="flex w-full items-center justify-between gap-2 px-3 py-3 text-left text-sm" onClick={() => setEditando(r)}>
                <span className="min-w-0">
                  <span className={`block truncate font-medium ${r.ativo ? '' : 'text-slate-400 line-through'}`}>{r.descricao}</span>
                  <span className="block text-xs text-slate-500">Todo dia {r.dia} · {nomeCat(r.categoriaChave)}{r.ativo ? '' : ' · pausado'}</span>
                </span>
                <span className="numeros shrink-0">{moeda(r.valorCentavos, prefs.ocultarValores)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Botao variante="secundario" className="mt-3 w-full" aoTocar={() => setEditando('novo')}>+ Novo recorrente</Botao>
      {editando && <FolhaRecorrente recorrente={editando === 'novo' ? null : editando} aoFechar={() => setEditando(null)} />}
    </div>
  );
}

function FolhaRecorrente({ recorrente, aoFechar }: { recorrente: Recorrente | null; aoFechar: () => void }) {
  const { dados, hoje, alterar } = useApp();
  const categorias = dados!.categorias;
  const tipos = useMemo(() => tiposDeFluxo(categorias), [categorias]);
  const [descricao, setDescricao] = useState(recorrente?.descricao ?? '');
  const [valor, setValor] = useState(recorrente ? centavosParaCampo(recorrente.valorCentavos) : '');
  const [categoria, setCategoria] = useState(recorrente?.categoriaChave ?? '');
  const [dia, setDia] = useState(String(recorrente?.dia ?? Number(hoje.slice(8, 10))));
  const [forma, setForma] = useState<FormaPagamento | ''>(recorrente?.formaPagamento ?? '');
  const [ativo, setAtivo] = useState(recorrente?.ativo ?? true);
  // Ao criar: avisa já neste mês (se o dia ainda não passou) ou só no próximo.
  const [esteMes, setEsteMes] = useState(Number(dia) >= Number(hoje.slice(8, 10)));
  const [erro, setErro] = useState('');
  const [confirmarApagar, setConfirmarApagar] = useState(false);

  const salvar = async () => {
    setErro('');
    try {
      const v = lerReaisDigitados(valor);
      const inicio = esteMes ? mesDe(hoje) : somarMeses(mesDe(hoje), 1);
      await alterar((d, agora) =>
        salvarRecorrente(d, {
          descricao,
          valorCentavos: v === undefined ? Number.NaN : Math.abs(v),
          categoriaChave: categoria,
          dia: Number(dia),
          formaPagamento: forma || null,
          ativo,
        }, agora, recorrente?.id, inicio),
      );
      aoFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui salvar.');
    }
  };

  return (
    <BottomSheet aberto titulo={recorrente ? 'Lançamento recorrente' : 'Novo recorrente'} aoFechar={aoFechar}
      rodape={<Botao className="w-full" aoTocar={salvar}>Salvar</Botao>}>
      <div className="space-y-3 text-sm">
        <label className="block">
          <span className="mb-1 block font-medium text-slate-600">Descrição (vira a observação)</span>
          <input className={campo} placeholder="ex.: Aluguel, Netflix, Salário" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block font-medium text-slate-600">Valor (R$)</span>
            <input inputMode="decimal" className={`${campo} numeros`} value={valor} onChange={(e) => setValor(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block font-medium text-slate-600">Todo dia</span>
            <input inputMode="numeric" className={`${campo} numeros`} value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, '').slice(0, 2))} />
          </label>
        </div>
        <label className="block">
          <span className="mb-1 block font-medium text-slate-600">Categoria</span>
          <select className={campo} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Escolha…</option>
            {tipos.map((t) => (
              <optgroup key={t.chave} label={t.nome}>
                {categorias.filter((c) => c.tipoChave === t.chave && (!c.arquivada || c.chave === categoria)).map((c) => <option key={c.chave} value={c.chave}>{c.nome}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <div>
          <p className="mb-1 font-medium text-slate-600">Forma de pagamento (opcional)</p>
          <div className="flex flex-wrap gap-2">
            {FORMAS_PAGAMENTO.map((fp) => <Chip key={fp} ativo={forma === fp} aoTocar={() => setForma(forma === fp ? '' : fp)}>{fp}</Chip>)}
          </div>
        </div>
        {recorrente ? (
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-5" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
            Ativo (desmarque para pausar os avisos)
          </label>
        ) : (
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-5" checked={esteMes} onChange={(e) => setEsteMes(e.target.checked)} />
            Avisar já neste mês (desmarque se este mês já foi lançado)
          </label>
        )}
        {erro && <p className="rounded-xl bg-red-50 p-3 text-gasto" role="alert">{erro}</p>}
        {recorrente && (
          <div className="border-t border-slate-200 pt-3">
            {confirmarApagar ? (
              <div className="flex gap-2">
                <Botao variante="secundario" className="flex-1" aoTocar={() => setConfirmarApagar(false)}>Cancelar</Botao>
                <Botao variante="perigo" className="flex-1" aoTocar={async () => { await alterar((d, agora) => apagarRecorrente(d, recorrente.id, agora)); aoFechar(); }}>Apagar</Botao>
              </div>
            ) : (
              <Botao variante="perigo" className="w-full" aoTocar={() => setConfirmarApagar(true)}>Apagar recorrente</Botao>
            )}
            <p className="mt-2 text-xs text-slate-500">Apagar não mexe nos lançamentos já feitos.</p>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

