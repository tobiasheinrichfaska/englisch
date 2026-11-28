import { describe, expect, it } from 'vitest';
import { ID_BYTES, einladungsLink, kompaktPacken, nachrichtLesen, sdpLesen, vollPacken, type Beschreibung } from '../../../src/logic/netz/einladung';
import {
  PWD_LAENGE,
  UFRAG_LAENGE,
  antwortFuer,
  fuerMich,
  gleicheIdentitaet,
  identitaetAus,
  identitaetLesen,
  identitaetText,
  kennzeichen,
  mitZugang,
  nurVerdeckt,
  platzCode,
  platzCodeLesen,
  zugangAus,
  zugangLesen,
  type Identitaet,
  type Zugang,
} from '../../../src/logic/netz/identitaet';
import { qrBild } from '../../../src/logic/netz/qr';

const FP = Array.from({ length: 32 }, (_, i) => ((i * 11 + 5) % 256).toString(16).padStart(2, '0').toUpperCase()).join(':');
const ZUGANG: Zugang = { ufrag: 'Ab3dEf7h', pwd: 'Q1w2E3r4T5y6U7i8O9p0AsDf' };
// An answer as a browser writes it for a data channel (address and keys invented), before the iPad's own ICE data.
const ANTWORT = [
  'v=0',
  'o=- 1734023467339027633 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'a=group:BUNDLE 0',
  'a=msid-semantic: WMS',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=candidate:1 1 udp 2113937151 7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f.local 51234 typ host generation 0',
  'a=ice-ufrag:x7Qz',
  'a=ice-pwd:9KdLmNoPqRsTuVwXyZaBcDe0',
  'a=ice-options:trickle',
  `a=fingerprint:sha-256 ${FP}`,
  'a=setup:active',
  'a=mid:0',
  'a=sctp-port:5000',
  'a=max-message-size:262144',
  '',
].join('\r\n');
// The host's offer: one real address (made with the camera on) or only a *.local name (without).
const ANGEBOT: Beschreibung = {
  ufrag: 'Hu7c',
  pwd: '3tH9mKqLz8VbN2xC5yR1wA0e',
  fingerabdruck: Uint8Array.from({ length: 32 }, (_, i) => i),
  setup: 'actpass',
  kandidaten: [{ adresse: { art: 'ipv4', bytes: Uint8Array.of(192, 168, 178, 23) }, port: 61234 }],
};
const VERDECKT: Beschreibung = {
  ...ANGEBOT,
  kandidaten: [{ adresse: { art: 'mdns', uuid: Uint8Array.from({ length: 16 }, (_, i) => i * 3) }, port: 54321 }],
};
// An invented page address of a typical length (the QR code size depends on it).
const SEITE = 'https://example-learning-pages.org/apps/english-app-0001/';

describe('Zugang: the ICE user and password an iPad writes into every answer', () => {
  it('is made from random bytes in this app’s format — longer than any browser’s own', () => {
    const z = zugangAus(Uint8Array.from({ length: 32 }, (_, i) => i * 37));
    expect(z.ufrag).toMatch(new RegExp(`^[A-Za-z0-9]{${UFRAG_LAENGE}}$`));
    expect(z.pwd).toMatch(new RegExp(`^[A-Za-z0-9]{${PWD_LAENGE}}$`));
    expect(zugangLesen(JSON.parse(JSON.stringify(z)))).toEqual(z);
    expect(() => zugangAus(new Uint8Array(10))).toThrow();
  });

  it('a stored one is read strictly', () => {
    expect(zugangLesen(ZUGANG)).toEqual(ZUGANG);
    for (const x of [
      undefined,
      null,
      'Ab3dEf7h',
      [ZUGANG],
      { ...ZUGANG, extra: 1 },
      { ufrag: ZUGANG.ufrag },
      { ...ZUGANG, ufrag: 'x7Qz' }, // a browser's own
      { ...ZUGANG, ufrag: 'Ab3dEf7+' },
      { ...ZUGANG, pwd: ZUGANG.pwd.slice(1) },
      { ...ZUGANG, pwd: 42 },
    ]) {
      expect(zugangLesen(x)).toBeUndefined();
    }
  });
});

describe('Die Antwort eines iPads mit seinem Zugang (munging)', () => {
  it('writes its ICE user and password and `setup:active` into the browser’s answer, nothing else changes', () => {
    const sdp = mitZugang(ANTWORT.replace('a=setup:active', 'a=setup:passive'), ZUGANG) ?? '';
    expect(sdp).toContain(`a=ice-ufrag:${ZUGANG.ufrag}\r\n`);
    expect(sdp).toContain(`a=ice-pwd:${ZUGANG.pwd}\r\n`);
    expect(sdp).toContain('a=setup:active\r\n');
    expect(sdp).not.toContain('x7Qz');
    expect(sdp.split('\r\n').length).toBe(ANTWORT.split('\r\n').length);
    expect(sdp.endsWith('\r\n')).toBe(true);
    const b = sdpLesen(sdp);
    expect(b && identitaetAus(b)).toEqual({ ...ZUGANG, fingerabdruck: sdpLesen(ANTWORT)?.fingerabdruck });
  });

  it('leaves an answer it does not understand alone (none or two of a line), and never writes a bad Zugang', () => {
    expect(mitZugang(ANTWORT.replace('a=ice-pwd:9KdLmNoPqRsTuVwXyZaBcDe0\r\n', ''), ZUGANG)).toBeUndefined();
    expect(mitZugang(ANTWORT.replace('a=setup:active', 'a=setup:active\r\na=setup:active'), ZUGANG)).toBeUndefined();
    expect(mitZugang(ANTWORT, { ufrag: 'ab', pwd: 'kurz' })).toBeUndefined();
  });
});

