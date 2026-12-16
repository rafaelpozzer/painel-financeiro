// Metas de objetivo (tela Patrimônio): "Reserva de emergência: 4 de 6 meses".
// O progresso vem do saldo das contas escolhidas no último mês lançado.
// Contas em src/metrics/metas.ts; gravação em src/data/organizar.ts.
import { useMemo, useState } from 'react';
import { apagarMeta, salvarMeta } from '../../data/organizar';
import type { Meta } from '../../data/tipos';
import { progressoMetas, type ProgressoMeta } from '../../metrics/metas';
import { rotuloMesCurto } from '../../metrics/periodo';
import { useApp } from '../estado/AppEstado';
import { centavosParaCampo, lerReaisDigitados, moeda, percentual } from '../formato';
import { Botao, Cartao, Chip, TituloSecao } from './base';
import { BottomSheet } from './BottomSheet';

const campo = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3';

export function CartaoMetas() {
  const { base, dados, hoje, prefs } = useApp();
  const [editando, setEditando] = useState<Meta | 'nova' | null>(null);
  const lista = useMemo(() => progressoMetas(base!, dados!.metas, hoje), [base, dados, hoje]);
  const oc = prefs.ocultarValores;
  return (
    <Cartao rotulo="Metas">
      <TituloSecao acao={<button type="button" className="text-sm font-medium text-marca" onClick={() => setEditando('nova')}>+ Nova meta</button>}>
        Metas
      </TituloSecao>
      {lista.length === 0 ? (
        <p className="text-sm text-slate-600">
          Crie um objetivo, como uma reserva de emergência de 6 meses de gastos ou R$ 30.000 para trocar de carro, e veja quanto
          já juntou nas contas que você escolher.
        </p>
      ) : (
        <ul className="space-y-4">
          {lista.map((p) => <ItemMeta key={p.meta.id} p={p} oc={oc} aoTocar={() => setEditando(p.meta)} />)}
        </ul>
      )}
      {editando && <FolhaMeta meta={editando === 'nova' ? null : editando} aoFechar={() => setEditando(null)} />}
    </Cartao>
  );
}

function ItemMeta({ p, oc, aoTocar }: { p: ProgressoMeta; oc: boolean; aoTocar: () => void }) {
  const fracao = p.fracao ?? 0;
  const atingida = p.fracao !== null && p.fracao >= 1;
  const meses = p.meta.alvo.tipo === 'meses' && p.gastoMedio ? p.saldo / p.gastoMedio : null;
  return (
    <li>
      <button type="button" className="w-full text-left" onClick={aoTocar}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-medium">{p.meta.nome}</span>
          <span className="numeros text-sm font-semibold">{p.fracao === null ? '—' : percentual(Math.min(p.fracao, 9.99), 0)}</span>
        </div>
        <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(fracao, 1) * 100)}>
          <div className={`h-full rounded-full ${atingida ? 'bg-receita' : 'bg-marca'}`} style={{ width: `${Math.min(fracao, 1) * 100}%` }} />
        </div>
        <p className="mt-1 text-xs text-slate-600">
          {p.mes === null
            ? 'Ainda sem saldo lançado nas contas.'
            : p.alvo === null
              ? 'Alvo em meses de gasto: precisa de pelo menos um mês fechado com lançamentos.'
              : <>
                  {moeda(p.saldo, oc)} de {moeda(p.alvo, oc)}
                  {meses !== null && p.meta.alvo.tipo === 'meses' && ` · ${meses.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} de ${p.meta.alvo.meses} meses`}
                  {atingida ? ' · meta atingida! 🎉' : ` · faltam ${moeda(p.falta ?? 0, oc)}`}
                </>}
          {p.mes && <span className="text-slate-400"> (saldo de {rotuloMesCurto(p.mes)})</span>}
        </p>
      </button>
    </li>
  );
}

