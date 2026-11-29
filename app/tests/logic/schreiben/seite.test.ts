import { describe, expect, it } from 'vitest';
import { zuPhase } from '../../../src/logic/schreiben/seite';

describe('„Geschichten schreiben“: leaving a screen', () => {
  const scharf = { phase: 'start', fehler: 'voll', loeschen: true } as const;

  it('regression: an armed „Ja, Geschichte löschen“ and an old error do not follow into another step', () => {
    expect(zuPhase(scharf, 'schreiben')).toEqual({ phase: 'schreiben', fehler: undefined, loeschen: false });
    expect(zuPhase(scharf, 'ende')).toEqual({ phase: 'ende', fehler: undefined, loeschen: false });
  });
  it('„Namen ändern“ stays on the same step, disarmed as well', () => {
    expect(zuPhase({ phase: 'ende', loeschen: true })).toEqual({ phase: 'ende', fehler: undefined, loeschen: false });
  });
});
