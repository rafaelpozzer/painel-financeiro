// Duas regras do orçamento do MÊS ATUAL:
// - orcamentoEstourado: algum tipo já passou da meta;
// - faltaParaEstourar: pela projeção, algum tipo vai passar da meta.
// Investimentos acima da meta não são problema, então ficam de fora.
// A projeção vem de execucaoOrcamento (src/metrics/orcamento.ts): com
// histórico, usa o seu padrão dos meses anteriores; sem histórico, o ritmo
// até hoje — e só a partir do dia 7 (antes disso não prevemos estouro).
// Impacto = R$ acima da meta no mês.
import { mesDe } from '../../data/datas';
import type { Chave } from '../../data/tipos';
import { execucaoOrcamento, type ItemOrcamento, type MetodoProjecao } from '../../metrics/orcamento';
import { periodoDeMeses } from '../../metrics/periodo';
import type { Base } from '../../metrics/totais';
import { frase, R } from '../apoio';
import type { ContextoInsight, Regra } from '../tipos';

function ehInvestimento(base: Base, tipo: Chave): boolean {
  return base.categorias.some((c) => c.tipoChave === tipo && c.classificacao === 'Investimentos');
}

function itensDoMes({ base, hoje }: ContextoInsight): { itens: ItemOrcamento[]; mes: string; metodo: MetodoProjecao | null } | null {
  if (!base.orcamento) return null;
  const mes = mesDe(hoje);
  const ex = execucaoOrcamento(base, base.orcamento, mes, hoje);
  return {
    mes,
    metodo: ex.metodoProjecao,
    itens: ex.itens.filter((i) => i.planejado > 0 && !ehInvestimento(base, i.tipoChave)),
  };
}

export const orcamentoEstourado: Regra = (ctx) => {
  const d = itensDoMes(ctx);
  if (!d) return null;
  const estourados = d.itens.filter((i) => i.status === 'estourado').sort((a, b) => a.restante - b.restante);
  const [pior] = estourados;
  if (!pior) return null;
  const texto = frase`Você já gastou ${R(pior.realizado)} em ${pior.nome} neste mês, ${R(-pior.restante)} acima da meta de ${R(pior.planejado)}.`;
  if (estourados.length > 1) texto.push(` Também passaram da meta: ${estourados.slice(1).map((i) => i.nome).join(', ')}.`);
  return {
    id: 'orcamentoEstourado',
    titulo: `${pior.nome} estourou o orçamento`,
    destaque: frase`+${R(-pior.restante)}`,
    texto,
    severidade: 'alerta',
    impacto: -pior.restante,
    filtro: { periodo: periodoDeMeses(d.mes, d.mes), tipos: [pior.tipoChave] },
  };
};

export const faltaParaEstourar: Regra = (ctx) => {
  const d = itensDoMes(ctx);
  // Sem projeção confiável (cedo demais e sem histórico): não prevê estouro.
  if (!d || d.metodo === null || d.metodo === 'realizado') return null;
  const emRisco = d.itens
    .filter((i) => i.status !== 'estourado' && i.statusProjetado === 'estourado' && i.projecao !== null)
    .sort((a, b) => b.projecao! - b.planejado - (a.projecao! - a.planejado));
  const [item] = emRisco;
  if (!item) return null;
  const excesso = item.projecao! - item.planejado;
  const base = d.metodo === 'historico' ? 'Pelo seu padrão de gastos' : 'No ritmo de gastos até hoje';
  return {
    id: 'faltaParaEstourar',
    titulo: `${item.nome} deve estourar este mês`,
    destaque: frase`restam ${R(item.restante)}`,
    texto: frase`${base}, ${item.nome} deve fechar em ${R(item.projecao!)}, ${R(excesso)} acima da meta de ${R(item.planejado)}. Ainda dá para gastar ${R(item.restante)} sem estourar.`,
    severidade: 'atencao',
    impacto: excesso,
    filtro: { periodo: periodoDeMeses(d.mes, d.mes), tipos: [item.tipoChave] },
  };
};