describe('Identität: what the host keeps of an iPad', () => {
  it('only from an answer with this app’s Zugang — a browser’s own ICE data could never be written again', () => {
    const roh = sdpLesen(ANTWORT) as Beschreibung;
    expect(identitaetAus(roh)).toBeUndefined();
    const fest = { ...roh, ...ZUGANG };
    expect(identitaetAus(fest)).toEqual({ ...ZUGANG, fingerabdruck: roh.fingerabdruck });
  });

  it('the host writes the iPad’s answer itself: its ICE data, its fingerprint, setup:active, no candidates', () => {
    const ipad: Identitaet = { ...ZUGANG, fingerabdruck: (sdpLesen(ANTWORT) as Beschreibung).fingerabdruck };
    const sdp = antwortFuer(ipad);
    const b = sdpLesen(sdp);
    expect(b).toEqual({ ...ZUGANG, fingerabdruck: ipad.fingerabdruck, setup: 'active', kandidaten: [] });
    expect(sdp).not.toContain('a=candidate');
  });

  it('is stored with the fingerprint as in an SDP and read back strictly', () => {
    const ipad: Identitaet = { ...ZUGANG, fingerabdruck: (sdpLesen(ANTWORT) as Beschreibung).fingerabdruck };
    const text = identitaetText(ipad);
    expect(text.fingerabdruck).toBe(FP);
    const gelesen = identitaetLesen(JSON.parse(JSON.stringify(text)));
    expect(gelesen && gleicheIdentitaet(gelesen, ipad)).toBe(true);
    for (const x of [
      undefined,
      { ...text, extra: 1 },
      { ...text, fingerabdruck: FP.toLowerCase() },
      { ...text, fingerabdruck: FP.slice(3) },
      { ...text, ufrag: 'x7Qz' },
      { fingerabdruck: FP, ufrag: ZUGANG.ufrag },
    ]) {
      expect(identitaetLesen(x)).toBeUndefined();
    }
    expect(gleicheIdentitaet(ipad, { ...ipad, pwd: 'Z'.repeat(PWD_LAENGE) })).toBe(false);
    expect(gleicheIdentitaet(ipad, { ...ipad, fingerabdruck: new Uint8Array(32) })).toBe(false);
  });
});

describe('Wieder-Code: the host’s standing place for one iPad', () => {
  it('is an offer with its own format byte, marked with the iPad’s ICE user — read back exactly', () => {
    const code = platzCode(ZUGANG, ANGEBOT);
    expect(code[0]).toBe(5);
    const p = platzCodeLesen(code);
    expect(p?.angebot).toEqual(ANGEBOT);
    expect(Array.from(p?.kennzeichen ?? [])).toEqual(Array.from(kennzeichen(ZUGANG.ufrag)));
    expect(nachrichtLesen(code)?.art).toBe('wieder');
  });

  it('only a rejoin code counts: an invitation, an answer or a cut code is none', () => {
    const id = Uint8Array.from([1, 2, 3, 4, 5, 6]);
    expect(platzCodeLesen(kompaktPacken('angebot', id, ANGEBOT))).toBeUndefined();
    expect(platzCodeLesen(kompaktPacken('antwort', id, ANGEBOT))).toBeUndefined();
    expect(platzCodeLesen(vollPacken('angebot', id, Uint8Array.of(1, 2, 3)))).toBeUndefined();
    const code = platzCode(ZUGANG, ANGEBOT);
    expect(platzCodeLesen(code.slice(0, -1))).toBeUndefined();
    expect(platzCodeLesen(Uint8Array.of(...code, 0))).toBeUndefined();
  });

  it('knows its iPad: another iPad sees at once that it is not for it', () => {
    const code = platzCodeLesen(platzCode(ZUGANG, ANGEBOT));
    expect(code && fuerMich(code.kennzeichen, ZUGANG)).toBe(true);
    expect(code && fuerMich(code.kennzeichen, { ...ZUGANG, ufrag: 'Zz9yXw8v' })).toBe(false);
    expect(kennzeichen('ab')).toEqual(Uint8Array.of(97, 98, 0, 0, 0, 0));
    expect(kennzeichen(ZUGANG.ufrag)).toHaveLength(ID_BYTES);
  });

  it('a code with only a *.local name was made without the camera (the host makes it again with it)', () => {
    expect(nurVerdeckt(ANGEBOT)).toBe(false);
    expect(nurVerdeckt(VERDECKT)).toBe(true);
    expect(nurVerdeckt({ ...ANGEBOT, kandidaten: [] })).toBe(true);
  });

  it('is as small as an invitation: at most 49×49 modules with a real address, 53×53 with a *.local name', () => {
    expect(qrBild(einladungsLink(SEITE, platzCode(ZUGANG, ANGEBOT)), 'L').module).toBeLessThanOrEqual(49);
    expect(qrBild(einladungsLink(SEITE, platzCode(ZUGANG, VERDECKT)), 'L').module).toBeLessThanOrEqual(53);
  });
});
