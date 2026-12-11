import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { einladungsSender } from '../../src/io/ton';

// A minimal AudioContext: it records resume() calls and lets a test change its state like iOS does on a lock.
class Kontext extends EventTarget {
  static letzter: Kontext;
  state: string = 'suspended';
  sampleRate = 48000;
  destination = {};
  resumes = 0;
  constructor() {
    super();
    Kontext.letzter = this;
  }
  resume() {
    this.resumes += 1;
    this.state = 'running';
    return Promise.resolve();
  }
  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
  createBuffer(_k: number, n: number) {
    return { getChannelData: () => new Float32Array(n) };
  }
  createBufferSource() {
    return { connect() {}, start() {}, stop() {}, buffer: null, loop: false };
  }
  onstatechange: (() => void) | null = null;
  wechsle(neu: string) {
    this.state = neu;
    this.onstatechange?.();
  }
}

class Seite extends EventTarget {
  visibilityState = 'visible';
}

describe('einladungsSender', () => {
  let seite: Seite;
  beforeEach(() => {
    seite = new Seite();
    vi.stubGlobal('AudioContext', Kontext);
    vi.stubGlobal('document', seite);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('resumes after an interruption (lock, app switch)', () => {
    einladungsSender();
    const ctx = Kontext.letzter;
    expect(ctx.resumes).toBe(1);
    ctx.wechsle('interrupted');
    expect(ctx.resumes).toBe(2);
    expect(ctx.state).toBe('running');
  });

  it('resumes when the page becomes visible again', () => {
    einladungsSender();
    const ctx = Kontext.letzter;
    ctx.state = 'suspended';
    seite.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.resumes).toBe(2);
  });

  it('does not resume once stopped', () => {
    const sender = einladungsSender();
    const ctx = Kontext.letzter;
    sender.stop();
    ctx.wechsle('suspended');
    seite.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.resumes).toBe(1);
  });
});
