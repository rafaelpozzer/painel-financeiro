// Reserva de emergência: quantos meses de gasto o patrimônio cobre.
// Meta de referência: 6 meses (a mesma da aba Mensal, "6x gastos").
// - Usa o último saldo informado até hoje e diz DE QUANDO ele é. Se esse
//   saldo tem mais de 2 meses, o card vira "atenção" (pode estar desatualizado).
// Impacto = quanto guardar POR MÊS para completar a meta em 12 meses
// (0 se a meta já foi atingida).
import { mesDe } from '../../data/datas';
import { razao } from '../../metrics/comparacao';
import { gastoMedioMensal, riquezaAtual } from '../../metrics/patrimonio';
import { rotuloMesLongo } from '../../metrics/periodo';
import { frase, N, R } from '../apoio';
import type { Insight, Regra } from '../tipos';

export const MESES_META_RESERVA = 6;
/** Saldo com mais meses que isso (em relação a hoje) é considerado antigo. */
export const MESES_SALDO_ANTIGO = 2;

/** Diferença em meses entre dois "AAAA-MM" (b − a). */
function mesesEntre(a: string, b: string): number {
  return (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
}

export const reservaEmergencia: Regra = ({ base, hoje }) => {
  const gasto = gastoMedioMensal(base, hoje);
  const riqueza = riquezaAtual(base, mesDe(hoje));
  if (gasto === null || gasto <= 0 || !riqueza) return null;
  const meses = razao(riqueza.riqueza, gasto)!;
  const falta = MESES_META_RESERVA * gasto - riqueza.riqueza;
  const ok = meses >= MESES_META_RESERVA;
  const idade = mesesEntre(riqueza.mes, mesDe(hoje));
  const antigo = idade > MESES_SALDO_ANTIGO;

  const texto = frase`Seu patrimônio em ${rotuloMesLongo(riqueza.mes)} (${R(riqueza.riqueza)}) cobre ${N(meses, 1)} meses do seu gasto médio de ${R(gasto)}.`;
  texto.push(...(ok
    ? frase` A meta de 6 meses está garantida.`
    : frase` Faltam ${R(falta)} para chegar a 6 meses: guardando ${R(falta / 12)} por mês, você chega lá em um ano.`));
  if (antigo) texto.push(` Esse saldo é de ${idade} meses atrás: atualize a aba Patrimônio para o cálculo valer para hoje.`);

  let severidade: Insight['severidade'] = ok ? 'positivo' : meses < 3 ? 'alerta' : 'atencao';
  if (antigo && severidade === 'positivo') severidade = 'atencao';
  return {
    id: 'reservaEmergencia',
    titulo: antigo
      ? 'Reserva de emergência: saldo desatualizado'
      : ok ? 'Reserva de emergência completa' : 'Reserva de emergência abaixo de 6 meses',
    destaque: frase`${N(meses, 1)} meses`,
    texto,
    severidade,
    impacto: Math.max(0, Math.round(falta / 12)),
  };
};
