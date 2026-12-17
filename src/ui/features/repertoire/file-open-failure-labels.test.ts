import { describe, expect, it } from 'vitest';
import type { PieceFileOpenFailureReason } from '@/domain/repertoire';
import {
  describePieceFileOpenFailure,
  formatPartNameList,
} from './file-open-failure-labels';
import { classifyPdfLoadError, isPdfReaderSupported } from '@kairos/reader/render/pdf-load-errors';

const ALL_REASONS: PieceFileOpenFailureReason[] = [
  'file_not_found',
  'not_member',
  'piece_deleted',
  'no_musician_profile',
  'piece_without_audience',
  'not_in_audience',
  'piece_other_parts',
  'file_without_part',
  'no_part_assigned',
  'file_other_parts',
  'lesson_locked',
  'offline_not_cached',
  'offline_copy_damaged',
  'session_expired',
  'network',
  'storage_missing',
  'pdf_invalid',
  'pdf_password',
  'browser_unsupported',
  'not_a_score',
  'unknown',
];

describe('describePieceFileOpenFailure', () => {
  it('gives every reason its own title', () => {
    const titles = ALL_REASONS.map(
      (reason) => describePieceFileOpenFailure({ reason }).title,
    );
    expect(new Set(titles).size).toBe(ALL_REASONS.length);
    for (const reason of ALL_REASONS) {
      const copy = describePieceFileOpenFailure({ reason });
      expect(copy.cause.length).toBeGreaterThan(0);
      expect(copy.nextStep.length).toBeGreaterThan(0);
    }
  });

  it('names the file part and the musician part', () => {
    const copy = describePieceFileOpenFailure({
      reason: 'file_other_parts',
      filePartNames: ['Violino 2'],
      myPartNames: ['Viola', 'Violino 1'],
    });
    expect(copy.cause).toBe('Este arquivo é para Violino 2. Sua parte: Viola e Violino 1.');
  });

  it('offers retry only for transient failures and sign-in for expired sessions', () => {
    expect(describePieceFileOpenFailure({ reason: 'network' }).action).toBe('retry');
    expect(describePieceFileOpenFailure({ reason: 'offline_not_cached' }).action).toBe('retry');
    expect(describePieceFileOpenFailure({ reason: 'session_expired' }).action).toBe('sign_in');
    expect(describePieceFileOpenFailure({ reason: 'not_in_audience' }).action).toBeNull();
    expect(describePieceFileOpenFailure({ reason: 'pdf_invalid' }).action).toBeNull();
  });
});

describe('formatPartNameList', () => {
  it('joins names in Portuguese', () => {
    expect(formatPartNameList([])).toBeNull();
    expect(formatPartNameList(['Viola'])).toBe('Viola');
    expect(formatPartNameList(['Viola', 'Cello'])).toBe('Viola e Cello');
    expect(formatPartNameList(['A', 'B', 'C'])).toBe('A, B e C');
  });
});

describe('classifyPdfLoadError', () => {
  it('maps pdf.js exceptions', () => {
    expect(classifyPdfLoadError({ name: 'InvalidPDFException', message: 'Invalid PDF' })).toBe(
      'pdf_invalid',
    );
    expect(classifyPdfLoadError({ name: 'PasswordException', message: 'No password' })).toBe(
      'pdf_password',
    );
    expect(classifyPdfLoadError({ name: 'ResponseException', status: 404, missing: true })).toBe(
      'storage_missing',
    );
    expect(classifyPdfLoadError({ name: 'ResponseException', status: 500, missing: false })).toBe(
      'network',
    );
  });

  it('maps fetch failures and missing browser features', () => {
    expect(classifyPdfLoadError(new TypeError('Failed to fetch'))).toBe('network');
    expect(classifyPdfLoadError(new TypeError('Promise.withResolvers is not a function'))).toBe(
      'browser_unsupported',
    );
    expect(classifyPdfLoadError(new Error('boom'))).toBe('unknown');
    expect(classifyPdfLoadError(null)).toBe('unknown');
  });
});

describe('isPdfReaderSupported', () => {
  it('requires Promise.withResolvers and URL.parse', () => {
    expect(isPdfReaderSupported({ Promise: { withResolvers: () => {} }, URL: { parse: () => {} } })).toBe(
      true,
    );
    expect(isPdfReaderSupported({ Promise: {}, URL: { parse: () => {} } })).toBe(false);
    expect(isPdfReaderSupported({ Promise: { withResolvers: () => {} }, URL: {} })).toBe(false);
  });
});
