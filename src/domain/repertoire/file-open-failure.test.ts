import { describe, expect, it } from 'vitest';
import {
  failureFromAccessExplanation,
  isPieceFileAccessDenial,
  isPieceFileAccessExplanationReason,
} from './file-open-failure';

describe('failureFromAccessExplanation', () => {
  it('returns null when access is fine', () => {
    expect(
      failureFromAccessExplanation({ reason: 'ok', filePartNames: [], myPartNames: [] }),
    ).toBeNull();
  });

  it('turns a missing login into an expired session', () => {
    expect(
      failureFromAccessExplanation({
        reason: 'not_authenticated',
        filePartNames: [],
        myPartNames: [],
      }),
    ).toEqual({ reason: 'session_expired' });
  });

  it('keeps part names for part denials', () => {
    expect(
      failureFromAccessExplanation({
        reason: 'piece_other_parts',
        filePartNames: ['Violino'],
        myPartNames: ['Viola'],
      }),
    ).toEqual({ reason: 'piece_other_parts', filePartNames: ['Violino'], myPartNames: ['Viola'] });
  });
});

describe('isPieceFileAccessExplanationReason', () => {
  it('accepts only codes the database can return', () => {
    expect(isPieceFileAccessExplanationReason('ok')).toBe(true);
    expect(isPieceFileAccessExplanationReason('lesson_locked')).toBe(true);
    expect(isPieceFileAccessExplanationReason('network')).toBe(false);
    expect(isPieceFileAccessExplanationReason('whatever')).toBe(false);
  });
});

describe('isPieceFileAccessDenial', () => {
  it('separates permission problems from technical ones', () => {
    expect(isPieceFileAccessDenial({ reason: 'not_in_audience' })).toBe(true);
    expect(isPieceFileAccessDenial({ reason: 'network' })).toBe(false);
  });
});
