import { parseDisNoDisplay, splitTeethFdi } from '../lib/utils';

/**
 * Basit FDI diş şeması: yalnız ilgili dişler, iki satır (üst / alt çene), orta hat çizgisiyle.
 *
 *     16 15 14 13 │ 21 22 24 27
 *     ────────────┼────────────
 *     47 45 44 43 │ 32 33 35 37
 *
 * disNo (kayıttaki metin) ya da teeth (sayı dizisi) alır. Çene / bölge adları metin olarak yanında durur.
 */
export default function DisSemasi({ disNo = '', teeth = null, color = '', size = 'sm', className = '' }) {
  const parsed = teeth ? { teeth, etiketler: [] } : parseDisNoDisplay(disNo);
  const { ustSag, ustSol, altSag, altSol } = splitTeethFdi(parsed.teeth);
  const ust = ustSag.length + ustSol.length > 0;
  const alt = altSag.length + altSol.length > 0;
  if (!ust && !alt && parsed.etiketler.length === 0) return null;

  const text = size === 'xs' ? 'text-[11px] leading-[1.15rem]' : 'text-xs sm:text-[13px] leading-5';
  const lineColor = color ? { borderColor: color } : undefined;
  const numStyle = color ? { color } : undefined;
  const line = 'border-slate-400/70';

  // Yatay çizgi her zaman çeneler arasında: tek çene varsa da çizilir (üstte mi altta mı belli olsun)
  const Hucre = ({ list, sag, alttaCizgi, ustteCizgi }) => (
    <span
      className={`flex min-w-[0.9rem] gap-x-1.5 px-1 ${sag ? `justify-end border-r ${line}` : 'justify-start'} ${
        alttaCizgi ? `border-b ${line}` : ''
      } ${ustteCizgi ? `border-t ${line}` : ''}`}
      style={lineColor}
    >
      {list.map((n) => (
        <span key={n} className="font-bold tabular-nums" style={numStyle}>
          {n}
        </span>
      ))}
    </span>
  );

  return (
    <span className={`inline-flex items-center gap-1.5 align-middle ${text} ${className}`}>
      {parsed.etiketler.length > 0 && <span className="font-semibold">{parsed.etiketler.join(', ')}</span>}
      {(ust || alt) && (
        <span className="inline-grid grid-cols-2 min-w-[2.5rem]" title="FDI diş şeması">
          {ust && <Hucre list={ustSag} sag alttaCizgi />}
          {ust && <Hucre list={ustSol} alttaCizgi />}
          {alt && <Hucre list={altSag} sag ustteCizgi={!ust} />}
          {alt && <Hucre list={altSol} ustteCizgi={!ust} />}
        </span>
      )}
    </span>
  );
}
