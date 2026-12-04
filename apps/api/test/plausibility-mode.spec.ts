import { evaluateChecks } from '../src/seed/simulation/plausibility';
import type { PlausibilityResult } from '../src/seed/simulation/plausibility';

describe('plausibility check modes', () => {
  const statistical: PlausibilityResult = { check: 'P7', ok: false, detail: 'Dnes 33, příští den 9, konflikty 34.' };
  const correctness: PlausibilityResult = { check: 'P1', ok: false, detail: 'MAK -100' };
  const passed: PlausibilityResult = { check: 'P3', ok: true };

  it('treats every failure as fatal in strict mode', () => {
    expect(evaluateChecks([statistical, passed], 'strict')).toEqual({ fatal: [statistical], warnings: [] });
  });

  it('only correctness failures are fatal in lenient mode', () => {
    expect(evaluateChecks([statistical, passed], 'lenient')).toEqual({ fatal: [], warnings: [statistical] });
    expect(evaluateChecks([statistical, correctness], 'lenient')).toEqual({
      fatal: [correctness],
      warnings: [statistical],
    });
  });
});
