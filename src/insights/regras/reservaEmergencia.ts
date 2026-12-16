// Reserva de emergência: quantos meses de gasto o patrimônio cobre.
// Meta de referência: 6 meses (a mesma da aba Mensal, "6x gastos").
import { gastoMedioMensal, mesesDeReserva, riquezaAtual } from '../../metrics/patrimonio';
import { frase, N, R } from '../apoio';
import type { Regra } from '../tipos';

export const MESES_META_RESERVA = 6;

export const reservaEmergencia: Regra = ({ base, hoje }) => {
  const meses = mesesDeReserva(base, hoje);
  const gasto = gastoMedioMensal(base, hoje);
  const riqueza = riquezaAtual(base);
  if (meses === null || gasto === null || !riqueza) return null;
  const falta = MESES_META_RESERVA * gasto - riqueza.riqueza;
  const ok = meses >= MESES_META_RESERVA;
  return {
    id: 'reservaEmergencia',
    titulo: ok ? 'Reserva de emergência completa' : 'Reserva de emergência abaixo de 6 meses',
    destaque: frase`${N(meses, 1)} meses`,
    texto: ok
      ? frase`Seu patrimônio (${R(riqueza.riqueza)}) cobre ${N(meses, 1)} meses do seu gasto médio de ${R(gasto)}. A meta de 6 meses está garantida.`
      : frase`Seu patrimônio (${R(riqueza.riqueza)}) cobre ${N(meses, 1)} meses do seu gasto médio de ${R(gasto)}. Faltam ${R(falta)} para chegar a 6 meses.`,
    severidade: ok ? 'positivo' : meses < 3 ? 'alerta' : 'atencao',
    impacto: Math.max(0, falta),
  };
};
