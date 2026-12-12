import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aussenSchliesst, type Bereich } from '../../../src/logic/navigation/aufklapper';

// „Neu anfangen?“ covers the round below it. It stayed open when focus went past „Ja, neu“ onto the hidden word
// buttons, at a tap next to it, at Escape outside it, and even over the next card after „Weiter“.
const innen = { name: 'Nein, weiter' };
const knopf = { name: 'Level 2' };
const aussen = { name: 'Wortknopf' };
const huelle: Bereich = { contains: (ziel) => ziel === innen || ziel === knopf };

describe('aussenSchliesst (popup closed from outside)', () => {
  it('focus moving to an element outside closes it', () => {
    expect(aussenSchliesst(huelle, 'fokus', aussen)).toBe(true);
  });
  it('focus moving inside (to „Nein, weiter“ or back to the Level button) keeps it', () => {
    expect(aussenSchliesst(huelle, 'fokus', innen)).toBe(false);
    expect(aussenSchliesst(huelle, 'fokus', knopf)).toBe(false);
  });
  it('focus going nowhere (Safari tap, window blur) does not close it: the pointer rule catches the tap', () => {
    expect(aussenSchliesst(huelle, 'fokus', null)).toBe(false);
  });
  it('a tap outside closes it, a tap inside does not', () => {
    expect(aussenSchliesst(huelle, 'tipp', aussen)).toBe(true);
    expect(aussenSchliesst(huelle, 'tipp', innen)).toBe(false);
    expect(aussenSchliesst(huelle, 'tipp', knopf)).toBe(false);
  });
  it('Escape outside closes it; Escape inside is the popup’s own key, other keys do nothing', () => {
    expect(aussenSchliesst(huelle, 'escape', aussen, 'Escape')).toBe(true);
    expect(aussenSchliesst(huelle, 'escape', innen, 'Escape')).toBe(false);
    expect(aussenSchliesst(huelle, 'escape', aussen, 'Tab')).toBe(false);
  });
  it('without its element (not drawn) nothing closes', () => {
    expect(aussenSchliesst(null, 'tipp', aussen)).toBe(false);
  });
});

// No jsdom here: the wiring in the component is checked in the source (the browser check pruefen.mjs drives it).
describe('NeuAnfangen closes from outside', () => {
  const quelle = readFileSync('src/ui/uebungen/NeuAnfangen.tsx', 'utf8');
  it('closes when focus leaves its wrapper', () => {
    expect(quelle).toMatch(/onBlur=\{\(e\) => \{\s*if \(offen && aussenSchliesst\(huelleRef\.current, 'fokus', e\.relatedTarget\)\)/);
  });
  it('listens for a tap and Escape outside only while open, and removes the listeners', () => {
    for (const art of ['pointerdown', 'keydown']) {
      expect(quelle).toContain(`document.addEventListener('${art}'`);
      expect(quelle).toContain(`document.removeEventListener('${art}'`);
    }
    expect(quelle).toMatch(/aussenSchliesst\(huelleRef\.current, 'tipp', e\.target\)/);
    expect(quelle).toMatch(/aussenSchliesst\(huelleRef\.current, 'escape', e\.target, e\.key\)/);
  });
  it('is open for one step only', () => {
    expect(quelle).toMatch(/const offen = offenBei === index;/);
    expect(quelle).toMatch(/if \(offenBei !== null && offenBei !== index\) setOffenBei\(null\);/);
  });
});
