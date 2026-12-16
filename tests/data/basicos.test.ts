// Testes das funções básicas: texto, datas e valores.
import { describe, expect, it } from 'vitest';
import { diasNoMes, isoParaSerial, lerData, serialParaIso, somarMeses } from '../../src/data/datas';
import { celulaVazia, chaveDe } from '../../src/data/texto';
import { lerCentavos, paraCentavos } from '../../src/data/valores';

describe('chaveDe', () => {
  it('ignora maiúsculas e espaços extras', () => {
    expect(chaveDe('  Necessidades  Básicas ')).toBe(chaveDe('Necessidades básicas'));
    expect(chaveDe('Lazer\n#1')).toBe('lazer #1');
  });
  it('mantém acentos', () => {
    expect(chaveDe('Saúde')).not.toBe(chaveDe('Saude'));
  });
  it('trata vazio', () => {
    expect(chaveDe(null)).toBe('');
    expect(celulaVazia('   ')).toBe(true);
    expect(celulaVazia(0)).toBe(false);
  });
});

describe('datas', () => {
  it('converte serial do Excel ida e volta', () => {
    expect(serialParaIso(45139)).toBe('2023-08-01'); // K5 do modelo
    expect(serialParaIso(44927)).toBe('2023-01-01'); // A5 do Patrimônio
    expect(isoParaSerial('2023-08-01')).toBe(45139);
    expect(serialParaIso(45139.75)).toBe('2023-08-01'); // descarta horas
  });

  it('lê serial, texto dd/mm/aaaa, ISO e Date', () => {
    expect(lerData(45139)).toBe('2023-08-01');
    expect(lerData('14/03/2026')).toBe('2026-03-14');
    expect(lerData('5-1-2026')).toBe('2026-01-05');
    expect(lerData('2026-03-14')).toBe('2026-03-14');
    expect(lerData('45139')).toBe('2023-08-01');
    expect(lerData(new Date(2026, 2, 14))).toBe('2026-03-14');
  });

  it('recusa datas inválidas ou fora da faixa', () => {
    expect(lerData('31/02/2026')).toBeNull();
    expect(lerData('ontem')).toBeNull();
    expect(lerData(1)).toBeNull(); // 01/01/1900: o cache do Mês/Ano em linha vazia
    expect(lerData(null)).toBeNull();
  });

  it('soma meses e conta dias', () => {
    expect(somarMeses('2026-01', -1)).toBe('2025-12');
    expect(somarMeses('2025-11', 14)).toBe('2027-01');
    expect(diasNoMes('2024-02')).toBe(29);
    expect(diasNoMes('2026-02')).toBe(28);
  });
});

describe('valores', () => {
  it('converte números para centavos sem erro de arredondamento', () => {
    expect(lerCentavos(12.34)).toBe(1234);
    expect(lerCentavos(1.005)).toBe(101);
    expect(lerCentavos(0.1 + 0.2)).toBe(30);
    expect(lerCentavos(-85.4)).toBe(-8540);
    expect(paraCentavos(0.07)).toBe(7);
  });

  it('lê texto no formato brasileiro', () => {
    expect(lerCentavos('R$ 1.234,56')).toBe(123456);
    expect(lerCentavos('-12,5')).toBe(-1250);
    expect(lerCentavos('1234')).toBe(123400);
  });

  it('diferencia vazio de inválido', () => {
    expect(lerCentavos(null)).toBeNull();
    expect(lerCentavos('  ')).toBeNull();
    expect(lerCentavos('abc')).toBeNaN();
  });
});
