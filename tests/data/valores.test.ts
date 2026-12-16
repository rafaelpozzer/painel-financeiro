// Leitura de valores digitados (app) e de células de texto (planilha).
import { describe, expect, it } from 'vitest';
import { lerCentavos, lerNumeroTexto, lerValorDigitado } from '../../src/data/valores';
import { lerReaisDigitados } from '../../src/ui/formato';

describe('lerValorDigitado', () => {
  it('ponto com 3 dígitos depois é milhar (como se escreve no Brasil)', () => {
    expect(lerValorDigitado('1.500')).toBe(150000);
    expect(lerValorDigitado('10.000')).toBe(1000000);
    expect(lerValorDigitado('1.234.567')).toBe(123456700);
  });

  it('formato brasileiro, americano e inteiro', () => {
    expect(lerValorDigitado('1.234,56')).toBe(123456);
    expect(lerValorDigitado('R$ 1.234,56')).toBe(123456);
    expect(lerValorDigitado('R$ 1.234,56')).toBe(123456);
    expect(lerValorDigitado('1,234.56')).toBe(123456);
    expect(lerValorDigitado('12,5')).toBe(1250);
    expect(lerValorDigitado('1500')).toBe(150000);
    expect(lerValorDigitado('-20,00')).toBe(-2000);
    expect(lerValorDigitado('+3')).toBe(300);
    expect(lerValorDigitado('-0,00')).toBe(0);
    expect(Object.is(lerValorDigitado('-0,00'), -0)).toBe(false);
  });

  it('um ou dois dígitos depois de um ponto só = decimal', () => {
    expect(lerValorDigitado('1.5')).toBe(150);
    expect(lerValorDigitado('1.25')).toBe(125);
  });

  it('recusa o que não é número', () => {
    for (const t of ['1e3', '0x10', '1,2,3', 'abc', '1.23.4', '1,234,56', '12,', ',5', '1.2.3,4', '--1', '1-', 'Infinity', 'NaN']) {
      expect(lerValorDigitado(t), t).toBeUndefined();
    }
    expect(lerValorDigitado('')).toBeUndefined();
    expect(lerValorDigitado('  ')).toBeUndefined();
  });

  it('lerReaisDigitados (tela) usa a mesma regra', () => {
    expect(lerReaisDigitados('1.500')).toBe(150000);
    expect(lerReaisDigitados('1e3')).toBeUndefined();
  });

  it('número de cotação: ponto sempre decimal', () => {
    expect(lerNumeroTexto('5.123', true)).toBe(5.123);
    expect(lerNumeroTexto('5,4321', true)).toBe(5.4321);
  });
});

describe('lerCentavos (células da planilha)', () => {
  it('texto segue a regra do milhar; número fica como está', () => {
    expect(lerCentavos('1.500')).toBe(150000);
    expect(lerCentavos('1,234.56')).toBe(123456);
    expect(lerCentavos(1.5)).toBe(150);
    expect(lerCentavos('1e3')).toBeNaN();
    expect(lerCentavos('R$ ')).toBeNull();
  });
});
