// Tela Mais → Organizar: regras do extrato, categorias e contas do patrimônio.
// As regras de negócio ficam em src/data/organizar.ts; aqui só a tela.
import { useMemo, useState } from 'react';
import { tiposDeFluxo } from '../../data/edicao';
import {
  apagarCategoria, apagarConta, apagarRegra, arquivarCategoria, arquivarConta, mesesComSaldo,
  mudarTipoCategoria, renomearCategoria, renomearConta, salvarRegra, usoDasCategorias,
} from '../../data/organizar';
import type { Categoria, ContaPatrimonio } from '../../data/tipos';
import { useApp } from '../estado/AppEstado';
import { Botao } from './base';
import { BottomSheet } from './BottomSheet';

const campo = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3';

/** Lista de categorias agrupadas por tipo, para <select>. */
function OpcoesCategorias({ categorias, incluir }: { categorias: readonly Categoria[]; incluir?: string }) {
  return (
    <>
      {tiposDeFluxo(categorias).map((t) => (
        <optgroup key={t.chave} label={t.nome}>
          {categorias.filter((c) => c.tipoChave === t.chave && (!c.arquivada || c.chave === incluir)).map((c) => (
            <option key={c.chave} value={c.chave}>{c.nome}</option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

function useAcao() {
  const { alterar } = useApp();
  const [erro, setErro] = useState('');
  const fazer = async (fn: Parameters<typeof alterar>[0], depois?: () => void) => {
    setErro('');
    try {
      await alterar(fn);
      depois?.();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui salvar.');
    }
  };
  return { erro, fazer };
}

// ---------------------------------------------------------------------------
// Regras do extrato
// ---------------------------------------------------------------------------

export function GerenciarRegras() {
  const { dados } = useApp();
  const { erro, fazer } = useAcao();
  const [texto, setTexto] = useState('');
  const [categoria, setCategoria] = useState('');
  const regras = [...(dados!.regrasExtrato ?? [])].sort((a, b) => a.contem.localeCompare(b.contem, 'pt-BR'));
  const nome = (chave: string) => dados!.categorias.find((c) => c.chave === chave)?.nome ?? 'Categoria apagada';
  return (
    <div className="text-sm">
      <p className="text-slate-600">
        Ao importar um extrato, a linha cuja descrição <b>contém</b> o texto recebe a categoria da regra (antes do que o app
        aprendeu pelo histórico). Maiúsculas e acentos não importam. Se duas regras servem, vale a de texto mais longo
        ("uber eats" ganha de "uber").
      </p>
      <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
        <input className={campo} placeholder='Texto do extrato (ex.: "uber", "ifood")' aria-label="Texto que a descrição contém"
          value={texto} onChange={(e) => setTexto(e.target.value)} />
        <select className={campo} aria-label="Categoria da regra" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          <option value="">Categoria…</option>
          <OpcoesCategorias categorias={dados!.categorias} />
        </select>
        <Botao className="w-full" desativado={!texto.trim() || !categoria}
          aoTocar={() => fazer((d, agora) => salvarRegra(d, texto, categoria, agora), () => { setTexto(''); setCategoria(''); })}>
          Adicionar regra
        </Botao>
        {erro && <p className="text-gasto" role="alert">{erro}</p>}
      </div>
      {regras.length === 0 ? (
        <p className="mt-3 text-slate-500">Nenhuma regra ainda. Dica: na conferência do extrato, ao trocar uma categoria aparece "Sempre usar esta categoria".</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {regras.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0"><b>"{r.contem}"</b> → {nome(r.categoriaChave)}</span>
              <button type="button" className="min-h-9 shrink-0 px-2 text-gasto" aria-label={`Apagar regra ${r.contem}`}
                onClick={() => fazer((d, agora) => apagarRegra(d, r.id, agora))}>Apagar</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

export function GerenciarCategorias() {
  const { dados } = useApp();
  const [aberta, setAberta] = useState<Categoria | null>(null);
  const uso = useMemo(() => usoDasCategorias(dados!), [dados]);
  const tipos = tiposDeFluxo(dados!.categorias);
  return (
    <div className="text-sm">
      <p className="text-slate-600">
        Toque numa categoria para renomear, mudar de tipo, arquivar (some das listas, mas o histórico continua) ou apagar.
        Para criar uma nova, use "+ Criar categoria nova" no formulário de lançamento.
      </p>
      {tipos.map((t) => (
        <div key={t.chave} className="mt-3">
          <p className="text-[13px] font-semibold text-slate-600">{t.nome} <span className="font-normal text-slate-500">· {t.classificacao}</span></p>
          <ul className="mt-1 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {dados!.categorias.filter((c) => c.tipoChave === t.chave).map((c) => (
              <li key={c.chave}>
                <button type="button" className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left" onClick={() => setAberta(c)}>
                  <span className={c.arquivada ? 'text-slate-400' : ''}>{c.nome}{c.arquivada && ' (arquivada)'}</span>
                  <span className="text-xs text-slate-500">{uso.get(c.chave) ?? 0}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {aberta && <FolhaCategoria categoria={aberta} usados={uso.get(aberta.chave) ?? 0} aoFechar={() => setAberta(null)} />}
    </div>
  );
}

function FolhaCategoria({ categoria, usados, aoFechar }: { categoria: Categoria; usados: number; aoFechar: () => void }) {
  const { dados } = useApp();
  const { erro, fazer } = useAcao();
  const [nome, setNome] = useState(categoria.nome);
  const [tipo, setTipo] = useState(categoria.tipoChave);
  const [apagando, setApagando] = useState(false);
  const [destino, setDestino] = useState('');
  const tipos = tiposDeFluxo(dados!.categorias);
  const mudouNome = nome.trim() !== categoria.nome;
  const mudouTipo = tipo !== categoria.tipoChave;

  const salvar = () =>
    fazer((d, agora) => {
      let x = d;
      let chave = categoria.chave;
      if (mudouTipo) x = mudarTipoCategoria(x, chave, tipo, agora);
      if (mudouNome) {
        x = renomearCategoria(x, chave, nome, agora);
        chave = x.categorias.find((c) => c.nome === nome.trim())?.chave ?? chave;
      }
      return x;
    }, aoFechar);

  return (
    <BottomSheet aberto titulo="Categoria" aoFechar={aoFechar}
      rodape={<Botao className="w-full" desativado={!mudouNome && !mudouTipo} aoTocar={salvar}>Salvar</Botao>}>
      <div className="space-y-3 text-sm">
        <label className="block">
          <span className="mb-1 block font-medium text-slate-600">Nome</span>
          <input className={campo} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium text-slate-600">Tipo de fluxo</span>
          <select className={campo} value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {tipos.map((t) => <option key={t.chave} value={t.chave}>{t.nome} ({t.classificacao})</option>)}
          </select>
        </label>
        <p className="text-xs text-slate-500">
          {usados} lançamento(s) usam esta categoria. Renomear muda todos eles. Se você reimportar a planilha antiga, o nome
          antigo volta como categoria vazia (é só arquivar ou apagar).
        </p>
        {erro && <p className="rounded-xl bg-red-50 p-3 text-gasto" role="alert">{erro}</p>}
        <div className="space-y-2 border-t border-slate-200 pt-3">
          <Botao variante="secundario" className="w-full"
            aoTocar={() => fazer((d, agora) => arquivarCategoria(d, categoria.chave, !categoria.arquivada, agora), aoFechar)}>
            {categoria.arquivada ? 'Desarquivar (voltar às listas)' : 'Arquivar (sumir das listas)'}
          </Botao>
          {apagando ? (
            <div className="space-y-2 rounded-xl bg-red-50 p-3">
              {usados > 0 && (
                <select className={campo} aria-label="Mover os lançamentos para" value={destino} onChange={(e) => setDestino(e.target.value)}>
                  <option value="">Mover os {usados} lançamento(s) para…</option>
                  <OpcoesCategorias categorias={dados!.categorias.filter((c) => c.chave !== categoria.chave)} />
                </select>
              )}
              <div className="flex gap-2">
                <Botao variante="secundario" className="flex-1" aoTocar={() => setApagando(false)}>Cancelar</Botao>
                <Botao variante="perigo" className="flex-1" desativado={usados > 0 && !destino}
                  aoTocar={() => fazer((d, agora) => apagarCategoria(d, categoria.chave, agora, destino || undefined), aoFechar)}>
                  Apagar
                </Botao>
              </div>
            </div>
          ) : (
            <Botao variante="perigo" className="w-full" aoTocar={() => setApagando(true)}>Apagar categoria</Botao>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

// ---------------------------------------------------------------------------
// Contas do patrimônio
// ---------------------------------------------------------------------------

export function GerenciarContas() {
  const { dados } = useApp();
  const [aberta, setAberta] = useState<ContaPatrimonio | null>(null);
  const contas = dados!.contas;
  return (
    <div className="text-sm">
      <p className="text-slate-600">
        Toque numa conta para renomear, arquivar (conta encerrada: some do formulário de saldos, mas os meses antigos ficam)
        ou apagar. Para criar, use "+ Adicionar conta" no formulário de saldos do Patrimônio.
      </p>
      {contas.length === 0 ? (
        <p className="mt-3 text-slate-500">Nenhuma conta ainda.</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {contas.map((c) => (
            <li key={c.chave}>
              <button type="button" className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left" onClick={() => setAberta(c)}>
                <span className={c.arquivada ? 'text-slate-400' : ''}>{c.nome}{c.arquivada && ' (arquivada)'}</span>
                <span className="text-xs text-slate-500">{c.moeda === 'USD' ? 'US$' : 'R$'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {aberta && <FolhaConta conta={aberta} aoFechar={() => setAberta(null)} />}
    </div>
  );
}

function FolhaConta({ conta, aoFechar }: { conta: ContaPatrimonio; aoFechar: () => void }) {
  const { dados } = useApp();
  const { erro, fazer } = useAcao();
  const [nome, setNome] = useState(conta.nome);
  const [apagando, setApagando] = useState(false);
  const meses = mesesComSaldo(dados!, conta.chave);
  return (
    <BottomSheet aberto titulo="Conta" aoFechar={aoFechar}
      rodape={<Botao className="w-full" desativado={nome.trim() === conta.nome}
        aoTocar={() => fazer((d, agora) => renomearConta(d, conta.chave, nome, agora), aoFechar)}>Salvar nome</Botao>}>
      <div className="space-y-3 text-sm">
        <label className="block">
          <span className="mb-1 block font-medium text-slate-600">Nome</span>
          <input className={campo} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <p className="text-xs text-slate-500">Saldo lançado em {meses} mês(es). Renomear leva os saldos junto.</p>
        {erro && <p className="rounded-xl bg-red-50 p-3 text-gasto" role="alert">{erro}</p>}
        <div className="space-y-2 border-t border-slate-200 pt-3">
          <Botao variante="secundario" className="w-full"
            aoTocar={() => fazer((d, agora) => arquivarConta(d, conta.chave, !conta.arquivada, agora), aoFechar)}>
            {conta.arquivada ? 'Desarquivar (voltar ao formulário)' : 'Arquivar (conta encerrada)'}
          </Botao>
          {meses === 0 && (apagando ? (
            <div className="flex gap-2">
              <Botao variante="secundario" className="flex-1" aoTocar={() => setApagando(false)}>Cancelar</Botao>
              <Botao variante="perigo" className="flex-1" aoTocar={() => fazer((d, agora) => apagarConta(d, conta.chave, agora), aoFechar)}>Apagar</Botao>
            </div>
          ) : (
            <Botao variante="perigo" className="w-full" aoTocar={() => setApagando(true)}>Apagar conta</Botao>
          ))}
          {meses > 0 && <p className="text-xs text-slate-500">Contas com saldo lançado não podem ser apagadas (mudaria o patrimônio desses meses): arquive.</p>}
        </div>
      </div>
    </BottomSheet>
  );
}
