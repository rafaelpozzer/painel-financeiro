// Folha para lançar (ou corrigir) os saldos de um mês, como uma linha da aba
// Patrimônio: saldo de cada conta no fim do mês e a cotação do dólar.
// A riqueza segue a regra da planilha (src/data/normalizar.ts → calcularRiqueza).
import { useEffect, useMemo, useState } from 'react';
import { saldosSugeridos } from '../../data/edicao';
import { calcularRiqueza } from '../../data/normalizar';
import type { Chave } from '../../data/tipos';
import { somarMeses } from '../../data/datas';
import { rotuloMesCurto } from '../../metrics/periodo';
import { useApp } from '../estado/AppEstado';
import { lerReaisDigitados, moeda } from '../formato';
import { Botao } from './base';
import { BottomSheet } from './BottomSheet';

/** Centavos → texto para o campo; null → vazio. */
function paraCampo(centavos: number | null | undefined): string {
  return centavos === null || centavos === undefined ? '' : (centavos / 100).toFixed(2).replace('.', ',');
}

/** "5,43" → 5.43 (cotação com mais casas que dinheiro). Vazio → null. */
function lerCotacao(texto: string): number | null | undefined {
  const t = texto.replace(/R\$|\s/g, '').replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

export function FormPatrimonio({ aberto, aoFechar, mesInicial }: { aberto: boolean; aoFechar: () => void; mesInicial: string }) {
  const { dados, prefs, salvarPatrimonio, apagarPatrimonio } = useApp();
  const [mes, setMes] = useState(mesInicial);
  // Contas arquivadas (encerradas) só aparecem nos meses em que têm saldo
  // (senão salvar o mês de novo apagaria esse saldo); nos outros ficam vazias.
  const contas = useMemo(() => {
    const snap = dados?.patrimonio.find((p) => p.mes === mes);
    return (dados?.contas ?? []).filter((c) => !c.arquivada || (snap?.saldosCentavos[c.chave] ?? null) !== null);
  }, [dados, mes]);
  const temDolar = contas.some((c) => c.moeda === 'USD');
  const [valores, setValores] = useState<Record<Chave, string>>({});
  const [cotacao, setCotacao] = useState('');
  const [existe, setExiste] = useState(false);
  const [veioDoAnterior, setVeioDoAnterior] = useState(false);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [confirmarApagar, setConfirmarApagar] = useState(false);

  useEffect(() => {
    if (aberto) setMes(mesInicial);
  }, [aberto, mesInicial]);

  // Ao trocar de mês: carrega os saldos dele ou, se ainda não tem, os do último mês.
  useEffect(() => {
    if (!aberto || !dados || !/^\d{4}-\d{2}$/.test(mes)) return;
    const s = saldosSugeridos(dados, mes);
    setValores(Object.fromEntries(dados.contas.map((c) => [c.chave, paraCampo(s.saldos[c.chave])])));
    setCotacao(s.cotacao === null ? '' : String(s.cotacao).replace('.', ','));
    setExiste(s.existe);
    setVeioDoAnterior(Object.values(s.saldos).some((v) => v !== null && v !== undefined));
    setErro('');
    setConfirmarApagar(false);
    // Só quando muda o mês ou abre (não a cada gravação): por isso "dados" fica de fora.
  }, [aberto, mes]);

  // Converte o que foi digitado; guarda o nome das contas com valor inválido.
  const lido = useMemo(() => {
    const saldos: Record<Chave, number | null> = {};
    const invalidos: string[] = [];
    for (const c of contas) {
      const v = lerReaisDigitados(valores[c.chave] ?? '');
      if (v === undefined && (valores[c.chave] ?? '').trim() !== '') invalidos.push(c.nome);
      saldos[c.chave] = v ?? null;
    }
    return { saldos, invalidos, cot: lerCotacao(cotacao) };
  }, [contas, valores, cotacao]);
  const riqueza = calcularRiqueza(contas, lido.saldos, lido.cot ?? null);
  // Saldos do mês anterior, mostrados ao lado de cada campo para conferir
  // (um zero a mais ou a menos salta aos olhos).
  const anterior = useMemo(
    () => (dados && /^\d{4}-\d{2}$/.test(mes) ? saldosSugeridos(dados, somarMeses(mes, -1)) : null),
    [dados, mes],
  );

  const apagar = async () => {
    setSalvando(true);
    try {
      await apagarPatrimonio(mes);
      aoFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui apagar.');
    } finally {
      setSalvando(false);
    }
  };

  const salvar = async () => {
    if (!/^\d{4}-\d{2}$/.test(mes)) return setErro('Escolha o mês.');
    if (lido.invalidos.length) return setErro(`Valor inválido em: ${lido.invalidos.join(', ')}.`);
    if (lido.cot === undefined || (lido.cot !== null && lido.cot <= 0)) return setErro('Cotação do dólar inválida (ex.: 5,43).');
    const usd = contas.some((c) => c.moeda === 'USD' && (lido.saldos[c.chave] ?? 0) !== 0);
    if (usd && lido.cot === null) return setErro('Informe a cotação do dólar para converter o saldo no exterior.');
    setSalvando(true);
    try {
      await salvarPatrimonio(mes, lido.saldos, lido.cot);
      aoFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui salvar.');
    } finally {
      setSalvando(false);
    }
  };

  const campo = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3';

  return (
    <BottomSheet aberto={aberto} titulo="Saldos do mês" aoFechar={aoFechar}
      rodape={contas.length ? <Botao className="w-full" desativado={salvando} aoTocar={salvar}>{salvando ? 'Salvando…' : 'Salvar saldos'}</Botao> : undefined}>
      {contas.length === 0 ? (
        <div className="text-sm">
          <p className="text-slate-600">
            {dados?.contas.length ? 'Todas as contas estão arquivadas (Mais → Contas do patrimônio). ' : 'Ainda não há contas. '}Cadastre onde você guarda dinheiro (ex.: conta do banco, poupança, corretora, dinheiro
            em casa) e depois informe o saldo de cada uma no fim do mês.
          </p>
          <NovaConta />
        </div>
      ) : (
        <div className="space-y-4 text-sm">
          <div>
            <label htmlFor="pat-mes" className="mb-1 block font-medium text-slate-600">Mês</label>
            <input id="pat-mes" type="month" className={campo} value={mes} onChange={(e) => setMes(e.target.value)} />
            <p className="mt-1 text-xs text-slate-500">
              {existe
                ? `Corrigindo os saldos de ${rotuloMesCurto(mes)}.`
                : veioDoAnterior
                  ? 'Mês ainda sem saldos: os campos vieram do último mês preenchido. Ajuste o que mudou.'
                  : 'Mês ainda sem saldos.'}
            </p>
          </div>

          <p className="text-slate-500">Saldo de cada conta no fim do mês (deixe vazio se não tiver).</p>
          {contas.map((c) => {
            const v = lido.saldos[c.chave];
            const antes = anterior?.existe ? anterior.saldos[c.chave] : undefined;
            const fmt = (n: number) => (c.moeda === 'USD' ? `US$ ${(n / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : moeda(n, prefs.ocultarValores));
            return (
              <div key={c.chave}>
                <div className="flex items-center gap-3">
                  <label htmlFor={`pat-${c.chave}`} className="w-32 shrink-0 font-medium">
                    {c.nome}<span className="block text-xs font-normal text-slate-500">{c.moeda === 'USD' ? 'em US$' : 'em R$'}</span>
                  </label>
                  <input id={`pat-${c.chave}`} inputMode="decimal" autoComplete="off" placeholder="0,00" className={`${campo} numeros`}
                    value={valores[c.chave] ?? ''} onChange={(e) => setValores({ ...valores, [c.chave]: e.target.value })} />
                </div>
                <p className="numeros mt-0.5 pl-35 text-xs text-slate-500">
                  {v !== null && v !== undefined && <>= {fmt(v)}</>}
                  {antes !== null && antes !== undefined && <> · mês anterior {fmt(antes)}</>}
                </p>
              </div>
            );
          })}
          {temDolar && (
            <div className="flex items-center gap-3">
              <label htmlFor="pat-cotacao" className="w-32 shrink-0 font-medium">
                Cotação US$<span className="block text-xs font-normal text-slate-500">R$ por dólar</span>
              </label>
              <input id="pat-cotacao" inputMode="decimal" autoComplete="off" placeholder="ex.: 5,43" className={`${campo} numeros`}
                value={cotacao} onChange={(e) => setCotacao(e.target.value)} />
            </div>
          )}

          <NovaConta />

          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">Riqueza do mês</p>
            <p className="numeros text-xl font-semibold">{riqueza === null ? 'sem dado (contas em R$ zeradas)' : moeda(riqueza, prefs.ocultarValores)}</p>
          </div>

          {erro && <p className="rounded-xl border border-red-300 bg-red-50 p-3 text-gasto" role="alert">{erro}</p>}

          {existe && (
            <div className="border-t border-slate-200 pt-4">
              {confirmarApagar ? (
                <div className="space-y-2">
                  <p className="text-slate-600">Apagar os saldos de {rotuloMesCurto(mes)}? O mês fica sem dado.</p>
                  <div className="flex gap-2">
                    <Botao variante="secundario" className="flex-1" aoTocar={() => setConfirmarApagar(false)}>Cancelar</Botao>
                    <Botao variante="perigo" className="flex-1" desativado={salvando} aoTocar={apagar}>Apagar</Botao>
                  </div>
                </div>
              ) : (
                <Botao variante="perigo" className="w-full" aoTocar={() => setConfirmarApagar(true)}>Apagar saldos deste mês</Botao>
              )}
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

/** Cadastro de uma conta nova (aparece no fim da lista de contas). */
function NovaConta() {
  const { criarConta } = useApp();
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState('');
  const [moedaConta, setMoedaConta] = useState<'BRL' | 'USD'>('BRL');
  const [erro, setErro] = useState<string | null>(null);
  if (!aberto) {
    return (
      <button type="button" className="mt-3 min-h-11 w-full rounded-xl border border-dashed border-slate-300 text-sm font-medium text-marca" onClick={() => setAberto(true)}>
        + Adicionar conta
      </button>
    );
  }
  const salvar = async () => {
    setErro(null);
    try {
      await criarConta(nome, moedaConta);
      setNome('');
      setAberto(false);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui criar a conta.');
    }
  };
  return (
    <div className="mt-3 space-y-2 rounded-xl border border-slate-200 p-3 text-sm">
      <label className="block">
        <span className="mb-1 block font-medium text-slate-600">Nome da conta</span>
        <input className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3" autoFocus placeholder="ex.: Nubank, Poupança, Corretora"
          value={nome} onChange={(e) => setNome(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void salvar(); } }} />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" className="size-4" checked={moedaConta === 'USD'} onChange={(e) => setMoedaConta(e.target.checked ? 'USD' : 'BRL')} />
        Saldo em dólar (US$)
      </label>
      {erro && <p className="text-gasto" role="alert">{erro}</p>}
      <div className="flex gap-2">
        <Botao variante="secundario" className="flex-1" aoTocar={() => setAberto(false)}>Cancelar</Botao>
        <Botao className="flex-1" aoTocar={salvar}>Criar conta</Botao>
      </div>
    </div>
  );
}
