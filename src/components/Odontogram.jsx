import { useState } from 'react';
import {
  FDI_LOWER,
  FDI_PRIMARY_LOWER,
  FDI_PRIMARY_UPPER,
  FDI_UPPER,
} from '../lib/constants';
import { getToothRootCount } from '../lib/utils';

export function AnatomicalToothSvg({ num, toothState, isUpper, size = 'default' }) {
  const st = toothState || {};
  const unit = num % 10;
  const roots = getToothRootCount(num);

  let rootPaths = null;
  let canalLines = null;
  let crownPathD = '';
  let cervicalD = '';
  let fillingPathD = '';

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
    crownPathD = `M${xL},32 C${xL - 1},39 ${xL - 1},48 ${xL},53 C${xL + 2},56 ${xR - 2},56 ${xR},53 C${xR + 1},48 ${xR + 1},39 ${xR},32 C22,30 14,30 ${xL},32 Z`;
    cervicalD = `M${xL + 1},32 Q18,35 ${xR - 1},32`;
    fillingPathD =
      'M14,38 C16,37 20,37 22,38 C22,44 21,49 18,49 C15,49 14,44 14,38 Z';
  }

  const fillingColor = st.filling === 'estetik' ? '#06B6D4' : '#0284C7';
  const fillingStroke = st.filling === 'kuafaj' ? '#EAB308' : '#0369A1';
  const fillingStrokeW = st.filling === 'kuafaj' ? '1.8' : '0.8';
  const isDeliveredCrown = st.crown === 'delivered';

  return (
    <svg
      viewBox="0 0 36 62"
      className={
        size === 'lg'
          ? 'w-full h-16 sm:h-[72px] xl:h-[82px] 2xl:h-[96px] overflow-visible'
          : 'w-full h-12 sm:h-14 overflow-visible'
      }
    >
      <g
        transform={isUpper ? undefined : 'translate(0, 62) scale(1, -1)'}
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
      <span className="inline-flex items-center gap-1.5">
        <span className="text-sm font-extrabold text-rose-600">X</span> Çekim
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
  // Hareketli protez: { ust: [{ color, label, title, teeth: Set }], alt: [...] } — çene altında şerit
  protezBantlari = null,
  // Hareketli protezin destek dişleri: { [num]: { color, title } }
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

  // Hareketli protez şeridi: kapladığı dişlerin hizasında, her bölümün başında protez adı
  const renderProtezBandi = (cene, jaw) => {
    const bant = protezBantlari?.[cene]?.[0];
    if (!bant) return null;
    return (
      <div
        className={isLg ? 'grid grid-cols-16 gap-1 xl:gap-1.5 2xl:gap-2' : 'grid grid-cols-16 gap-1'}
        title={bant.title}
        aria-label={bant.title}
      >
        {jaw.map((n, i) => {
          const var_ = bant.teeth.has(n);
          const bas = var_ && !bant.teeth.has(jaw[i - 1]);
          const son = var_ && !bant.teeth.has(jaw[i + 1]);
          return (
            <div
              key={n}
              className={`h-4 flex items-center overflow-visible whitespace-nowrap text-[10px] font-extrabold text-white leading-none ${
                bas ? 'rounded-l-full pl-1.5' : ''
              } ${son ? 'rounded-r-full' : ''}`}
              style={var_ ? { backgroundColor: bant.color } : undefined}
            >
              {bas ? bant.label : ''}
            </div>
          );
        })}
      </div>
    );
  };

  const renderToothButton = (num, isPrimary, isUpper) => {
    const tState = odontogramMap[num] || null;
    const history = tState?.history || [];
    const filmCount = filmToothCounts[num] || 0;
    const padCls = isLg ? 'p-1 xl:p-1.5 2xl:p-2 rounded-xl' : 'p-0.5 rounded-lg';
    const primaryWidthCls = isLg ? 'w-11 xl:w-13 2xl:w-15 ' : 'w-9 ';
    const labelTextCls = isLg
      ? 'text-xs xl:text-sm 2xl:text-[15px] font-extrabold leading-none'
      : 'text-[11px] font-bold leading-none';
    const labelGapCls = isUpper
      ? isLg
        ? 'mb-1 xl:mb-1.5'
        : 'mb-0.5'
      : isLg
      ? 'mt-1 xl:mt-1.5'
      : 'mt-0.5';
    const badgeEl = renderToothOverlayBadge(tState, isUpper, size);

    if (mode === 'detail') {
      const count = history.length + filmCount;
      const isActive = activeToothFilter === num;
      let cls = `tooth-btn relative flex flex-col items-center justify-between ${padCls} border select-none ${
        isPrimary ? primaryWidthCls : 'w-full '
      }`;
      if (isActive) {
        cls += 'border-emerald-600 ring-2 ring-emerald-500 bg-emerald-50 cursor-pointer';
      } else if (count > 0) {
        cls += 'border-teal-300 bg-white hover:border-emerald-500 cursor-pointer';
      } else {
        cls += 'border-slate-200 bg-slate-50/70 opacity-75 cursor-default';
      }
      const label = (
        <span
          className={`${labelTextCls} ${labelGapCls} ${
            isActive ? 'text-emerald-700' : count > 0 ? 'text-slate-700' : 'text-slate-400'
          }`}
        >
          {num}
        </span>
      );
      const svg = (
        <div className="relative w-full">
          <AnatomicalToothSvg num={num} toothState={tState} isUpper={isUpper} size={size} />
          {badgeEl}
        </div>
      );
      // Ağızdaki implantın markası ve ölçüsü en üstte (tıklayınca diş penceresinde tüm bilgisi)
      const implantOzeti = implantOzetleri[num];
      const combinedHistory = [
        ...(implantOzeti ? [`🔩 İmplant: ${implantOzeti}`] : []),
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
          {destekIsaretleri[num] && (
            <span
              className="absolute -top-1.5 -left-1.5 z-10 min-w-[1.1rem] h-[1.1rem] px-0.5 rounded-full text-[10px] font-extrabold leading-[1.1rem] text-white ring-2 ring-white"
              style={{ backgroundColor: destekIsaretleri[num].color }}
              title={destekIsaretleri[num].title}
            >
              D
            </span>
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
    const archHl = !isDisallowed && isToothInArchOrQuadrant(num, selectedArch, isUpper);

    let cls = `tooth-btn relative flex flex-col items-center justify-between ${padCls} border select-none ${
      isPrimary ? primaryWidthCls : 'w-full '
    }`;
    if (isSel && isDisallowed) {
      cls += 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-50/70 cursor-pointer';
    } else if (isDisallowed) {
      cls += 'border-slate-200 bg-slate-100/70 opacity-35 cursor-not-allowed';
    } else if (isSel) {
      cls += 'border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-50/60 cursor-pointer';
    } else if (archHl) {
      cls += 'border-teal-400 ring-1 ring-teal-400 bg-teal-50/60 cursor-pointer';
    } else if (allowedSet !== null) {
      cls += 'border-teal-300 bg-teal-50/35 hover:border-teal-500 cursor-pointer';
    } else {
      cls += 'border-slate-200 bg-white hover:border-teal-400 cursor-pointer';
    }

    const label = (
      <span
        className={`${labelTextCls} ${labelGapCls} ${
          isSel && isDisallowed
            ? 'text-rose-700'
            : isSel
            ? 'text-emerald-700'
            : isDisallowed
            ? 'text-slate-400'
            : 'text-slate-700'
        }`}
      >
        {num}
      </span>
    );
    const svg = (
      <div className="relative w-full">
        <AnatomicalToothSvg num={num} toothState={tState} isUpper={isUpper} size={size} />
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
            <div className={isLg ? 'grid grid-cols-16 gap-1 xl:gap-1.5 2xl:gap-2' : 'grid grid-cols-16 gap-1'}>
              {FDI_UPPER.map((n) => renderToothButton(n, false, true))}
            </div>
            {renderProtezBandi('ust', FDI_UPPER)}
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
            {renderProtezBandi('alt', FDI_LOWER)}
            <div className={isLg ? 'grid grid-cols-16 gap-1 xl:gap-1.5 2xl:gap-2' : 'grid grid-cols-16 gap-1'}>
              {FDI_LOWER.map((n) => renderToothButton(n, false, false))}
            </div>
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
