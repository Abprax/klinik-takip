import { useState } from 'react';
import {
  FDI_LOWER,
  FDI_PRIMARY_LOWER,
  FDI_PRIMARY_UPPER,
  FDI_UPPER,
} from '../lib/constants';
import { getToothRootCount } from '../lib/utils';

/**
 * HBP destek dişi: kronu saran döküm kroşe kolu + eyere bakan oklüzal kenarda tırnak (rest).
 * Çizim eyer solda olacak şekilde; sağ için aynalanır. x0 / x1: kronun sol / sağ kenarı.
 */
function HbpKroseKolu({ x0, x1, tam }) {
  const uc = tam ? x1 - 1.5 : 18;
  const kol = `M${x0 - 7},42 Q${x0},40 ${x0 + 4},45 T${uc},44`;
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      {/* Küçük bağlayıcı: eyerden tırnağa */}
      <path d={`M${x0 - 6},50 L${x0 + 2},53`} stroke="#334155" strokeWidth="2" />
      <path d={kol} stroke="#334155" strokeWidth="3" />
      <path d={kol} stroke="#E2E8F0" strokeWidth="1.1" />
      <circle cx={x0 + 3.5} cy="53.5" r="2.2" fill="#CBD5E1" stroke="#334155" strokeWidth="1.2" />
    </g>
  );
}

/**
 * Hassas tutuculu destek dişi: kronun eyere bakan kenarından uzanan metal erkek parça (patrix)
 * ve ona oturan sarı / altın dişi matris yuvası. Çizim eyer solda olacak şekilde; sağ için aynalanır.
 */
function HassasTutucu({ x0 }) {
  return (
    <g strokeLinejoin="round">
      <path d={`M${x0 + 1},45 L-3,45 L-3,48 L${x0 + 1},48 Z`} fill="#CBD5E1" stroke="#334155" strokeWidth="0.8" />
      <path
        d="M-2.5,42.5 L-7.5,42.5 Q-9,42.5 -9,44 L-9,49 Q-9,50.5 -7.5,50.5 L-2.5,50.5"
        fill="url(#gradMatrix)"
        stroke="#854D0E"
        strokeWidth="0.9"
      />
      <circle cx="-4.6" cy="46.5" r="2.2" fill="#E2E8F0" stroke="#334155" strokeWidth="0.9" />
    </g>
  );
}

const AYNA = 'translate(36, 0) scale(-1, 1)';

function DestekTutucu({ role, x0, x1 }) {
  const side = role?.saddleSide || 'both';
  const sol = side === 'left' || side === 'both';
  const sag = side === 'right' || side === 'both';
  if (role?.tur === 'hassas') {
    return (
      <g>
        {sol && <HassasTutucu x0={x0} />}
        {sag && (
          <g transform={AYNA}>
            <HassasTutucu x0={x0} />
          </g>
        )}
      </g>
    );
  }
  const tam = side !== 'both';
  return (
    <g>
      {sol && <HbpKroseKolu x0={x0} x1={x1} tam={tam} />}
      {sag && (
        <g transform={AYNA}>
          <HbpKroseKolu x0={x0} x1={x1} tam={tam} />
        </g>
      )}
    </g>
  );
}

/**
 * Diş kutusunun dikey ölçüleri. Diş butonu ile çene genişliğindeki protez katmanı (kaide + bar) aynı
 * sınıfları kullanır; böylece katman her ekran boyutunda diş çizimleriyle birebir aynı banda oturur.
 */
const DIS_KUTUSU = {
  lg: {
    pad: 'p-1 xl:p-1.5 2xl:p-2',
    padY: 'py-1 xl:py-1.5 2xl:py-2',
    svgH: 'h-16 sm:h-[72px] xl:h-[82px] 2xl:h-[96px]',
    label: 'text-xs xl:text-sm 2xl:text-[15px] font-extrabold leading-none',
    labelGapUst: 'mb-1 xl:mb-1.5',
    labelGapAlt: 'mt-1 xl:mt-1.5',
    gap: 'gap-1 xl:gap-1.5 2xl:gap-2',
    // Sütun aralığının yarısı kadar iki yana taşar: her sütun tam 100 birim, diş merkezi i * 100 + 50
    yarimGap: '-inset-x-0.5 xl:-inset-x-[3px] 2xl:-inset-x-1',
  },
  default: {
    pad: 'p-0.5',
    padY: 'py-0.5',
    svgH: 'h-12 sm:h-14',
    label: 'text-[11px] font-bold leading-none',
    labelGapUst: 'mb-0.5',
    labelGapAlt: 'mt-0.5',
    gap: 'gap-1',
    yarimGap: '-inset-x-0.5',
  },
};
const disKutusu = (size) => DIS_KUTUSU[size] || DIS_KUTUSU.default;

/**
 * Bitişik eyer aralığının [a, b] tek parça festonlu kaidesi (üst çene; alt çenede aynalanır).
 * Feston diş aralarında y = 33'e iner, her dişin ortasında boyna doğru kavislenir.
 */
function kaidePath([a, b]) {
  const x0 = a * 100 + 4;
  const x1 = (b + 1) * 100 - 4;
  let d = `M${x0},8 Q${x0},2 ${x0 + 8},2 L${x1 - 8},2 Q${x1},2 ${x1},8 L${x1},33`;
  for (let i = b; i >= a; i -= 1) d += ` Q${i * 100 + 50},25 ${i === a ? x0 : i * 100},33`;
  return `${d} Z`;
}

/**
 * Vakumlu totalin kenar mührü: kaidenin gingival dış kenarı boyunca mavi şerit + kesikli iç mühür çizgisi
 * (üst çene; alt çenede kaideyle birlikte aynalanır). Normal totalden tek bakışta ayırır.
 */
