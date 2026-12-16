// Sazonalidade: meses do ano que costumam ser mais caros.
//
// Para não confundir "o mês é caro" com "os gastos estão subindo com o
// tempo", cada mês é comparado com a MÉDIA MÓVEL de 12 meses ao seu redor
// (6 antes e 5 depois; nas pontas da série, a janela de 12 meses mais
// próxima). O resultado é um índice: 1,30 = 30% acima de um mês normal
// daquela época. O índice de cada mês do calendário é a média dos seus
// índices nos diferentes anos.
// Exige ≥ 2 observações de CADA mês do calendário (ou seja, ≥ 24 meses
// fechados com lançamentos); senão não diz nada.
// Se o próximo mês é um dos caros, vira um aviso para se preparar.
// Impacto = (índice − 1) × gasto mensal típico atual (R$ por mês).
import { mesDe, somarMeses } from '../../data/datas';
import { media } from '../../metrics/estatistica';
import { totaisPorMes } from '../../metrics/totais';
import { frase, maiuscula, mesesFechados, NOMES_MESES, P, R } from '../apoio';
import type { Regra } from '../tipos';

export const OBSERVACOES_POR_MES = 2;
const JANELA = 12;
/** Mínimo de meses com dado dentro da janela da média móvel. */
const MINIMO_NA_JANELA = 10;

export const sazonalidade: Regra = (ctx) => {
  const comDados = mesesFechados(ctx);
  if (comDados.length < 12 * OBSERVACOES_POR_MES) return null;
  const porMes = totaisPorMes(ctx.base, comDados);

  // Série contínua de meses (meses sem lançamentos ficam como "sem dado").
  const serie: { mes: string; gasto: number | null }[] = [];
  for (let m = comDados[0]!; m <= comDados[comDados.length - 1]!; m = somarMeses(m, 1)) {
    serie.push({ mes: m, gasto: porMes.get(m)?.gastos ?? null });
  }
  const n = serie.length;

  /** Média móvel de 12 meses ao redor da posição i (null se faltar dado). */
  const mediaMovel = (i: number): number | null => {
    const inicio = Math.min(Math.max(i - 6, 0), n - JANELA);
    const valores = serie.slice(inicio, inicio + JANELA).map((s) => s.gasto).filter((g): g is number => g !== null);
    return valores.length >= MINIMO_NA_JANELA ? media(valores) : null;
  };

  // Índices por mês do calendário (0 = janeiro).
  const indices: number[][] = Array.from({ length: 12 }, () => []);
  serie.forEach((s, i) => {
    const mm = mediaMovel(i);
    if (s.gasto === null || mm === null || mm <= 0) return;
    indices[Number(s.mes.slice(5, 7)) - 1]!.push(s.gasto / mm);
  });
  if (indices.some((lista) => lista.length < OBSERVACOES_POR_MES)) return null;

  const nivelAtual = mediaMovel(n - 1);
  if (nivelAtual === null || nivelAtual <= 0) return null;
  const ranking = indices.map((lista, indice) => ({ indice, valor: media(lista)! })).sort((a, b) => b.valor - a.valor);
  const [primeiro, segundo] = ranking;
  if (!primeiro || !segundo || primeiro.valor < 1.05) return null;

  const extra = (x: { valor: number }) => (x.valor - 1) * nivelAtual;
  const proximo = Number(somarMeses(mesDe(ctx.hoje), 1).slice(5, 7)) - 1;
  const caros = segundo.valor >= 1.05 ? [primeiro, segundo] : [primeiro];
  const caroEmBreve = caros.some((x) => x.indice === proximo);
  const texto =
    caros.length === 2
      ? frase`Descontada a tendência, ${NOMES_MESES[primeiro.indice]!} (${P(primeiro.valor - 1)} acima de um mês normal, cerca de ${R(extra(primeiro))}) e ${NOMES_MESES[segundo.indice]!} (${P(segundo.valor - 1)}, cerca de ${R(extra(segundo))}) costumam ser seus meses mais caros.`
      : frase`Descontada a tendência, ${NOMES_MESES[primeiro.indice]!} costuma custar ${P(primeiro.valor - 1)} acima de um mês normal (cerca de ${R(extra(primeiro))}).`;
  texto.push(...frase` Seu gasto mensal típico hoje é ${R(nivelAtual)}.`);
  if (caroEmBreve) texto.push(` ${maiuscula(NOMES_MESES[proximo]!)} está chegando: vale se preparar.`);
  return {
    id: 'sazonalidade',
    titulo: caroEmBreve ? 'Um mês caro está chegando' : 'Seus meses mais caros',
    destaque: frase`+${R(extra(primeiro))}`,
    texto,
    severidade: caroEmBreve ? 'atencao' : 'info',
    impacto: Math.round(extra(primeiro)),
  };
};
