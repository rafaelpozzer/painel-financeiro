// Botão "Importar extrato" e a folha para CONFERIR as linhas antes de lançar.
//
// Fluxo: escolhe o arquivo (OFX, CSV, PDF ou planilha do banco) → o app lê no
// próprio aparelho → mostra cada linha com a categoria sugerida (pelo que você
// já lançou antes com a mesma descrição) → você ajusta e toca "Adicionar".
// Linhas que parecem já lançadas e o pagamento de fatura vêm desmarcados.
// Toda a lógica fica em src/data/extrato; aqui só a tela.
import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { tiposDeFluxo } from '../../data/edicao';
import { chaveDescricao, itensParaLancamentos, prepararConferencia, type ItemConferencia } from '../../data/extrato/conciliar';
import { salvarRegra } from '../../data/organizar';
import type { ExtratoLido } from '../../data/extrato/tipos';
import { useApp } from '../estado/AppEstado';
import { dataBr, moeda } from '../formato';
import { Botao } from './base';
import { BottomSheet } from './BottomSheet';
import { IconeAlerta, IconeUpload } from './Icones';

const ACEITA = '.ofx,.qfx,.csv,.txt,.pdf,.xlsx,.xls,application/pdf,text/csv,application/x-ofx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Item na tela: o da conferência + se você mudou a categoria à mão. */
type Item = ItemConferencia & { manual?: boolean; descricao: string };

// O estado da leitura fica FORA dos botões: a folha de conferência continua
// aberta mesmo que o botão que a abriu suma da tela (ex.: o Resumo deixa de
// estar vazio depois de adicionar). As folhas ficam em <FolhasExtrato />,
// montado uma vez no App.
interface EstadoExtrato {
  lendo: boolean;
  erro: string | null;
  aberto: { nome: string; extrato: ExtratoLido } | null;
  /** PDF com senha: guarda o arquivo até você digitar a senha. */
  pedirSenha: { arquivo: File; errada: boolean } | null;
}
let estado: EstadoExtrato = { lendo: false, erro: null, aberto: null, pedirSenha: null };
const ouvintes = new Set<() => void>();
function definir(p: Partial<EstadoExtrato>) {
  estado = { ...estado, ...p };
  ouvintes.forEach((f) => f());
}
function useEstadoExtrato(): EstadoExtrato {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => estado,
  );
}

async function lerArquivo(arquivo: File, hoje: string, senha?: string) {
  definir({ lendo: true, erro: null });
  try {
    const { lerExtrato } = await import('../../data/extrato/lerExtrato');
    const extrato = await lerExtrato(new Uint8Array(await arquivo.arrayBuffer()), arquivo.name, hoje, senha);
    definir({ pedirSenha: null });
    if (extrato.linhas.length === 0) {
      definir({ erro: extrato.avisos[0] ?? 'Não encontrei transações neste arquivo.' });
      return;
    }
    definir({ aberto: { nome: arquivo.name, extrato } });
  } catch (e) {
    if (e instanceof Error && e.name === 'ErroSenhaPdf') {
      definir({ pedirSenha: { arquivo, errada: !!senha } });
      return;
    }
    console.error(e);
    definir({ erro: 'Não consegui ler este arquivo. Tente o OFX ou o CSV do banco.' });
  } finally {
    definir({ lendo: false });
  }
}

export function BotaoImportarExtrato({ className = '', variante = 'secundario' as 'primario' | 'secundario' }) {
  const { base, hoje } = useApp();
  const { lendo, erro } = useEstadoExtrato();
  const input = useRef<HTMLInputElement>(null);
  if (!base) return null;
  return (
    <>
      <input
        ref={input}
        type="file"
        className="hidden"
        accept={ACEITA}
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = '';
          if (arquivo) void lerArquivo(arquivo, hoje);
        }}
      />
      <Botao variante={variante} className={className} aoTocar={() => input.current?.click()} desativado={lendo}>
        <IconeUpload width={18} height={18} />
        {lendo ? 'Lendo extrato…' : 'Importar extrato'}
      </Botao>
      {erro && (
        <p className="mt-2 flex gap-2 rounded-xl bg-red-50 p-3 text-left text-sm text-gasto" role="alert">
          <IconeAlerta width={18} height={18} className="shrink-0" /> {erro}
        </p>
      )}
    </>
  );
}

