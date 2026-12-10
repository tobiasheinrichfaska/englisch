import { describe, expect, it } from 'vitest';
import { NAME_UMBRUCH } from '../../src/ui/uebungen/stil';

// A 20-character name of wide letters has no break opportunity; on a 320 px screen (iPad Slide Over) the lines
// that carry a name must break anywhere and never grow past their parent (WCAG 1.4.10). The real layout is
// checked in the browser; this keeps the shared style from losing a property.
describe('long names', () => {
  it('the shared name style breaks anywhere and stays inside its parent', () => {
    expect(NAME_UMBRUCH.overflowWrap).toBe('anywhere');
    expect(NAME_UMBRUCH.maxWidth).toBe('100%');
    expect(NAME_UMBRUCH.minWidth).toBe(0);
    expect(NAME_UMBRUCH.boxSizing).toBe('border-box');
  });
});
