// Tela Orçamento: planejado × realizado por tipo de fluxo, no mês escolhido.
// - Mês em andamento: mostra a projeção no ritmo atual ("vai estourar?").
// - Metas (renda prevista, dívidas, % de cada tipo) podem ser editadas aqui;
//   ficam salvas no aparelho e sobrevivem a reimportações. O botão
//   "Restaurar valores da planilha" desfaz as edições.
import { useMemo, useState } from 'react';
import type { Chave } from '../../data/tipos';
import { tiposDeGasto, nomeDoTipo } from '../../metrics/categorias';
import { execucaoOrcamento, rendaReal, somaPercentuais, type ItemOrcamento, type StatusOrcamento } from '../../metrics/orcamento';
import { mesesDoPeriodo, periodoDeMeses, rotuloMesLongo } from '../../metrics/periodo';
import { TIPOS } from '../../metrics/totais';
import { Botao, Cartao, EstadoVazio, Moeda, TituloSecao } from '../componentes/base';
import { BottomSheet } from '../componentes/BottomSheet';
import { IconeDireita, IconeEsquerda } from '../componentes/Icones';
import { TituloComVoltar } from '../componentes/Voltar';
import { useApp } from '../estado/AppEstado';
import { centavosParaCampo, fracaoParaCampo, lerPercentualDigitado, lerReaisDigitados, moeda, percentual } from '../formato';

const COR_STATUS: Record<StatusOrcamento, string> = { ok: 'bg-receita', atencao: 'bg-amber-500', estourado: 'bg-gasto' };
/** Selo do status: fundo claro e texto na cor (como os selos do Resumo). */
const SELO_STATUS: Record<StatusOrcamento, string> = { ok: 'bg-receita/10 text-receita', atencao: 'bg-amber-50 text-amber-700', estourado: 'bg-gasto/10 text-gasto' };
const NOME_STATUS: Record<StatusOrcamento, string> = { ok: 'No limite', atencao: 'Atenção', estourado: 'Estourou' };

function Barra({ usado, status, projecao }: { usado: number | null; status: StatusOrcamento; projecao?: number | null }) {
  const larg = Math.min(1, Math.max(0, usado ?? 0)) * 100;
  const proj = projecao === null || projecao === undefined ? null : Math.min(1, Math.max(0, projecao)) * 100;
  return (
    <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
      {proj !== null && <div className="absolute inset-y-0 left-0 rounded-full bg-slate-300" style={{ width: `${proj}%` }} />}
      <div className={`absolute inset-y-0 left-0 rounded-full ${COR_STATUS[status]}`} style={{ width: `${larg}%` }} />
    </div>
  );
}

