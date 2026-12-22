import { useDefter } from '../lib/gorunum';
import { DisKosesi } from './defter/parcalar';
import { parseDisNoDisplay, splitTeethFdi } from '../lib/utils';

// Şemadaki sabit konumlar (soldan sağa). Süt dişi aynı birler basamağındaki daimi dişin sütununa oturur.
const SAG_SLOTLAR = [8, 7, 6, 5, 4, 3, 2, 1];
const SOL_SLOTLAR = [1, 2, 3, 4, 5, 6, 7, 8];

/**
 * Basit FDI diş şeması: iki satır (üst / alt çene), orta hat çizgisiyle. Her satırda 16 sabit konum var;
 * yalnız ilgili dişler yazılır ama her biri kendi gerçek yerinde durur, boş konumlar silik noktadır.
 *
 *     ·  · 16 15 14 13  ·  · │ 21 22  · 24  ·  · 27  ·
 *     ───────────────────────┼───────────────────────
 *     · 47  · 45 44 43  ·  · │  · 32 33  · 35  · 37  ·
 *
 * disNo (kayıttaki metin) ya da teeth (sayı dizisi) alır. Çene / bölge adları metin olarak yanında durur.
 */
export default function DisSemasi({ disNo = '', teeth = null, color = '', size = 'sm', className = '' }) {
  const defter = useDefter();
  if (defter) return <DisKosesi disNo={teeth ? teeth.join(', ') : disNo} />;
  const parsed = teeth ? { teeth, etiketler: [] } : parseDisNoDisplay(disNo);
  const { ustSag, ustSol, altSag, altSol } = splitTeethFdi(parsed.teeth);
  const ust = ustSag.length + ustSol.length > 0;
  const alt = altSag.length + altSol.length > 0;
  if (!ust && !alt && parsed.etiketler.length === 0) return null;

  const text = size === 'xs' ? 'text-[11px] leading-[1.15rem]' : 'text-xs sm:text-[13px] leading-5';
  const slotEni = size === 'xs' ? 'w-[1.05rem]' : 'w-[1.2rem] sm:w-[1.3rem]';
  const lineColor = color ? { borderColor: color } : undefined;
  const numStyle = color ? { color } : undefined;
  const line = 'border-slate-400/70';

  // Yatay çizgi her zaman çeneler arasında: tek çene varsa da çizilir (üstte mi altta mı belli olsun)
  const Hucre = ({ list, sag, alttaCizgi, ustteCizgi }) => (
    <span
      className={`flex px-0.5 ${sag ? `border-r ${line}` : ''} ${alttaCizgi ? `border-b ${line}` : ''} ${
        ustteCizgi ? `border-t ${line}` : ''
      }`}
      style={lineColor}
    >
      {(sag ? SAG_SLOTLAR : SOL_SLOTLAR).map((konum) => {
        // Karışık dişlenmede aynı konumda daimi + süt dişi olabilir: ikisi alt alta, küçük yazılır
        const dolu = list.filter((n) => n % 10 === konum);
        return (
          <span
            key={konum}
            className={`flex shrink-0 flex-col items-center justify-center ${slotEni} ${
              dolu.length > 1 ? 'text-[9px] leading-[0.6rem]' : ''
            }`}
          >
            {dolu.length === 0 ? (
              <span aria-hidden="true" className="w-[3px] h-[3px] rounded-full bg-slate-300/65 dark:bg-slate-600/55" />
            ) : (
              dolu.map((n) => (
                <span key={n} className="font-bold tabular-nums" style={numStyle}>
                  {n}
                </span>
              ))
            )}
          </span>
        );
      })}
    </span>
  );

  return (
    <span className={`inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5 align-middle ${text} ${className}`}>
      {parsed.etiketler.length > 0 && <span className="font-semibold">{parsed.etiketler.join(', ')}</span>}
      {(ust || alt) && (
        // Çok dar ekranda şema sıkışmaz, yatay kaydırılır
        <span className="flex min-w-0 max-w-full overflow-x-auto">
          <span className="inline-grid shrink-0 grid-cols-2" title="FDI diş şeması">
            {ust && <Hucre list={ustSag} sag alttaCizgi />}
            {ust && <Hucre list={ustSol} alttaCizgi />}
            {alt && <Hucre list={altSag} sag ustteCizgi={!ust} />}
            {alt && <Hucre list={altSol} ustteCizgi={!ust} />}
          </span>
        </span>
      )}
    </span>
  );
}