/** As folhas do extrato (senha do PDF e conferência). Montado uma vez no App. */
export function FolhasExtrato() {
  const { hoje, base } = useApp();
  const { lendo, aberto, pedirSenha } = useEstadoExtrato();
  if (!base) return null;
  return (
    <>
      {pedirSenha && (
        <FolhaSenha
          errada={pedirSenha.errada}
          lendo={lendo}
          aoAbrir={(senha) => void lerArquivo(pedirSenha.arquivo, hoje, senha)}
          aoFechar={() => definir({ pedirSenha: null })}
        />
      )}
      {aberto && <FolhaConferencia key={aberto.nome + aberto.extrato.linhas.length} nome={aberto.nome} extrato={aberto.extrato} aoFechar={() => definir({ aberto: null })} />}
    </>
  );
}

function FolhaSenha({ errada, lendo, aoAbrir, aoFechar }: { errada: boolean; lendo: boolean; aoAbrir: (s: string) => void; aoFechar: () => void }) {
  const [senha, setSenha] = useState('');
  return (
    <BottomSheet aberto titulo="PDF com senha" aoFechar={aoFechar}
      rodape={<Botao className="w-full" desativado={!senha || lendo} aoTocar={() => aoAbrir(senha)}>{lendo ? 'Abrindo…' : 'Abrir PDF'}</Botao>}>
      <form onSubmit={(e) => { e.preventDefault(); if (senha) aoAbrir(senha); }}>
        <p className="text-sm text-slate-600">
          Muitos bancos protegem o extrato com uma senha (geralmente parte do CPF). Ela é usada só para abrir o arquivo
          aqui no aparelho e não fica guardada.
        </p>
        <input type="password" autoFocus className="mt-3 min-h-11 w-full rounded-xl border border-slate-300 px-3" aria-label="Senha do PDF"
          value={senha} onChange={(e) => setSenha(e.target.value)} />
        {errada && <p className="mt-2 text-sm text-gasto">Senha incorreta. Tente de novo.</p>}
        <button type="submit" className="sr-only">Abrir</button>
      </form>
    </BottomSheet>
  );
}

