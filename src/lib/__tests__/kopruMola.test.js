import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { molaBitisi, molaKalanMs, molaYaz } from '../../../whatsapp-bridge/baglantiMolasi.mjs';

const SIMDI = Date.UTC(2026, 11, 25, 10);
const SAAT = 60 * 60 * 1000;

describe('WhatsApp bağlantıyı reddettiğinde mola', () => {
  it('403: 6 saat', () => expect(molaBitisi(403, undefined, SIMDI)).toBe(SIMDI + 6 * SAAT));
  it('402: WhatsApp’ın bildirdiği süre kadar', () =>
    expect(molaBitisi(402, { expire: '7200' }, SIMDI)).toBe(SIMDI + 2 * SAAT));
  it('402, süre bilinmiyorsa: 24 saat', () => expect(molaBitisi(402, {}, SIMDI)).toBe(SIMDI + 24 * SAAT));
  it.each([408, 428, 440, 500, 515, undefined])('%s: mola yok', (kod) => expect(molaBitisi(kod, {}, SIMDI)).toBe(0));
});

describe('mola dosyası', () => {
  let klasor;
  beforeEach(() => { klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'mola-')); });
  afterEach(() => fs.rmSync(klasor, { recursive: true, force: true }));

  it('köprü yeniden başlasa da kalan süre okunur, süre dolunca biter', () => {
    const dosya = path.join(klasor, 'mola.json');
    molaYaz(dosya, SIMDI + SAAT);
    expect(molaKalanMs(dosya, SIMDI)).toBe(SAAT);
    expect(molaKalanMs(dosya, SIMDI + 2 * SAAT)).toBe(0);
  });

  it('dosya yoksa ya da bozuksa mola yok sayılır', () => {
    const dosya = path.join(klasor, 'mola.json');
    expect(molaKalanMs(dosya, SIMDI)).toBe(0);
    fs.writeFileSync(dosya, '{bozuk');
    expect(molaKalanMs(dosya, SIMDI)).toBe(0);
  });
});
