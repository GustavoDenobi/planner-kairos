import { describe, expect, it } from 'vitest';
import {
  canEditLoanPhotos,
  coverPhotoId,
  instrumentDisplayStatus,
  isLoanOverdue,
  parseBrazilianMoney,
  validateInstrumentInput,
} from './rules';

describe('validateInstrumentInput', () => {
  const base = { partId: null, name: 'Violino', condition: 'good', status: 'available' } as const;

  it('aceita o mínimo', () => {
    expect(validateInstrumentInput(base)).toBeNull();
  });

  it('exige nome', () => {
    expect(validateInstrumentInput({ ...base, name: '   ' })).toBe('invalid_name');
  });

  it('recusa valor negativo ou inválido', () => {
    expect(validateInstrumentInput({ ...base, estimatedValue: -1 })).toBe('invalid_value');
    expect(validateInstrumentInput({ ...base, estimatedValue: Number.NaN })).toBe('invalid_value');
  });
});

describe('instrumentDisplayStatus', () => {
  it('usa o empréstimo aberto quando houver', () => {
    expect(instrumentDisplayStatus('available', { status: 'pending_acceptance' })).toBe('reserved');
    expect(instrumentDisplayStatus('available', { status: 'active' })).toBe('on_loan');
    expect(instrumentDisplayStatus('maintenance', null)).toBe('maintenance');
  });
});

describe('isLoanOverdue', () => {
  it('só empréstimo ativo com prazo vencido', () => {
    expect(isLoanOverdue({ status: 'active', dueOn: '2026-11-30' }, '2026-12-01')).toBe(true);
    expect(isLoanOverdue({ status: 'active', dueOn: '2026-12-01' }, '2026-12-01')).toBe(false);
    expect(isLoanOverdue({ status: 'active', dueOn: null }, '2026-12-01')).toBe(false);
    expect(isLoanOverdue({ status: 'pending_acceptance', dueOn: '2026-11-01' }, '2026-12-01')).toBe(
      false,
    );
  });
});

describe('parseBrazilianMoney', () => {
  it('entende os formatos comuns', () => {
    expect(parseBrazilianMoney('')).toBeNull();
    expect(parseBrazilianMoney('1.234,56')).toBe(1234.56);
    expect(parseBrazilianMoney('R$ 1.500')).toBe(1500);
    expect(parseBrazilianMoney('1500.5')).toBe(1500.5);
    expect(parseBrazilianMoney('800')).toBe(800);
    expect(parseBrazilianMoney('abc')).toBeNaN();
  });
});

describe('canEditLoanPhotos', () => {
  it('trava as fotos da entrega depois do aceite', () => {
    expect(canEditLoanPhotos('checkout', 'pending_acceptance')).toBe(true);
    expect(canEditLoanPhotos('checkout', 'active')).toBe(false);
    expect(canEditLoanPhotos('return', 'active')).toBe(true);
    expect(canEditLoanPhotos('return', 'returned')).toBe(true);
    expect(canEditLoanPhotos('return', 'cancelled')).toBe(false);
  });
});

describe('coverPhotoId', () => {
  const photo = (id: string, createdAt: string, isPrimary = false, stage = 'catalog' as const) => ({
    id,
    createdAt,
    isPrimary,
    stage,
  });

  it('usa a capa escolhida', () => {
    expect(coverPhotoId([photo('a', '2026-01-01'), photo('b', '2026-01-02', true)])).toBe('b');
  });

  it('sem escolha, usa a mais antiga do acervo', () => {
    expect(coverPhotoId([photo('b', '2026-01-02'), photo('a', '2026-01-01')])).toBe('a');
    expect(coverPhotoId([])).toBeNull();
  });
});