export function TelaOrcamento() {
  const { base, dados, periodo, prefs, alterarPrefs, hoje, abrirLancamentos } = useApp();
  const meses = useMemo(() => mesesDoPeriodo(periodo), [periodo]);
  const [indice, setIndice] = useState(meses.length - 1);
  // Período mudou (no topo) → volta para o último mês do novo período.
  const chavePeriodo = meses.join();
  const [chaveVista, setChaveVista] = useState(chavePeriodo);
  if (chaveVista !== chavePeriodo) {
    setChaveVista(chavePeriodo);
    setIndice(meses.length - 1);
  }
  const [editando, setEditando] = useState(false);
  const i = Math.min(indice, meses.length - 1);
  const mes = meses[i]!;
  const orc = base!.orcamento;

  const ex = useMemo(() => (orc ? execucaoOrcamento(base!, orc, mes, hoje) : null), [base, orc, mes, hoje]);
  // Mês em andamento (inclusive no último dia dele).
  const mesAtual = ex !== null && mes === hoje.slice(0, 7);
  // No começo de um mês sem histórico não há projeção (só o realizado).
  const temProjecao = mesAtual && ex.metodoProjecao !== null && ex.metodoProjecao !== 'realizado';
  const editado = prefs.edicaoOrcamento !== undefined;

  const abrirTipo = (item: ItemOrcamento) => abrirLancamentos({ periodo: periodoDeMeses(mes, mes), tipos: [item.tipoChave] });

  return (
    <div className="space-y-4">
      <TituloComVoltar titulo="Orçamento" />

      <div className="flex items-center justify-between rounded-[18px] border border-slate-200 bg-white p-1">
        <button className="rounded-xl p-3 disabled:opacity-30" disabled={i === 0} onClick={() => setIndice(i - 1)} aria-label="Mês anterior"><IconeEsquerda /></button>
        <span className="inline-block font-semibold first-letter:uppercase">{rotuloMesLongo(mes)}</span>
        <button className="rounded-xl p-3 disabled:opacity-30" disabled={i === meses.length - 1} onClick={() => setIndice(i + 1)} aria-label="Próximo mês"><IconeDireita /></button>
      </div>

      {!orc || !ex || ex.itens.length === 0 ? (
        <EstadoVazio titulo="Sem metas de orçamento" texto="Não encontrei a aba Orçamento na planilha. Você pode definir as metas aqui."
          acao={<Botao aoTocar={() => setEditando(true)}>Definir metas</Botao>} />
      ) : ex.rendaReal <= 0 ? (
        // Começou do zero (ou renda prevista 0): sem renda, todo gasto pareceria "estourado".
        <EstadoVazio titulo="Informe sua renda prevista" texto="O orçamento divide a sua renda mensal entre os tipos de gasto (ex.: 55% necessidades, 10% lazer). Diga quanto você recebe por mês para ver quanto pode gastar em cada um."
          acao={<Botao aoTocar={() => setEditando(true)}>Definir renda e metas</Botao>} />
      ) : (
        <>
          <Cartao rotulo="Total do orçamento">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm text-slate-500">Despesas do mês (Necessidades + Educação + Lazer)</p>
                <p className="mt-1 text-xl font-semibold"><Moeda centavos={ex.total.realizado} /> <span className="text-sm font-normal text-slate-500">de <Moeda centavos={ex.total.planejado} /></span></p>
              </div>
              <span className="numeros text-lg font-semibold">{percentual(ex.total.usado, 0)}</span>
            </div>
            <Barra usado={ex.total.usado} status={ex.total.status}
              projecao={ex.total.projecao !== null && ex.total.planejado > 0 ? ex.total.projecao / ex.total.planejado : null} />
            <p className="mt-2 text-sm text-slate-600">
              {ex.total.restante >= 0 ? <>Ainda pode gastar <Moeda centavos={ex.total.restante} className="font-semibold" />.</> : <>Passou <Moeda centavos={-ex.total.restante} className="font-semibold" /> do planejado.</>}
              {temProjecao && ex.total.projecao !== null && <> Pela projeção, termina o mês em <Moeda centavos={ex.total.projecao} className="font-semibold" />.</>}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Renda real <Moeda centavos={ex.rendaReal} /> (renda prevista − dívidas){mesAtual && ` · ${percentual(ex.fracaoDoMes, 0)} do mês já passou`}.
            </p>
          </Cartao>

          <div className="space-y-3">
            {ex.itens.map((item) => (
              <Cartao key={item.tipoChave} aoTocar={() => abrirTipo(item)} className="w-full" rotulo={`${item.nome}: ver lançamentos`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{item.nome} <span className="text-xs font-normal text-slate-500">· meta {percentual(item.percentual, 0)}</span></p>
                    <p className="text-sm text-slate-600"><Moeda centavos={item.realizado} /> de <Moeda centavos={item.planejado} /></p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${SELO_STATUS[item.status]}`}>{NOME_STATUS[item.status]}</span>
                </div>
                <Barra usado={item.usado} status={item.status} projecao={item.projecao !== null && item.planejado > 0 ? item.projecao / item.planejado : null} />
                <p className="mt-1.5 text-xs text-slate-500">
                  {item.restante >= 0 ? <>Restam {moeda(item.restante, prefs.ocultarValores)}</> : <>Passou {moeda(-item.restante, prefs.ocultarValores)}</>}
                  {temProjecao && item.statusProjetado && item.statusProjetado !== 'ok' && item.status !== 'estourado' && (
                    <span className="font-medium text-amber-700"> · pela projeção, {item.statusProjetado === 'estourado' ? 'vai estourar' : 'chega perto do limite'}</span>
                  )}
                  {!item.entraNoTotal && ' · fora do total (como na planilha)'}
                </p>
              </Cartao>
            ))}
          </div>
          {temProjecao && <p className="text-xs text-slate-500">A parte cinza da barra é a projeção até o fim do mês: o que já foi gasto + o que você costuma gastar no resto do mês.</p>}
        </>
      )}

      <Cartao rotulo="Metas">
        <TituloSecao>Metas</TituloSecao>
        <p className="text-sm text-slate-600">
          {editado ? 'Você editou as metas neste aparelho.' : 'Metas da planilha (aba Orçamento) ou do modelo padrão, se você começou do zero.'}
        </p>
        <div className="mt-3 flex flex-col gap-2">
          <Botao variante="secundario" aoTocar={() => setEditando(true)}>Editar metas</Botao>
          {editado && dados!.orcamento && (
            <Botao variante="secundario" aoTocar={() => alterarPrefs({ edicaoOrcamento: undefined })}>Restaurar valores da planilha</Botao>
          )}
        </div>
      </Cartao>

      {editando && <FolhaEditarMetas aoFechar={() => setEditando(false)} />}
    </div>
  );
}

/** Folha para editar renda prevista, dívidas e o % de cada tipo. */
function FolhaEditarMetas({ aoFechar }: { aoFechar: () => void }) {
  const { base, alterarPrefs, prefs } = useApp();
  const orc = base!.orcamento;
  // Tipos editáveis: os da planilha, ou (sem aba Orçamento) os de gasto + investimento.
  const tipos: Chave[] = orc && Object.keys(orc.percentuais).length
    ? Object.keys(orc.percentuais)
    : [...tiposDeGasto(base!), TIPOS.investimentos];

  const [renda, setRenda] = useState(centavosParaCampo(orc?.rendaPrevistaCentavos ?? 0));
  const [dividas, setDividas] = useState(centavosParaCampo(orc?.dividasCentavos ?? 0));
  const [pcts, setPcts] = useState<Record<Chave, string>>(
    Object.fromEntries(tipos.map((t) => [t, fracaoParaCampo(orc?.percentuais[t] ?? 0)])),
  );

  const percentuais = Object.fromEntries(tipos.map((t) => [t, lerPercentualDigitado(pcts[t] ?? '0') ?? 0]));
  const soma = somaPercentuais({ percentuais, nomesTipos: {}, rendaPrevistaCentavos: 0, dividasCentavos: 0 });
  const rendaC = lerReaisDigitados(renda) ?? 0;
  const dividasC = lerReaisDigitados(dividas) ?? 0;

  const salvar = () => {
    alterarPrefs({ edicaoOrcamento: { percentuais, rendaPrevistaCentavos: rendaC, dividasCentavos: dividasC } });
    aoFechar();
  };

  const campo = 'mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-right numeros';
  return (
    <BottomSheet aberto titulo="Editar metas" aoFechar={aoFechar}
      rodape={<Botao className="w-full" aoTocar={salvar}>Salvar no aparelho</Botao>}>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label className="text-slate-600">Renda prevista (R$)<input inputMode="decimal" className={campo} value={renda} onChange={(e) => setRenda(e.target.value)} /></label>
        <label className="text-slate-600">Dívidas (R$)<input inputMode="decimal" className={campo} value={dividas} onChange={(e) => setDividas(e.target.value)} /></label>
      </div>
      <p className="mt-2 text-xs text-slate-500">Renda real = {moeda(rendaReal({ percentuais, nomesTipos: {}, rendaPrevistaCentavos: rendaC, dividasCentavos: dividasC }), prefs.ocultarValores)}</p>

      <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-500">% da renda real para cada tipo</h3>
      <ul className="space-y-2">
        {tipos.map((t) => (
          <li key={t} className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 flex-1">{orc?.nomesTipos[t] ?? nomeDoTipo(base!, t)}</span>
            <input inputMode="decimal" aria-label={`Percentual de ${nomeDoTipo(base!, t)}`} className="min-h-11 w-20 rounded-xl border border-slate-300 px-3 text-right numeros"
              value={pcts[t] ?? ''} onChange={(e) => setPcts({ ...pcts, [t]: e.target.value })} />
            <span className="w-4 text-slate-500">%</span>
          </li>
        ))}
      </ul>
      <p className={`mt-3 text-sm font-medium ${Math.abs(soma - 1) < 0.0005 ? 'text-receita' : 'text-amber-700'}`}>
        Soma: {percentual(soma)} {Math.abs(soma - 1) < 0.0005 ? '✓' : '(o ideal é 100%)'}
      </p>
      <p className="mt-2 text-xs text-slate-500">As metas ficam salvas só neste aparelho e continuam valendo quando você importar a planilha de novo. A planilha não é alterada.</p>
    </BottomSheet>
  );
}