function FolhaConferencia({ nome, extrato, aoFechar }: { nome: string; extrato: ExtratoLido; aoFechar: () => void }) {
  const { base, dados, prefs, adicionarLancamentos, removerLancamentos, alterar } = useApp();
  const categorias = base!.categorias;
  const tipos = useMemo(() => tiposDeFluxo(categorias), [categorias]);
  // Regras criadas nesta conferência ("sempre usar"), para mostrar o aviso.
  const [regrasCriadas, setRegrasCriadas] = useState<string[]>([]);
  const [invertido, setInvertido] = useState(false);
  const preparar = (inverter: boolean): Item[] =>
    prepararConferencia(
      extrato.linhas.map((l) => (inverter ? { ...l, valorCentavos: -l.valorCentavos } : l)),
      categorias,
      dados!.lancamentos, // inclui parcelas futuras (para achar repetidas)
      dados!.regrasExtrato,
    ).map((i) => ({ ...i, descricao: i.linha.descricao }));
  const [itens, setItens] = useState<Item[]>(() => preparar(false));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [feito, setFeito] = useState<{ ids: string[]; desfeito: boolean } | null>(null);

  const marcados = itens.filter((i) => i.marcada);
  const entradas = marcados.filter((i) => i.linha.valorCentavos > 0).reduce((s, i) => s + i.linha.valorCentavos, 0);
  const saidas = marcados.filter((i) => i.linha.valorCentavos < 0).reduce((s, i) => s - i.linha.valorCentavos, 0);
  const ocultar = prefs.ocultarValores;

  const mudar = (indice: number, mudanca: Partial<Item>) => setItens((lista) => lista.map((i, j) => (j === indice ? { ...i, ...mudanca } : i)));

  /** Trocar a categoria de uma linha troca também as linhas iguais que você ainda não mexeu. */
  const mudarCategoria = (indice: number, categoriaChave: string) => {
    setItens((lista) => {
      const alvo = lista[indice]!;
      const chave = chaveDescricao(alvo.linha.descricao);
      const entrada = alvo.linha.valorCentavos > 0;
      return lista.map((i, j) => {
        if (j === indice) return { ...i, categoriaChave, manual: true };
        const igual = !i.manual && i.sugestao !== 'fatura' && chaveDescricao(i.linha.descricao) === chave && i.linha.valorCentavos > 0 === entrada;
        return igual ? { ...i, categoriaChave } : i;
      });
    });
  };

  const adicionar = async () => {
    setErro(null);
    setSalvando(true);
    try {
      // Fatura de cartão: os lançamentos ficam com a forma de pagamento "Crédito".
      const lista = itensParaLancamentos(
        itens.map((i) => ({ ...i, linha: { ...i.linha, descricao: i.descricao } })),
        categorias,
        extrato.ehCartao ? 'Crédito' : undefined,
      );
      const ids = await adicionarLancamentos(lista);
      setFeito({ ids, desfeito: false });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui adicionar.');
    } finally {
      setSalvando(false);
    }
  };

  if (feito) {
    return (
      <BottomSheet aberto titulo="Extrato importado" aoFechar={aoFechar}
        rodape={<Botao className="w-full" aoTocar={aoFechar}>Pronto</Botao>}>
        {feito.desfeito ? (
          <p>Desfeito: os lançamentos do extrato foram removidos.</p>
        ) : (
          <>
            <p className="text-lg font-semibold">{feito.ids.length} lançamento(s) adicionados.</p>
            <p className="mt-2 text-sm text-slate-600">
              Eles já contam no Resumo, Orçamento e Análise. Para mudar a categoria ou a observação de algum, toque nele na
              lista da Entrada e use "Corrigir ou apagar".
            </p>
            <Botao variante="secundario" className="mt-4 w-full" aoTocar={async () => {
              await removerLancamentos(feito.ids);
              setFeito({ ...feito, desfeito: true });
            }}>
              Desfazer esta importação
            </Botao>
          </>
        )}
      </BottomSheet>
    );
  }

  return (
    <BottomSheet aberto titulo="Conferir extrato" aoFechar={aoFechar}
      rodape={
        <div>
          {erro && <p className="mb-2 text-sm text-gasto" role="alert">{erro}</p>}
          <p className="mb-2 text-center text-xs text-slate-500">
            Entram {moeda(entradas, ocultar)} · saem {moeda(saidas, ocultar)}
          </p>
          <Botao className="w-full" desativado={!marcados.length || salvando} aoTocar={adicionar}>
            {salvando ? 'Adicionando…' : `Adicionar ${marcados.length} lançamento(s)`}
          </Botao>
        </div>
      }>
      <p className="text-sm text-slate-600">
        <b>{nome}</b> ({extrato.formato}) · {itens.length} linha(s){extrato.ehCartao ? ' · fatura de cartão' : ''}
      </p>
      {extrato.avisos.map((a) => (
        <p key={a} className="mt-2 flex gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
          <IconeAlerta width={16} height={16} className="shrink-0" /> {a}
        </p>
      ))}
      <p className="mt-2 text-xs text-slate-500">
        A categoria vem das suas regras (Mais → Regras do extrato) ou do que você já lançou com a mesma descrição. Em
        amarelo: categoria genérica, escolha a certa. Trocar uma linha troca as iguais. A descrição do banco vira a
        observação (dá para editar).
      </p>
      <div className="mt-2 flex flex-wrap gap-2 text-sm">
        <button type="button" className="min-h-9 rounded-lg border border-slate-300 px-3" onClick={() => setItens((l) => l.map((i) => ({ ...i, marcada: true })))}>Marcar todas</button>
        <button type="button" className="min-h-9 rounded-lg border border-slate-300 px-3" onClick={() => setItens((l) => l.map((i) => ({ ...i, marcada: false })))}>Desmarcar todas</button>
        <label className="flex min-h-9 items-center gap-2 px-1">
          <input type="checkbox" className="size-4" checked={invertido} onChange={(e) => {
            setInvertido(e.target.checked);
            setItens(preparar(e.target.checked));
          }} />
          Inverter entradas e saídas
        </label>
      </div>

      <ul className="mt-3 divide-y divide-slate-100">
        {itens.map((item, i) => {
          const entrou = item.linha.valorCentavos > 0;
          const generica = item.sugestao === 'padrao' && !item.manual;
          return (
            <li key={i} className={`py-3 ${item.marcada ? '' : 'opacity-60'}`}>
              <div className="flex items-start gap-3">
                <input type="checkbox" className="mt-1 size-5 shrink-0" checked={item.marcada} aria-label={`Adicionar ${item.descricao}`}
                  onChange={(e) => mudar(i, { marcada: e.target.checked })} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="numeros text-xs text-slate-500">{dataBr(item.linha.data)}</span>
                    <span className={`numeros font-semibold ${entrou ? 'text-receita' : ''}`}>
                      {ocultar ? moeda(0, true) : `${entrou ? '+' : '−'} ${moeda(Math.abs(item.linha.valorCentavos))}`}
                    </span>
                  </div>
                  <input className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 px-2 text-sm" aria-label="Descrição (observação)"
                    value={item.descricao} onChange={(e) => mudar(i, { descricao: e.target.value })} />
                  <select aria-label="Categoria"
                    className={`mt-1 min-h-10 w-full rounded-lg border px-2 text-sm ${generica ? 'border-amber-400 bg-amber-50' : 'border-slate-300 bg-white'}`}
                    value={item.categoriaChave} onChange={(e) => mudarCategoria(i, e.target.value)}>
                    {!item.categoriaChave && <option value="">Escolha…</option>}
                    {tipos.map((t) => (
                      <optgroup key={t.chave} label={t.nome}>
                        {categorias.filter((c) => c.tipoChave === t.chave && (!c.arquivada || c.chave === item.categoriaChave)).map((c) => <option key={c.chave} value={c.chave}>{c.nome}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  {item.sugestao === 'regra' && !item.manual && <p className="mt-1 text-xs text-slate-500">Pela sua regra do extrato.</p>}
                  {item.manual && (() => {
                    const texto = chaveDescricao(item.linha.descricao);
                    if (texto.length < 2) return null;
                    const criada = regrasCriadas.includes(texto);
                    return (
                      <button type="button" disabled={criada} className="mt-1 text-xs font-medium text-marca disabled:text-slate-500"
                        onClick={async () => {
                          try {
                            await alterar((d, agora) => salvarRegra(d, texto, item.categoriaChave, agora));
                            setRegrasCriadas((l) => [...l, texto]);
                          } catch (e) {
                            setErro(e instanceof Error ? e.message : 'Não consegui criar a regra.');
                          }
                        }}>
                        {criada ? `✓ Regra criada: "${texto}"` : `Sempre usar esta categoria para "${texto}"`}
                      </button>
                    );
                  })()}
                  {item.desmarcada === 'repetida' && item.parecida && (
                    <p className="mt-1 text-xs text-slate-600">Parece já lançado: {dataBr(item.parecida.data)} em {item.parecida.fluxo}.</p>
                  )}
                  {item.desmarcada === 'fatura' && (
                    <p className="mt-1 text-xs text-slate-600">Pagamento de fatura: se você lança as compras do cartão, contar isto duplicaria o gasto.</p>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </BottomSheet>
  );
}