function VakumMuhru({ aralik: [a, b] }) {
  const x0 = a * 100 + 4;
  const x1 = (b + 1) * 100 - 4;
  return (
    <g>
      <path
        d={`M${x0},9.5 L${x0},8 Q${x0},2 ${x0 + 8},2 L${x1 - 8},2 Q${x1},2 ${x1},8 L${x1},9.5 Z`}
        fill="#38BDF8"
        fillOpacity="0.22"
      />
      <path
        d={`M${x0 + 6},9.5 L${x1 - 6},9.5`}
        fill="none"
        className="stroke-[#0284C7] dark:stroke-[#38BDF8]"
        strokeWidth="1.2"
        strokeDasharray="6 4"
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

/**
 * Hareketli protezin çene genişliğindeki katmanı (dişlerin arkasında): eyer başına tek parça kaide,
 * kısmi protezde eyerleri birleştiren metal döküm palatal / lingual bar, vakumlu totalde kenar mührü.
 */
function ProtezKatmani({ araliklar, barVar, isUpper, size, tur }) {
  if (araliklar.length === 0) return null;
  const k = disKutusu(size);
  const etiketYeri = (
    <span className={`invisible ${k.label} ${isUpper ? k.labelGapUst : k.labelGapAlt}`}>0</span>
  );
  const barlar = barVar
    ? araliklar.slice(1).map(([a], i) => {
        const x1 = (araliklar[i][1] + 1) * 100 - 18;
        const x2 = a * 100 + 18;
        return `M${x1},18 Q${(x1 + x2) / 2},0 ${x2},18`;
      })
    : [];
  return (
    <div
      className={`pointer-events-none absolute inset-y-0 ${k.yarimGap} z-0 flex flex-col justify-between border-y border-transparent ${k.padY}`}
      aria-hidden="true"
    >
      {isUpper && etiketYeri}
      <svg
        viewBox="0 0 1600 62"
        preserveAspectRatio="none"
        className={`block w-full shrink-0 ${k.svgH} overflow-visible`}
      >
        <g transform={isUpper ? undefined : 'translate(0, 62) scale(1, -1)'}>
          {barlar.map((d) => (
            <g key={d} fill="none" strokeLinecap="round">
              <path d={d} stroke="#334155" strokeWidth="7" vectorEffect="non-scaling-stroke" />
              <path d={d} stroke="url(#gradChrome)" strokeWidth="5" vectorEffect="non-scaling-stroke" />
              <path d={d} stroke="#F8FAFC" strokeOpacity="0.7" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          {araliklar.map((aralik) => (
            <path
              key={aralik[0]}
              d={kaidePath(aralik)}
              fill="#F472B6"
              fillOpacity="0.38"
              stroke="#BE185D"
              strokeWidth="1.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {tur === 'vakumlu_total' && araliklar.map((aralik) => <VakumMuhru key={aralik[0]} aralik={aralik} />)}
        </g>
      </svg>
      {!isUpper && etiketYeri}
    </div>
  );
}

/**
 * dentureProps: { isSaddle, tur } — hareketli protezin eyer dişi: köksüz yapay diş (doğal diş ve X
 *   çizilmez). Pembe kaide burada değil, çene genişliğindeki ProtezKatmani'nda tek parça çizilir.
 * destekRole: { tur: 'hbp' | 'hassas', saddleSide: 'left' | 'right' | 'both' } — destek dişindeki tutucu.
 * Anamnez yoluyla eksik diş (extractedSource 'anamnez') hiç çizilmez; klinikte çekilen diş soluk + X.
 */
export function AnatomicalToothSvg({ num, toothState, isUpper, size = 'default', dentureProps = null, destekRole = null }) {
  const st = toothState || {};
  const unit = num % 10;
  const roots = getToothRootCount(num);
  const svgCls = `w-full ${disKutusu(size).svgH} overflow-visible`;
  const isSaddle = dentureProps?.isSaddle === true;
  const jawTransform = isUpper ? undefined : 'translate(0, 62) scale(1, -1)';

  // Anamnezden eksik (klinikten önce çekilmiş) diş: hiç çizilmez, yalnız yer tutucu boş alan
  if (!isSaddle && st.extracted && st.extractedSource === 'anamnez') {
    return <svg viewBox="0 0 36 62" className={svgCls} aria-hidden="true" />;
  }

  let rootPaths = null;
  let canalLines = null;
  let crownPathD = '';
  let cervicalD = '';
  let fillingPathD = '';
  // Kronun yatay sınırları (tutucu çizimleri için)
  let crownX0 = 5;
  let crownX1 = 31;

  if (roots === 3) {
    rootPaths = (
      <>
        <path d="M7,33 C6,22 5,11 7,5 C8,3 10,4 11,8 L14,29 Z" />
        <path d="M14,32 C15,20 16,9 18,3 C20,3 21,9 22,32 Z" />
        <path d="M22,29 L25,8 C26,4 28,3 29,5 C31,11 30,22 29,33 Z" />
      </>
    );
    canalLines = (
      <>
        <path d="M11,33 Q9,20 8,6" fill="none" />
        <path d="M18,33 Q18,18 18,4" fill="none" />
        <path d="M25,33 Q27,20 28,6" fill="none" />
      </>
    );
    crownPathD =
      'M6,32 C5,37 4,46 6,52 C8,56 12,56 15,54 C17,53 19,53 21,54 C24,56 28,56 30,52 C32,46 31,37 30,32 C24,30 12,30 6,32 Z';
    cervicalD = 'M7,32 Q18,35 29,32';
    fillingPathD =
      'M11,39 C14,37 22,37 25,39 C26,42 25,48 22,49 C19,50 17,50 14,49 C11,48 10,42 11,39 Z';
  } else if (roots === 2) {
    rootPaths = (
      <path d="M7,33 C7,21 7,10 9,4 C11,3 13,5 14,12 L17,27 Q18,24 19,27 L22,12 C23,5 25,3 27,4 C29,10 29,21 29,33 Z" />
    );
    canalLines = (
      <>
        <path d="M13,33 Q11,19 10,6" fill="none" />
        <path d="M23,33 Q25,19 26,6" fill="none" />
      </>
    );
    crownPathD =
      'M6,32 C5,38 5,47 7,52 C9,56 14,56 18,54 C22,56 27,56 29,52 C31,47 31,38 30,32 C24,30 12,30 6,32 Z';
    cervicalD = 'M7,32 Q18,35 29,32';
    fillingPathD =
      'M11,39 C14,37 22,37 25,39 C26,43 24,49 18,49 C12,49 10,43 11,39 Z';
  } else if (unit === 4 || unit === 5) {
    rootPaths = (
      <path d="M11,33 C12,21 14,10 17,4 C18,2 19,2 20,4 C22,10 24,21 25,33 Z" />
    );
    canalLines = <path d="M18,33 Q18,18 18,5" fill="none" />;
    crownX0 = 9;
    crownX1 = 27;
    crownPathD =
      'M10,32 C9,38 8,46 10,52 C12,55 15,56 18,54 C21,56 24,55 26,52 C28,46 27,38 26,32 C22,30 14,30 10,32 Z';
    cervicalD = 'M11,32 Q18,35 25,32';
    fillingPathD =
      'M13,39 C16,37 20,37 23,39 C23,44 21,49 18,49 C15,49 13,44 13,39 Z';
  } else if (unit === 3) {
    rootPaths = (
      <path d="M11,33 C12,20 14,9 17,2 C18,1 19,1 20,2 C22,9 24,20 25,33 Z" />
    );
    canalLines = <path d="M18,33 Q18,17 18,4" fill="none" />;
    crownX0 = 10;
    crownX1 = 26;
    crownPathD =
      'M11,32 C10,39 10,46 13,51 L18,57 L23,51 C26,46 26,39 25,32 C21,30 15,30 11,32 Z';
    cervicalD = 'M11,32 Q18,35 25,32';
    fillingPathD =
      'M14,38 C16,37 20,37 22,38 C22,44 20,48 18,49 C16,48 14,44 14,38 Z';
  } else {
    const isWide = isUpper && unit === 1;
    const xL = isWide ? 9 : 11;
    const xR = isWide ? 27 : 25;
    rootPaths = (
      <path
        d={`M${xL + 1},33 C${xL + 2},21 15,10 17,4 C18,2 19,2 19,4 C21,10 ${xR - 2},21 ${xR - 1},33 Z`}
      />
    );
    canalLines = <path d="M18,33 Q18,18 18,5" fill="none" />;
    crownX0 = xL - 1;
    crownX1 = xR + 1;
    crownPathD = `M${xL},32 C${xL - 1},39 ${xL - 1},48 ${xL},53 C${xL + 2},56 ${xR - 2},56 ${xR},53 C${xR + 1},48 ${xR + 1},39 ${xR},32 C22,30 14,30 ${xL},32 Z`;
    cervicalD = `M${xL + 1},32 Q18,35 ${xR - 1},32`;
    fillingPathD =
      'M14,38 C16,37 20,37 22,38 C22,44 21,49 18,49 C15,49 14,44 14,38 Z';
  }

  const fillingColor = st.filling === 'estetik' ? '#06B6D4' : '#0284C7';
  const fillingStroke = st.filling === 'kuafaj' ? '#EAB308' : '#0369A1';
  const fillingStrokeW = st.filling === 'kuafaj' ? '1.8' : '0.8';
  const isDeliveredCrown = st.crown === 'delivered';

  // Hareketli protezin eyer dişi: köksüz yapay protez kronu (kaide çene katmanında)
  if (isSaddle) {
    const gumStroke = '#BE185D';
    return (
      <svg viewBox="0 0 36 62" className={svgCls}>
        <g transform={jawTransform}>
          <path
            d={crownPathD}
            fill="url(#gradDentureTooth)"
            stroke={gumStroke}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d={cervicalD} fill="none" stroke={gumStroke} strokeOpacity="0.45" strokeWidth="0.7" />
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 36 62" className={svgCls}>
      <g
        transform={jawTransform}
        opacity={st.extracted ? 0.2 : st.impacted ? 0.75 : 1}
      >
        {!st.implant && !st.pontic && (
          <g
            fill="url(#gradRoot)"
            stroke={st.radix ? '#B45309' : st.impacted ? '#7C3AED' : '#78716C'}
            strokeWidth={st.radix ? '1.6' : '1.15'}
            strokeDasharray={st.impacted ? '2.5,2' : undefined}
            strokeLinejoin="round"
          >
            {rootPaths}
          </g>
        )}

        {st.implant && (
          <g>
            <path
              d="M13,32 L13.8,9 Q14,5 18,5 Q22,5 22.2,9 L23,32 Z"
              fill="url(#gradImplant)"
              stroke="#475569"
              strokeWidth="1"
            />
            <path
              d="M12.5,11 L23.5,12.5 M12.5,15.5 L23.5,17 M12.8,20 L23.2,21.5 M13,24.5 L23,26 M13.2,28.5 L22.8,30"
              stroke="#334155"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          </g>
        )}

        {st.canal && (
          <g
            stroke={st.canal === 'in_progress' ? '#F97316' : '#EF4444'}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeDasharray={st.canal === 'in_progress' ? '2.5,2' : undefined}
          >
            {canalLines}
          </g>
        )}

        {!st.pontic && (
          <g
            fill="url(#gradCrown)"
            stroke={st.impacted ? '#7C3AED' : '#64748B'}
            strokeWidth="1.2"
            strokeDasharray={st.impacted ? '2.5,2' : undefined}
            opacity={st.radix ? 0.16 : 1}
            strokeLinejoin="round"
          >
            <path d={crownPathD} />
            <path d={cervicalD} fill="none" stroke="#94A3B8" strokeWidth="0.7" />
          </g>
        )}

        {st.radix && !st.pontic && (
          <path
            d="M9,34 L14,31 L18,35 L23,31 L27,34"
            fill="none"
            stroke="#B45309"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {st.post && (
          <rect
            x="16.7"
            y="13"
            width="2.6"
            height="27"
            rx="1"
            fill="#6D28D9"
            stroke="#4C1D95"
            strokeWidth="0.6"
          />
        )}

        {st.filling && (
          <path
            d={fillingPathD}
            fill={fillingColor}
            stroke={fillingStroke}
            strokeWidth={fillingStrokeW}
          />
        )}

        {st.crown && (
          <g
            fill={isDeliveredCrown ? 'url(#gradProsthetic)' : 'rgba(37,99,235,0.16)'}
            fillOpacity={isDeliveredCrown ? 0.92 : 1}
            stroke={isDeliveredCrown ? '#1D4ED8' : '#2563EB'}
            strokeWidth={isDeliveredCrown ? 1.2 : 1.5}
            strokeDasharray={isDeliveredCrown ? undefined : '3,2'}
          >
            <path d={crownPathD} />
            {(st.bridgeLeft || st.pontic) && (
              <line x1="-3" y1="42" x2="7" y2="42" stroke={isDeliveredCrown ? '#1D4ED8' : '#2563EB'} strokeWidth="2.4" strokeDasharray="none" />
            )}
            {(st.bridgeRight || st.pontic) && (
              <line x1="29" y1="42" x2="39" y2="42" stroke={isDeliveredCrown ? '#1D4ED8' : '#2563EB'} strokeWidth="2.4" strokeDasharray="none" />
            )}
          </g>
        )}
      </g>

      {destekRole && !st.extracted && (
        <g transform={jawTransform}>
          <DestekTutucu role={destekRole} x0={crownX0} x1={crownX1} />
        </g>
      )}

      {st.extracted && (
        <g stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round">
          <line x1="7" y1="12" x2="29" y2="50" />
          <line x1="29" y1="12" x2="7" y2="50" />
        </g>
      )}
    </svg>
  );
}

function renderToothOverlayBadge(tState, isUpper, size) {
  if (!tState) return null;
  const posCls = isUpper ? 'bottom-0 -left-0.5' : 'top-0 -left-0.5';
  const textCls =
    size === 'lg' ? 'text-[11px] sm:text-xs px-1.5 py-0.5 rounded-md' : 'text-[9.5px] px-1 py-0.5 rounded';
  const baseCls = `absolute ${posCls} ${textCls} font-extrabold leading-none ring-1 ring-white shadow-xs`;
  if (tState.ponticType) {
    return (
      <span
        className={`${baseCls} ${
          tState.ponticType === 'G' ? 'bg-indigo-600 text-white' : 'bg-amber-600 text-white'
        }`}
      >
        {tState.ponticType}
      </span>
    );
  }
  if (tState.impacted) {
    return <span className={`${baseCls} bg-purple-600 text-white`}>Göm</span>;
  }
  if (tState.radix) {
    return <span className={`${baseCls} bg-amber-700 text-white`}>Kök</span>;
  }
  return null;
}

export function OdontogramLegend({ size = 'default' }) {
  return (
    <div
      className={
        size === 'lg'
          ? 'flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm font-medium text-slate-700 pt-3 border-t border-slate-200/80'
          : 'flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-[13px] font-medium text-slate-700 pt-2 border-t border-slate-200/80'
      }
    >
      <span className="inline-flex items-center gap-1.5">
        <span className="w-3 h-3 rounded-sm bg-[#2563EB] inline-block" /> Mavi Kuron: Kron/Protez
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="w-3 h-3 rounded-sm bg-[#EF4444] inline-block" /> Kırmızı Kök: Kanal
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="w-3 h-3 rounded-sm bg-[#6D28D9] inline-block" /> Mor: Post
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="w-3 h-3 rounded-sm bg-[#0284C7] inline-block" /> Mavi Orta: Dolgu
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="w-3 h-3 rounded-sm bg-slate-500 inline-block" /> Vida: İmplant
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[11px] font-bold leading-none">G</span> Gövde
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[11px] font-bold leading-none">K</span> Kanat
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="px-1.5 py-0.5 rounded bg-purple-600 text-white text-[11px] font-bold leading-none">Göm</span> Gömülü
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="px-1.5 py-0.5 rounded bg-amber-700 text-white text-[11px] font-bold leading-none">Kök</span> Kök Artığı
      </span>
      <span className="inline-flex items-center gap-1.5" title="Klinikte çekilen diş: soluk diş üzerinde X">
        <span className="text-sm font-extrabold text-rose-600">X</span> Klinik Çekimi
      </span>
      <span className="inline-flex items-center gap-1.5" title="Klinikten önce çekilmiş (anamnez) diş: hiç çizilmez">
        <span className="w-3.5 h-3.5 rounded-sm border border-dashed border-slate-300 bg-slate-50 inline-block" /> Anamnez Eksik Diş
      </span>
      <span className="inline-flex items-center gap-1.5">
        <svg viewBox="0 0 24 14" className="w-6 h-3.5" aria-hidden="true">
          <path d="M1,1 L23,1 L23,9 Q18,5 12,9 Q6,5 1,9 Z" fill="#F472B6" fillOpacity="0.36" stroke="#BE185D" strokeWidth="1" />
          <path d="M3,8 Q6,6 9,8 L8.5,13 L3.5,13 Z M15,8 Q18,6 21,8 L20.5,13 L15.5,13 Z" fill="#FFF7ED" stroke="#BE185D" strokeWidth="0.8" />
        </svg>
        Festonlu Hareketli Protez
      </span>
      <span className="inline-flex items-center gap-1.5" title="Vakumlu total: kaidenin dış kenarında mavi vakum mührü">
        <svg viewBox="0 0 24 14" className="w-6 h-3.5" aria-hidden="true">
          <path d="M1,1 L23,1 L23,9 Q18,5 12,9 Q6,5 1,9 Z" fill="#F472B6" fillOpacity="0.36" stroke="#BE185D" strokeWidth="1" />
          <path d="M1.5,1.5 L22.5,1.5 L22.5,4 L1.5,4 Z" fill="#38BDF8" fillOpacity="0.45" />
          <path d="M2,4 L22,4" fill="none" className="stroke-[#0284C7] dark:stroke-[#38BDF8]" strokeWidth="0.9" strokeDasharray="2.5 1.5" />
          <path d="M3,8 Q6,6 9,8 L8.5,13 L3.5,13 Z M15,8 Q18,6 21,8 L20.5,13 L15.5,13 Z" fill="#FFF7ED" stroke="#BE185D" strokeWidth="0.8" />
        </svg>
        Vakumlu Total
      </span>
      <span className="inline-flex items-center gap-1.5">
        <svg viewBox="0 0 24 14" className="w-6 h-3.5" aria-hidden="true">
          <path d="M1,6 Q8,4 12,8 T23,7" fill="none" stroke="#334155" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M1,6 Q8,4 12,8 T23,7" fill="none" stroke="#E2E8F0" strokeWidth="0.9" strokeLinecap="round" />
          <circle cx="5" cy="11" r="2" fill="#CBD5E1" stroke="#334155" strokeWidth="1" />
        </svg>
        HBP Metal Kroşe &amp; Tırnak
      </span>
      <span className="inline-flex items-center gap-1.5">
        <svg viewBox="0 0 24 14" className="w-6 h-3.5" aria-hidden="true">
          <rect x="12" y="5.5" width="10" height="3" fill="#CBD5E1" stroke="#334155" strokeWidth="0.7" />
          <path d="M12,2.5 L5,2.5 Q3,2.5 3,4.5 L3,9.5 Q3,11.5 5,11.5 L12,11.5" fill="url(#gradMatrix)" stroke="#854D0E" strokeWidth="0.9" />
          <circle cx="8.5" cy="7" r="2.4" fill="#E2E8F0" stroke="#334155" strokeWidth="0.8" />
        </svg>
        Hassas Erkek–Dişi Tutucu
      </span>
    </div>
  );
}

function isToothInArchOrQuadrant(num, selectedArch, isUpper) {
  if (!selectedArch) return false;
  if (selectedArch === 'Tüm Çene (Alt + Üst)' || selectedArch === 'Tüm Çene') return true;
  if (selectedArch === 'Üst Çene') return isUpper;
  if (selectedArch === 'Alt Çene') return !isUpper;
  const q = Math.floor(num / 10);
  if (selectedArch === 'Sağ Üst (1. Bölge)') return q === 1 || q === 5;
  if (selectedArch === 'Sol Üst (2. Bölge)') return q === 2 || q === 6;
  if (selectedArch === 'Sol Alt (3. Bölge)') return q === 3 || q === 7;
  if (selectedArch === 'Sağ Alt (4. Bölge)') return q === 4 || q === 8;
  return false;
}

export default function Odontogram({
  mode = 'interactive',
  size = 'default',
  odontogramMap = {},
  filmToothCounts = {},
  selectedTeeth = [],
  selectedArch = '',
  activeToothFilter = null,
  showPrimaryTeeth = false,
  showQuadrants = false,
  allowedTeeth = null,
  disabledToothHint = '',
  onDisabledToothClick = null,
  onTogglePrimary,
  onToggleTooth,
  onSelectArch,
  onClearTeeth,
  onDetailToothClick,
  implantOzetleri = {},
  // Detay modunda dişin altına/üstüne renkli şerit (ör. protez vakası rengi): { [num]: { color, title } }
  toothMarkers = {},
  // Hareketli protez: { ust: [{ tur, color, label, bitisLabel, title, teeth: Set, bitis, anamnez }], alt: [...] }
  // — eyer dişleri festonlu diş eti + protez dişi, kısmi protezde eyerler arası metal bar, çene rozeti
  protezBantlari = null,
  // Hareketli protezin destek dişleri: { [num]: { tur: 'hbp' | 'hassas', color, title, saddleSide } }
  destekIsaretleri = {},
}) {
  const [hoveredTooth, setHoveredTooth] = useState(null);
  const isLg = size === 'lg';
  const allowedSet =
    allowedTeeth === null || allowedTeeth === undefined
      ? null
      : allowedTeeth instanceof Set
      ? allowedTeeth
      : new Set(allowedTeeth);

  // Hareketli protez (çene başına): bitişik eyer aralıkları (sütun no), kısmi protezde eyerler arası metal
  // bar ve bar altında kalan dişler (arkadaki bar kesintisiz görünsün diye zemini saydam)
  const kutu = disKutusu(size);
  const jawGridCls = `grid grid-cols-16 ${kutu.gap}`;
  const computeJawProtez = (cene, jaw) => {
    const bant = protezBantlari?.[cene]?.[0] || null;
    if (!bant || !(bant.teeth instanceof Set)) return { bant: null, araliklar: [], barVar: false, barSpan: new Set() };
    const araliklar = [];
    jaw.forEach((n, i) => {
      if (!bant.teeth.has(n)) return;
      const son = araliklar[araliklar.length - 1];
      if (son && son[1] === i - 1) son[1] = i;
      else araliklar.push([i, i]);
    });
    const barVar = (bant.tur === 'hbp' || bant.tur === 'hassas') && araliklar.length > 1;
    const barSpan = new Set(barVar ? jaw.slice(araliklar[0][0], araliklar[araliklar.length - 1][1] + 1) : []);
    return { bant, araliklar, barVar, barSpan };
  };
  const jawProtez = { ust: computeJawProtez('ust', FDI_UPPER), alt: computeJawProtez('alt', FDI_LOWER) };

  const dentureInfo = (num, isUpper) => {
    const { bant } = jawProtez[isUpper ? 'ust' : 'alt'];
    return bant?.teeth.has(num) ? { isSaddle: true, tur: bant.tur || '' } : null;
  };
  const destekRoleOf = (num) => {
    const d = destekIsaretleri?.[num];
    if (!d || (d.tur !== 'hbp' && d.tur !== 'hassas')) return null;
    return { tur: d.tur, saddleSide: d.saddleSide || 'both' };
  };

  const PROTEZ_ROZET = {
    hbp: 'HBP',
    hassas: 'HASSAS TUTUCU',
    total: 'TOTAL',
    vakumlu_total: 'VAKUMLU TOTAL',
    immediat: 'İMMEDİAT',
  };
  // Çenenin dış kenarında kompakt protez rozeti (diş numaralarının üstüne binmez)
  const renderProtezRozet = (cene) => {
    const { bant } = jawProtez[cene];
    if (!bant) return null;
    const vakumlu = bant.tur === 'vakumlu_total';
    const ad = PROTEZ_ROZET[bant.tur] || String(bant.label || '').toLocaleUpperCase('tr-TR');
    return (
      <div className="flex items-center gap-1.5 px-0.5">
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border bg-white text-[10px] sm:text-[11px] font-extrabold tracking-wide leading-none"
          style={{ color: '#BE185D', borderColor: vakumlu ? '#0284C7' : bant.color || '#F9A8D4' }}
          title={bant.title}
        >
          <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: vakumlu ? '#38BDF8' : bant.color || '#F472B6' }} />
          {ad}
          {bant.bitisLabel && <span className="font-bold text-slate-500">· {bant.bitisLabel}</span>}
          {bant.anamnez && <span className="font-semibold text-slate-400">· anamnez</span>}
        </span>
      </div>
    );
  };

  // Diş sırası + (varsa) arkada hareketli protez katmanı: tek parça kaide ve metal bar
  const renderJawWithProsthesis = (cene, jaw, isUpper) => {
    const { bant, araliklar, barVar } = jawProtez[cene];
    return (
      <div className="relative">
        <ProtezKatmani araliklar={araliklar} barVar={barVar} isUpper={isUpper} size={size} tur={bant?.tur || ''} />
        <div className={`${jawGridCls} relative z-[1]`}>{jaw.map((n) => renderToothButton(n, false, isUpper))}</div>
      </div>
    );
  };

  const renderToothButton = (num, isPrimary, isUpper) => {
    // Tam protezli çenede protezin kapsamadığı, hiçbir kaydı olmayan diş (ör. 8'ler) ağızda yok sayılır
    const tamProtezTuru = isPrimary ? '' : jawProtez[isUpper ? 'ust' : 'alt'].bant?.tur || '';
    const tState =
      odontogramMap[num] ||
      (['total', 'vakumlu_total'].includes(tamProtezTuru) ? { extracted: true, extractedSource: 'anamnez' } : null);
    const history = tState?.history || [];
    const filmCount = filmToothCounts[num] || 0;
    const padCls = `${kutu.pad} ${isLg ? 'rounded-xl' : 'rounded-lg'}`;
    const primaryWidthCls = isLg ? 'w-11 xl:w-13 2xl:w-15 ' : 'w-9 ';
    const labelTextCls = kutu.label;
    const labelGapCls = isUpper ? kutu.labelGapUst : kutu.labelGapAlt;
    const dentureProps = isPrimary ? null : dentureInfo(num, isUpper);
    const destekRole = isPrimary || dentureProps ? null : destekRoleOf(num);
    // Anamnezden eksik diş (üzerinde köprü gövdesi / implant / protez eyeri yok): sade boş yuva
    const anamnezBos =
      !dentureProps &&
      Boolean(tState?.extracted) &&
      tState?.extractedSource === 'anamnez' &&
      !tState?.pontic &&
      !tState?.implant;
    const badgeEl = dentureProps ? null : renderToothOverlayBadge(tState, isUpper, size);
    const toothSvg = (
      <AnatomicalToothSvg
        num={num}
        toothState={tState}
        isUpper={isUpper}
        size={size}
        dentureProps={dentureProps}
        destekRole={destekRole}
      />
    );

    if (mode === 'detail') {
      const count = history.length + filmCount;
      const isActive = activeToothFilter === num;
      const barArkasi = !isPrimary && jawProtez[isUpper ? 'ust' : 'alt'].barSpan.has(num);
      const zemin = barArkasi ? 'bg-transparent' : 'bg-white';
      const imlec = count > 0 ? 'cursor-pointer' : 'cursor-default';
      let cls = `tooth-btn relative flex flex-col items-center justify-between ${padCls} border select-none ${
        isPrimary ? primaryWidthCls : 'w-full '
      }`;
      if (isActive) {
        cls += 'border-emerald-600 ring-2 ring-emerald-500 bg-emerald-50 cursor-pointer';
      } else if (dentureProps) {
        // Çerçevesiz: arkadaki tek parça kaide 14 ayrı kutuya bölünmesin
        cls += `border-transparent bg-transparent ${
          count > 0 ? 'hover:border-rose-400/70 hover:bg-rose-500/10 ' : ''
        }${imlec}`;
      } else if (anamnezBos) {
        cls += `border-dashed border-slate-200/80 bg-slate-50/40 ${count > 0 ? 'hover:border-emerald-500 ' : ''}${imlec}`;
      } else if (destekRole) {
        cls += `${
          destekRole.tur === 'hassas' ? 'border-amber-500 ring-1 ring-amber-300' : 'border-slate-500 ring-1 ring-slate-300'
        } ${zemin} ${count > 0 ? 'hover:border-emerald-500 ' : ''}${imlec}`;
      } else if (count > 0) {
        cls += `border-teal-300 ${zemin} hover:border-emerald-500 cursor-pointer`;
      } else {
        cls += `border-slate-200 ${barArkasi ? 'bg-transparent' : 'bg-slate-50/70'} opacity-75 cursor-default`;
      }
      const label = (
        <span
          className={`${labelTextCls} ${labelGapCls} ${
            isActive
              ? 'text-emerald-700'
              : dentureProps
              ? 'text-rose-700'
              : anamnezBos
              ? 'text-slate-400'
              : count > 0
              ? 'text-slate-700'
              : 'text-slate-400'
          }`}
        >
          {num}
        </span>
      );
      const svg = (
        <div className="relative w-full">
          {toothSvg}
          {badgeEl}
        </div>
      );
      // Ağızdaki implantın markası ve ölçüsü en üstte (tıklayınca diş penceresinde tüm bilgisi)
      const implantOzeti = implantOzetleri[num];
      const combinedHistory = [
        ...(implantOzeti ? [`🔩 İmplant: ${implantOzeti}`] : []),
        ...(destekIsaretleri?.[num]?.title ? [`🔗 ${destekIsaretleri[num].title}`] : []),
        ...history,
        ...(filmCount > 0 ? [`📷 ${filmCount} Radyografi Filmi`] : []),
      ];

      return (
        <button
          key={num}
          type="button"
          onClick={() => count > 0 && onDetailToothClick && onDetailToothClick(num)}
          onMouseEnter={() => count > 0 && setHoveredTooth({ num, history: combinedHistory })}
          onMouseLeave={() => setHoveredTooth(null)}
          title={count > 0 ? combinedHistory.join(' | ') : undefined}
          className={cls}
        >
          {filmCount > 0 && (
            <span
              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-sky-500 ring-1 ring-white z-10"
              title={`${filmCount} film`}
            />
          )}
          {toothMarkers[num] && (
            <span
              className={`absolute left-1 right-1 h-1 rounded-full z-10 ${isUpper ? 'bottom-0.5' : 'top-0.5'}`}
              style={{ backgroundColor: toothMarkers[num].color }}
              title={toothMarkers[num].title || undefined}
            />
          )}
          {isUpper ? (
            <>
              {label}
              {svg}
            </>
          ) : (
            <>
              {svg}
              {label}
            </>
          )}
        </button>
      );
    }

    const isSel = selectedTeeth.includes(num);
    const isDisallowed = allowedSet !== null && !allowedSet.has(num);
    const barZemin = !isPrimary && jawProtez[isUpper ? 'ust' : 'alt'].barSpan.has(num) ? 'bg-transparent' : 'bg-white';
    const archHl = !isDisallowed && isToothInArchOrQuadrant(num, selectedArch, isUpper);

    let cls = `tooth-btn relative flex flex-col items-center justify-between ${padCls} border select-none ${
      isPrimary ? primaryWidthCls : 'w-full '
    }`;
    if (isSel && isDisallowed) {
      cls += 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-50/70 cursor-pointer';
    } else if (isDisallowed) {
      cls += `${
        dentureProps ? 'border-transparent bg-transparent' : 'border-slate-200 bg-slate-100/70'
      } opacity-35 cursor-not-allowed`;
    } else if (isSel) {
      cls += 'border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-50/60 cursor-pointer';
    } else if (archHl) {
      cls += 'border-teal-400 ring-1 ring-teal-400 bg-teal-50/60 cursor-pointer';
    } else if (dentureProps) {
      cls += 'border-transparent bg-transparent hover:border-rose-400/70 hover:bg-rose-500/10 cursor-pointer';
    } else if (allowedSet !== null) {
      cls += `border-teal-300 ${anamnezBos ? 'border-dashed ' : ''}bg-teal-50/35 hover:border-teal-500 cursor-pointer`;
    } else if (anamnezBos) {
      cls += 'border-dashed border-slate-200/80 bg-slate-50/40 hover:border-teal-400 cursor-pointer';
    } else {
      cls += `border-slate-200 ${barZemin} hover:border-teal-400 cursor-pointer`;
    }

    const label = (
      <span
        className={`${labelTextCls} ${labelGapCls} ${
          isSel && isDisallowed
            ? 'text-rose-700'
            : isSel
            ? 'text-emerald-700'
            : isDisallowed || anamnezBos
            ? 'text-slate-400'
            : 'text-slate-700'
        }`}
      >
        {num}
      </span>
    );
    const svg = (
      <div className="relative w-full">
        {toothSvg}
        {badgeEl}
      </div>
    );
    const toothTitle =
      isDisallowed && disabledToothHint
        ? history.length > 0
          ? `${disabledToothHint} (${num}: ${history.join(', ')})`
          : disabledToothHint
        : history.length > 0
        ? `${num}: ${history.join(', ')}`
        : undefined;

    return (
      <button
        key={num}
        type="button"
        onClick={() => {
          if (isDisallowed && !isSel) {
            onDisabledToothClick?.(num);
            return;
          }
          onToggleTooth && onToggleTooth(num);
        }}
        onMouseEnter={() => history.length > 0 && setHoveredTooth({ num, history })}
        onMouseLeave={() => setHoveredTooth(null)}
        title={toothTitle}
        className={cls}
      >
        {isUpper ? (
          <>
            {label}
            {svg}
          </>
        ) : (
          <>
            {svg}
            {label}
          </>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-3.5">
      {mode === 'interactive' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-slate-700">
                FDI Diş Şeması &amp; Çene Kısayolları
              </span>
              {Object.keys(odontogramMap || {}).length > 0 && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                  Kayıtlı ağız durumu yüklendi
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onTogglePrimary}
              className="text-xs sm:text-sm font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-3 py-1.5 rounded-xl transition"
            >
              {showPrimaryTeeth ? '− Süt Dişlerini Gizle' : '+ Süt Dişlerini Göster'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {['Tüm Çene (Alt + Üst)', 'Üst Çene', 'Alt Çene'].map((lbl) => (
              <button
                key={lbl}
                type="button"
                disabled={allowedSet !== null}
                title={allowedSet !== null ? disabledToothHint || 'Bu işlem için tekil uygun dişleri seçiniz' : undefined}
                onClick={() => onSelectArch(lbl)}
                className={`px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-xl border transition ${
                  allowedSet !== null
                    ? 'border-slate-200 bg-slate-100 text-slate-400 opacity-50 cursor-not-allowed'
                    : selectedArch === lbl
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-slate-200 bg-white hover:bg-teal-50 hover:border-teal-300 text-slate-700'
                }`}
              >
                {lbl}
              </button>
            ))}
            <button
              type="button"
              onClick={onClearTeeth}
              className="px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 transition"
            >
              Temizle
            </button>
          </div>

          {showQuadrants && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                'Sağ Üst (1. Bölge)',
                'Sol Üst (2. Bölge)',
                'Sol Alt (3. Bölge)',
                'Sağ Alt (4. Bölge)',
              ].map((qLabel) => (
                <button
                  key={qLabel}
                  type="button"
                  disabled={allowedSet !== null}
                  title={allowedSet !== null ? disabledToothHint || 'Bu işlem için tekil uygun dişleri seçiniz' : undefined}
                  onClick={() => onSelectArch(qLabel)}
                  className={`px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition ${
                    allowedSet !== null
                      ? 'border-slate-200 bg-slate-100 text-slate-400 opacity-50 cursor-not-allowed'
                      : selectedArch === qLabel
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-slate-200 bg-white hover:bg-teal-50 hover:border-teal-300 text-slate-700'
                  }`}
                >
                  {qLabel}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div className="overflow-x-auto pb-1">
        <div
          className={
            isLg
              ? 'min-w-[680px] flex items-center gap-2 2xl:gap-3'
              : 'min-w-[600px] flex items-center gap-2'
          }
        >
          <div className={isLg ? 'text-sm xl:text-base font-extrabold text-slate-600 select-none w-5 xl:w-6 text-center' : 'text-xs font-extrabold text-slate-400 select-none w-4 text-center'}>R</div>
          <div className={isLg ? 'flex-1 min-w-0 space-y-2 2xl:space-y-2.5' : 'flex-1 space-y-2'}>
            {renderProtezRozet('ust')}
            {renderJawWithProsthesis('ust', FDI_UPPER, true)}
            {showPrimaryTeeth && (
              <div className="flex justify-center gap-1 pt-0.5">
                <div className={isLg ? 'flex gap-1 xl:gap-1.5 2xl:gap-2' : 'flex gap-1'}>
                  {FDI_PRIMARY_UPPER.map((n) => renderToothButton(n, true, true))}
                </div>
              </div>
            )}
            <div className={isLg ? 'border-t-2 border-slate-300 my-1.5 2xl:my-2' : 'border-t-2 border-slate-300 my-1.5'} />
            {showPrimaryTeeth && (
              <div className="flex justify-center gap-1 pb-0.5">
                <div className={isLg ? 'flex gap-1 xl:gap-1.5 2xl:gap-2' : 'flex gap-1'}>
                  {FDI_PRIMARY_LOWER.map((n) => renderToothButton(n, true, false))}
                </div>
              </div>
            )}
            {renderJawWithProsthesis('alt', FDI_LOWER, false)}
            {renderProtezRozet('alt')}
          </div>
          <div className={isLg ? 'text-sm xl:text-base font-extrabold text-slate-600 select-none w-5 xl:w-6 text-center' : 'text-xs font-extrabold text-slate-400 select-none w-4 text-center'}>L</div>
        </div>
      </div>

      {hoveredTooth && (
        <div className="rounded-xl bg-slate-800 text-white px-3.5 py-2.5 text-xs sm:text-sm shadow-sm">
          <div className="font-bold text-teal-300 mb-0.5">Diş {hoveredTooth.num} Geçmişi:</div>
          {hoveredTooth.history.map((h, i) => (
            <div key={i}>• {h}</div>
          ))}
        </div>
      )}

      <OdontogramLegend size={size} />
    </div>
  );
}