function FolhaMeta({ meta, aoFechar }: { meta: Meta | null; aoFechar: () => void }) {
  const { dados, alterar } = useApp();
  const contas = dados!.contas.filter((c) => !c.arquivada || meta?.contas.includes(c.chave));
  const [nome, setNome] = useState(meta?.nome ?? '');
  const [tipo, setTipo] = useState<'valor' | 'meses'>(meta?.alvo.tipo ?? 'meses');
  const [valor, setValor] = useState(meta?.alvo.tipo === 'valor' ? centavosParaCampo(meta.alvo.centavos) : '');
  const [meses, setMeses] = useState(meta?.alvo.tipo === 'meses' ? String(meta.alvo.meses) : '6');
  const [escolhidas, setEscolhidas] = useState<string[]>(meta?.contas ?? []);
  const [erro, setErro] = useState('');
  const [confirmarApagar, setConfirmarApagar] = useState(false);

  const salvar = async () => {
    setErro('');
    try {
      const alvo: Meta['alvo'] = tipo === 'valor'
        ? { tipo: 'valor', centavos: lerReaisDigitados(valor) ?? Number.NaN }
        : { tipo: 'meses', meses: Number(meses.replace(',', '.')) };
      await alterar((d, agora) => salvarMeta(d, { nome, contas: escolhidas, alvo }, agora, meta?.id));
      aoFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui salvar.');
    }
  };

  return (
    <BottomSheet aberto titulo={meta ? 'Meta' : 'Nova meta'} aoFechar={aoFechar} rodape={<Botao className="w-full" aoTocar={salvar}>Salvar meta</Botao>}>
      <div className="space-y-3 text-sm">
        <label className="block">
          <span className="mb-1 block font-medium text-slate-600">Nome</span>
          <input className={campo} placeholder="ex.: Reserva de emergência, Carro novo" value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <div>
          <p className="mb-1 font-medium text-slate-600">Alvo</p>
          <div className="flex gap-2">
            <Chip ativo={tipo === 'meses'} aoTocar={() => setTipo('meses')}>Meses de gasto</Chip>
            <Chip ativo={tipo === 'valor'} aoTocar={() => setTipo('valor')}>Valor fixo</Chip>
          </div>
          {tipo === 'meses' ? (
            <div className="mt-2 flex items-center gap-2">
              <input inputMode="decimal" aria-label="Quantos meses" className={`${campo} numeros w-24`} value={meses} onChange={(e) => setMeses(e.target.value)} />
              <span className="text-slate-600">meses do seu gasto médio (últimos 12 meses)</span>
            </div>
          ) : (
            <input inputMode="decimal" aria-label="Valor da meta" placeholder="ex.: 30.000,00" className={`${campo} numeros mt-2`} value={valor} onChange={(e) => setValor(e.target.value)} />
          )}
        </div>
        <div>
          <p className="mb-1 font-medium text-slate-600">Contas que contam para a meta</p>
          {contas.length === 0 ? (
            <p className="text-slate-500">Cadastre as contas no Patrimônio primeiro (formulário de saldos → + Adicionar conta).</p>
          ) : (
            <div className="space-y-1">
              {contas.map((c) => (
                <label key={c.chave} className="flex min-h-9 items-center gap-2">
                  <input type="checkbox" className="size-5" checked={escolhidas.includes(c.chave)}
                    onChange={(e) => setEscolhidas((l) => (e.target.checked ? [...l, c.chave] : l.filter((x) => x !== c.chave)))} />
                  {c.nome}{c.moeda === 'USD' && ' (US$)'}
                </label>
              ))}
            </div>
          )}
        </div>
        {erro && <p className="rounded-xl bg-red-50 p-3 text-gasto" role="alert">{erro}</p>}
        {meta && (
          <div className="border-t border-slate-200 pt-3">
            {confirmarApagar ? (
              <div className="flex gap-2">
                <Botao variante="secundario" className="flex-1" aoTocar={() => setConfirmarApagar(false)}>Cancelar</Botao>
                <Botao variante="perigo" className="flex-1" aoTocar={async () => { await alterar((d, agora) => apagarMeta(d, meta.id, agora)); aoFechar(); }}>Apagar</Botao>
              </div>
            ) : (
              <Botao variante="perigo" className="w-full" aoTocar={() => setConfirmarApagar(true)}>Apagar meta</Botao>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
