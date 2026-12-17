import { describe, expect, it } from 'vitest';
import { localDateTimeToInstant } from './dates';

describe('localDateTimeToInstant', () => {
  it('converte o horário local da organização para UTC', () => {
    expect(localDateTimeToInstant('2026-12-20 19:30', 'America/Sao_Paulo')?.toISOString()).toBe(
      '2026-12-20T22:30:00.000Z',
    );
    expect(localDateTimeToInstant('2026-07-01T08:00', 'Europe/Lisbon')?.toISOString()).toBe('2026-07-01T07:00:00.000Z');
  });

  it('rejeita formatos e horas inválidos', () => {
    expect(localDateTimeToInstant('2026-12-20', 'America/Sao_Paulo')).toBeNull();
    expect(localDateTimeToInstant('2026-02-30 10:00', 'America/Sao_Paulo')).toBeNull();
    expect(localDateTimeToInstant('2026-12-20 24:10', 'America/Sao_Paulo')).toBeNull();
  });
});
