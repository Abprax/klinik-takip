import { useState } from 'react';
import {
  FDI_LOWER,
  FDI_PRIMARY_LOWER,
  FDI_PRIMARY_UPPER,
  FDI_UPPER,
} from '../lib/constants';
import { getToothRootCount } from '../lib/utils';
import { getToothAnatomy } from './toothAnatomy';

/**
 * HBP destek dişi: kronu saran döküm kroşe kolu + eyere bakan oklüzal kenarda tırnak (rest).
 * Çizim eyer solda olacak şekilde; sağ için aynalanır. x0 / x1: kronun sol / sağ kenarı.
 */
function HbpKroseKolu({ x0, x1, tam }) {
  const uc = tam ? x1 - 1.5 : 20;
  const kol = `M${x0 - 7},48.5 Q${x0},46.5 ${x0 + 4},51.5 T${uc},50.5`;
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      {/* Küçük bağlayıcı: eyerden tırnağa */}
      <path d={`M${x0 - 6},56.5 L${x0 + 2},59.5`} stroke="#334155" strokeWidth="2" />
      <path d={kol} stroke="#334155" strokeWidth="3" />
      <path d={kol} stroke="#E2E8F0" strokeWidth="1.1" />
      <circle cx={x0 + 3.5} cy="60" r="2.2" fill="#CBD5E1" stroke="#334155" strokeWidth="1.2" />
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
      <path d={`M${x0 + 1},51.5 L-3,51.5 L-3,54.5 L${x0 + 1},54.5 Z`} fill="#CBD5E1" stroke="#334155" strokeWidth="0.8" />
      <path
        d="M-2.5,49 L-7.5,49 Q-9,49 -9,50.5 L-9,55.5 Q-9,57 -7.5,57 L-2.5,57"
        fill="url(#gradMatrix)"
        stroke="#854D0E"
        strokeWidth="0.9"
      />
      <circle cx="-4.6" cy="53" r="2.2" fill="#E2E8F0" stroke="#334155" strokeWidth="0.9" />
    </g>
  );
}

// Diş kutusu viewBox 0 0 40 72: yatay ayna ve alt çene için dikey çevirme
const AYNA = 'translate(40, 0) scale(-1, 1)';
const ALT_CEVIR = 'translate(0, 72) scale(1, -1)';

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
 * Feston diş aralarında y = 40'a iner, her dişin ortasında boyna doğru kavislenir.
 */
function kaidePath([a, b]) {
  const x0 = a * 100 + 4;
  const x1 = (b + 1) * 100 - 4;
  let d = `M${x0},9 Q${x0},2 ${x0 + 8},2 L${x1 - 8},2 Q${x1},2 ${x1},9 L${x1},40`;
  for (let i = b; i >= a; i -= 1) d += ` Q${i * 100 + 50},32 ${i === a ? x0 : i * 100},40`;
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
        d={`M${x0},11 L${x0},9 Q${x0},2 ${x0 + 8},2 L${x1 - 8},2 Q${x1},2 ${x1},9 L${x1},11 Z`}
        fill="#38BDF8"
        fillOpacity="0.22"
      />
      <path
        d={`M${x0 + 6},11 L${x1 - 6},11`}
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
        return `M${x1},21 Q${(x1 + x2) / 2},1 ${x2},21`;
      })
    : [];
  return (
    <div
      className={`pointer-events-none absolute inset-y-0 ${k.yarimGap} z-0 flex flex-col justify-between border-y border-transparent ${k.padY}`}
      aria-hidden="true"
    >
      {isUpper && etiketYeri}
      <svg
        viewBox="0 0 1600 72"
        preserveAspectRatio="none"
        className={`block w-full shrink-0 ${k.svgH} overflow-visible`}
      >
        <g transform={isUpper ? undefined : ALT_CEVIR}>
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
              className="stroke-[#BE185D] dark:stroke-[#F472B6]"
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
 * Diş SVG'sinin renk sınıfları (açık / gece modu). Gradient dolgular SharedUI'daki SvgDefs'te;
 * burada yalnızca gece modunda da okunması gereken çizgi ve planlama renkleri var.
 */
const CIZGI = {
  kron: 'stroke-[#64748B] dark:stroke-[#94A3B8]',
  kok: 'stroke-[#8A7E6E] dark:stroke-[#AD9F8B]',
  kokArka: 'stroke-[#948776] dark:stroke-[#9C8F7D]',
  gomulu: 'stroke-[#7C3AED] dark:stroke-[#A78BFA]',
  kokArtigi: 'stroke-[#B45309] dark:stroke-[#F59E0B]',
  oluk: 'stroke-[#94A3B8] dark:stroke-[#7C8BA1]',
  servikal: 'stroke-[#94A3B8] dark:stroke-[#7C8BA1]',
  eyer: 'stroke-[#BE185D] dark:stroke-[#F472B6]',
};
const KRON_TESLIM = 'stroke-[#172554] dark:stroke-[#BFDBFE]';
const KRON_PLAN_CIZGI = 'stroke-[#2563EB] dark:stroke-[#3B82F6]';
const KRON_PLAN_DOLGU = 'fill-[rgba(37,99,235,0.14)] dark:fill-[rgba(96,165,250,0.20)]';

// Tedavi planı (henüz yapılmamış) katmanı: normal işlemlerden kesikli çizgi + amber / mor / fuşya renkle ayrılır
const PLAN = {
  amber: { stroke: '#D97706', dark: 'dark:stroke-[#FBBF24]', fill: 'rgba(245,158,11,0.22)' },
  canal: { stroke: '#D946EF', dark: 'dark:stroke-[#F0ABFC]' },
  ring: { stroke: '#C026D3', dark: 'dark:stroke-[#E879F9]' },
  extract: { stroke: '#EA580C', dark: 'dark:stroke-[#FB923C]' },
  crown: { stroke: '#9333EA', dark: 'dark:stroke-[#C084FC]', fill: 'rgba(147,51,234,0.16)' },
  removal: { stroke: '#78716C', dark: 'dark:stroke-[#D6D3D1]' },
};
const PLAN_IMPLANT_YOLU = 'M15,39 L15.8,12 Q16,7 20,7 Q24,7 24.2,12 L25,39 Z';

// Kanal çizgisinin kök ucu (yol mutlak koordinatlıdır; son sayı çifti uçtur)
function canalTip(d) {
  const n = String(d).match(/-?\d+(?:\.\d+)?/g);
  return n && n.length >= 2 ? [Number(n[n.length - 2]), Number(n[n.length - 1])] : null;
}

/**
 * plan: computePlannedOdontogram çıktısı (tek diş). Mevcut diş çiziminin üzerine kesikli "plan" katmanı çizer.
 * Dolgu: kesikli amber + yarı saydam amber · Kanal: kesikli fuşya + kök ucunda halka · Post: kesikli amber çubuk ·
 * Çekim: dişi soluklaştırmadan kesikli turuncu X · İmplant: kesikli amber hayalet vida · Kron / köprü: kesikli mor
 * · Söküm: kesikli gri vurgu.
 */
function PlannedToothLayer({ anat, plan, st, isUpper, yarimCene, altCevir, crownX0, crownX1 }) {
  const bridgeY = isUpper ? 48.5 : 23.5;
  return (
    <g aria-hidden="true">
      {plan.filling && (
        <path
          transform={yarimCene}
          d={anat.filling}
          fill={PLAN.amber.fill}
          stroke={PLAN.amber.stroke}
          className={PLAN.amber.dark}
          strokeWidth="1.7"
          strokeDasharray="3,1.8"
          strokeLinejoin="round"
        />
      )}
      {plan.canal && (
        <g
          transform={yarimCene}
          fill="none"
          stroke={PLAN.canal.stroke}
          className={PLAN.canal.dark}
          strokeWidth="2.3"
          strokeDasharray="3,2"
          strokeLinecap="round"
        >
          {anat.canals.map((d) => {
            const tip = canalTip(d);
            return (
              <g key={d}>
                <path d={d} />
                {tip && (
                  <circle
                    cx={tip[0]}
                    cy={tip[1]}
                    r="2.1"
                    strokeDasharray="none"
                    strokeWidth="1.3"
                    stroke={PLAN.ring.stroke}
                    className={PLAN.ring.dark}
                    fill="rgba(217,70,239,0.18)"
                  />
                )}
              </g>
            );
          })}
        </g>
      )}
      {plan.post && (
        <rect
          transform={altCevir}
          x="18.2"
          y="17"
          width="3.6"
          height="30"
          rx="1.3"
          fill={PLAN.amber.fill}
          stroke={PLAN.amber.stroke}
          className={PLAN.amber.dark}
          strokeWidth="1"
          strokeDasharray="3,2"
        />
      )}
      {plan.implant && !st.implant && (
        <g transform={altCevir}>
          <path
            d={PLAN_IMPLANT_YOLU}
            fill="rgba(245,158,11,0.18)"
            stroke={PLAN.amber.stroke}
            className={PLAN.amber.dark}
            strokeWidth="1.2"
            strokeDasharray="3,2"
          />
          <path
            d="M14.4,14 L25.6,15.7 M14.4,19 L25.6,20.7 M14.6,24 L25.4,25.7 M14.8,29 L25.2,30.7 M15,34 L25,35.7"
            stroke={PLAN.amber.stroke}
            className={PLAN.amber.dark}
            strokeWidth="1"
            strokeLinecap="round"
            strokeOpacity="0.8"
          />
        </g>
      )}
      {plan.removal && (
        <path
          transform={yarimCene}
          d={anat.crown}
          fill="rgba(120,113,108,0.12)"
          stroke={PLAN.removal.stroke}
          className={PLAN.removal.dark}
          strokeWidth="2"
          strokeDasharray="2.5,2"
          strokeLinejoin="round"
        />
      )}
      {plan.crown && (
        <g>
          <path
            transform={yarimCene}
            d={anat.crown}
            fill={PLAN.crown.fill}
            stroke={PLAN.crown.stroke}
            className={PLAN.crown.dark}
            strokeWidth="1.8"
            strokeDasharray="3.5,2"
            strokeLinejoin="round"
          />
          <g stroke={PLAN.crown.stroke} className={PLAN.crown.dark} strokeWidth="2.2" strokeDasharray="3.5,2">
            {(plan.bridgeLeft || plan.pontic) && <line x1="-3" y1={bridgeY} x2={crownX0 + 1.5} y2={bridgeY} />}
            {(plan.bridgeRight || plan.pontic) && <line x1={crownX1 - 1.5} y1={bridgeY} x2="43" y2={bridgeY} />}
          </g>
        </g>
      )}
      {plan.extracted && !st.extracted && (
        <g
          stroke={PLAN.extract.stroke}
          className={PLAN.extract.dark}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeDasharray="4,2.5"
        >
          <line x1="8" y1="14" x2="32" y2="58" />
          <line x1="32" y1="14" x2="8" y2="58" />
        </g>
      )}
    </g>
  );
}

/**
 * dentureProps: { isSaddle, tur } — hareketli protezin eyer dişi: köksüz yapay diş (doğal diş ve X
 *   çizilmez). Pembe kaide burada değil, çene genişliğindeki ProtezKatmani'nda tek parça çizilir.
 * destekRole: { tur: 'hbp' | 'hassas', saddleSide: 'left' | 'right' | 'both' } — destek dişindeki tutucu.
 * Anamnez yoluyla eksik diş (extractedSource 'anamnez') hiç çizilmez; klinikte çekilen diş soluk + X.
 */
// Kesilmiş (prep) diş güdüğü şekilleri: viewBox 0 0 40 72, üst çene koordinatları
const PREP_SHAPES = {
  anterior: {
    body: 'M11.2,38.4 Q20,36.2 28.8,38.4 L28.2,40.8 L25.6,56.2 Q25.3,58 20,58 Q14.7,58 14.4,56.2 L11.8,40.8 Z',
    collar: 'M11.8,40.8 Q20,42.8 28.2,40.8',
    hl: 'M16.2,43.5 L16.8,55',
  },
  canine: {
    body: 'M11.8,38.4 Q20,36 28.2,38.4 L27.6,40.8 L25.4,57.5 Q23,60.8 20.2,61.6 Q17.2,60.8 14.6,57.5 L12.4,40.8 Z',
    collar: 'M12.4,40.8 Q20,43 27.6,40.8',
    hl: 'M17.2,43.5 L18.2,57.5',
  },
  premolar: {
    body: 'M11,38.8 Q20,36.4 29,38.8 L28.4,41.4 L26.2,55 Q25.8,57 20,57 Q14.2,57 13.8,55 L11.6,41.4 Z',
    collar: 'M11.6,41.4 Q20,43.4 28.4,41.4',
    hl: 'M15.8,44 L16.4,54',
  },
  molar: {
    body: 'M7.2,39 Q20,36.6 32.8,39 L32,41.8 L29.4,54.4 Q28.8,56.5 24,56.2 Q20,55.2 16,56.2 Q11.2,56.5 10.6,54.4 L8,41.8 Z',
    collar: 'M8,41.8 Q20,44 32,41.8',
    hl: 'M13,44.5 L13.8,53.2',
  },
};

function getPrepGroup(num) {
  if (num > 50 && getToothRootCount(num) > 1) return 'molar';
  const unit = num % 10;
  if (unit === 1 || unit === 2) return 'anterior';
  if (unit === 3) return 'canine';
  if (unit === 4 || unit === 5) return 'premolar';
  return 'molar';
}

export function AnatomicalToothSvg({
  num,
  toothState,
  isUpper,
  size = 'default',
  dentureProps = null,
  destekRole = null,
  plannedState = null,
}) {
  const st = toothState || {};
  const svgCls = `w-full ${disKutusu(size).svgH} overflow-visible`;
  const isSaddle = dentureProps?.isSaddle === true;

  // Süt azıları (54/55… 84/85) çok köklüdür: azı anatomisiyle çizilir
  const anat = getToothAnatomy(num, num > 50 && getToothRootCount(num) > 1);
  // Geometri sağ yarım çene içindir; sol yarım çenede (2, 3, 6, 7. kadran) yatay aynalanır
  const aynali = [2, 3, 6, 7].includes(Math.floor(num / 10));
  const yarimCene = aynali ? AYNA : undefined;
  // Kronun ekrandaki sol / sağ kenarı (tutucu ve köprü bağlantıları için)
  const crownX0 = aynali ? 40 - anat.x1 : anat.x0;
  const crownX1 = aynali ? 40 - anat.x0 : anat.x1;
  // Üst çene koordinatlarında yazılan ek çizimler (implant, post, tutucu…) alt dişte dikey çevrilir
  const altCevir = isUpper ? undefined : ALT_CEVIR;

  // Tedavi planı katmanı (kesikli): mevcut çizimin üzerine biner
  const plannedLayer =
    plannedState && !isSaddle ? (
      <PlannedToothLayer
        anat={anat}
        plan={plannedState}
        st={st}
        isUpper={isUpper}
        yarimCene={yarimCene}
        altCevir={altCevir}
        crownX0={crownX0}
        crownX1={crownX1}
      />
    ) : null;

  // Anamnezden eksik (klinikten önce çekilmiş) diş: hiç çizilmez, yalnız yer tutucu boş alan
  // (planlanan implant / köprü gövdesi varsa onun taslağı çizilir)
  if (!isSaddle && st.extracted && st.extractedSource === 'anamnez') {
    return (
      <svg viewBox="0 0 40 72" className={svgCls} aria-hidden={plannedLayer ? undefined : 'true'}>
        {plannedLayer}
      </svg>
    );
  }

  const fillingColor = st.filling === 'estetik' ? '#06B6D4' : '#0284C7';
  const fillingStroke = st.filling === 'kuafaj' ? '#EAB308' : '#0369A1';
  const fillingStrokeW = st.filling === 'kuafaj' ? '1.8' : '0.8';
  const isDeliveredCrown = st.crown === 'delivered';
  const isTempCrown = st.crown === 'temp';
  const prepShape = PREP_SHAPES[getPrepGroup(num)];
  const bridgeY = isUpper ? 48.5 : 23.5;

  // Hareketli protezin eyer dişi: köksüz yapay protez kronu (kaide çene katmanında)
  if (isSaddle) {
    return (
      <svg viewBox="0 0 40 72" className={svgCls}>
        <g transform={yarimCene} strokeLinejoin="round" strokeLinecap="round">
          <path d={anat.crown} fill="url(#gradDentureTooth)" className={CIZGI.eyer} strokeWidth="1.3" />
          {anat.highlights.map((d) => (
            <path key={d} d={d} fill="#FFFFFF" fillOpacity="0.85" />
          ))}
          <path d={anat.cervical} fill="none" className={CIZGI.eyer} strokeOpacity="0.45" strokeWidth="0.8" />
        </g>
      </svg>
    );
  }

  const kokCizgisi = (arka) =>
    st.radix ? CIZGI.kokArtigi : st.impacted ? CIZGI.gomulu : arka ? CIZGI.kokArka : CIZGI.kok;
  const kokKalinligi = (arka) => (st.radix ? 1.5 : arka ? 0.85 : 0.9);

  // Yarı gömülü diş: oklüzal hizadan kemiğe doğru (üstte yukarı, altta aşağı) kaydırılır ve
  // kole çevresinde hafif mezyal eğimle döndürülür (sağ kadranlarda mezyal = +x, solda aynalı)
  const gomuluAci = (isUpper ? -1 : 1) * (aynali ? -1 : 1) * 14;
  const gomuluTransform =
    st.impacted && !st.extracted
      ? `translate(0, ${isUpper ? -6 : 6}) rotate(${gomuluAci} 20 ${isUpper ? 38.5 : 33.5})`
      : undefined;

  return (
    <svg viewBox="0 0 40 72" className={svgCls}>
      <g
        transform={gomuluTransform}
        opacity={st.extracted ? 0.2 : st.impacted ? 0.75 : 1}
        className={st.extracted ? 'dark:opacity-30' : undefined}
      >
        {!st.implant && !st.pontic && (
          <g transform={yarimCene} strokeDasharray={st.impacted ? '2.5,2' : undefined} strokeLinejoin="round">
            {anat.backRoots.map((d) => (
              <path key={d} d={d} fill="url(#gradRootBack)" className={kokCizgisi(true)} strokeWidth={kokKalinligi(true)} />
            ))}
            {anat.frontRoots.map((d) => (
              <path key={d} d={d} fill="url(#gradRoot)" className={kokCizgisi(false)} strokeWidth={kokKalinligi(false)} />
            ))}
          </g>
        )}

        {st.implant && (
          <g transform={altCevir}>
            <path
              d="M15,39 L15.8,12 Q16,7 20,7 Q24,7 24.2,12 L25,39 Z"
              fill="url(#gradImplant)"
              className="stroke-[#475569] dark:stroke-[#94A3B8]"
              strokeWidth="1"
            />
            <path
              d="M14.4,14 L25.6,15.7 M14.4,19 L25.6,20.7 M14.6,24 L25.4,25.7 M14.8,29 L25.2,30.7 M15,34 L25,35.7"
              stroke="#334155"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            {/* Platform kapanış çizgisi */}
            <line x1="14.5" y1="39" x2="25.5" y2="39" stroke="#334155" strokeWidth="1.3" strokeLinecap="round" />
          </g>
        )}

        {/* İyileşme başlığı (turkuaz kadeh) */}
        {st.implant && !isDeliveredCrown && st.implantStage === 'healing' && (
          <g transform={altCevir}>
            <path
              d="M15.8,39 L24.2,39 L24.5,43.2 L29.4,52.8 Q29.4,55.8 20,55.8 Q10.6,55.8 10.6,52.8 L15.5,43.2 Z"
              fill="url(#gradHealingTeal)"
              stroke="#115E59"
              strokeWidth="1.05"
              strokeLinejoin="round"
            />
            <path d="M11.6,52.5 Q20,54.6 28.4,52.5" fill="none" stroke="#F0FDFA" strokeWidth="1.1" strokeLinecap="round" opacity="0.85" />
            <path d="M17.2,43.5 L14.5,51.2" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
            <ellipse cx="20" cy="54.2" rx="2.3" ry="0.8" fill="#042F2E" opacity="0.75" />
          </g>
        )}

        {/* Abutment (omuzlu konik titanyum) */}
        {st.implant && !isDeliveredCrown && st.implantStage === 'abutment' && (
          <g transform={altCevir}>
            <path
              d="M14.6,39 L25.4,39 L26.8,43 L13.2,43 Z"
              fill="url(#gradAbutCollar)"
              stroke="#78350F"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <path
              d="M13.6,43 L26.4,43 L24.2,56.5 Q24,58 20,58 Q16,58 15.8,56.5 Z"
              fill="url(#gradAbutment)"
              stroke="#334155"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <path d="M16.8,45 L17.6,55" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.9" />
          </g>
        )}

        {/* Kesilmiş (prep) diş güdüğü */}
        {st.prepared && !st.pontic && !st.implant && !st.radix && !isDeliveredCrown && (
          <g transform={altCevir}>
            <path d={prepShape.body} fill="url(#gradPrep)" className="stroke-[#8C8272] dark:stroke-[#A89F8F]" strokeWidth="1.05" strokeLinejoin="round" />
            <path d={prepShape.collar} fill="none" className="stroke-[#8C8272] dark:stroke-[#A89F8F]" strokeWidth="0.95" strokeLinecap="round" />
            <path d={prepShape.hl} stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
          </g>
        )}

        {st.canal && (
          <g
            transform={yarimCene}
            fill="none"
            stroke={st.canal === 'in_progress' ? '#F97316' : '#EF4444'}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeDasharray={st.canal === 'in_progress' ? '2.5,2' : undefined}
          >
            {anat.canals.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
        )}

        {!st.pontic && !st.implant && !st.prepared && (
          <g transform={yarimCene} opacity={st.radix ? 0.16 : 1} strokeLinejoin="round" strokeLinecap="round">
            <path
              d={anat.crown}
              fill="url(#gradCrown)"
              className={st.impacted ? CIZGI.gomulu : CIZGI.kron}
              strokeWidth="0.95"
              strokeDasharray={st.impacted ? '2.5,2' : undefined}
            />
            {anat.highlights.map((d) => (
              <path key={d} d={d} fill="#FFFFFF" fillOpacity="0.85" />
            ))}
            {anat.grooves.map((d) => (
              <path key={d} d={d} fill="none" className={CIZGI.oluk} strokeWidth="0.7" strokeOpacity="0.65" />
            ))}
            <path d={anat.cervical} fill="none" className={CIZGI.servikal} strokeWidth="0.85" />
          </g>
        )}

        {st.radix && !st.pontic && (
          <path
            transform={altCevir}
            d="M10,41 L15.5,37.5 L20,42.5 L24.5,37.5 L30,41"
            fill="none"
            className={CIZGI.kokArtigi}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {st.post && (
          <rect
            transform={altCevir}
            x="18.6"
            y="17"
            width="2.8"
            height="30"
            rx="1.1"
            fill="#6D28D9"
            stroke="#4C1D95"
            strokeWidth="0.6"
          />
        )}

        {st.filling && (
          <path
            transform={yarimCene}
            d={anat.filling}
            fill={fillingColor}
            stroke={fillingStroke}
            strokeWidth={fillingStrokeW}
          />
        )}

        {st.crown && (
          <g>
            {/* Teslim edilen kron tam opak; planlanan kron yarı saydam + kesikli çizgi */}
            <g transform={yarimCene} strokeLinejoin="round">
              {isDeliveredCrown ? (
                <>
                  <path
                    d={anat.crown}
                    fill="url(#gradProsthetic)"
                    fillOpacity={1}
                    className={KRON_TESLIM}
                    strokeWidth="1.3"
                  />
                  {anat.highlights.map((d) => (
                    <path key={d} d={d} fill="#FFFFFF" fillOpacity="0.32" />
                  ))}
                </>
              ) : isTempCrown ? (
                <path
                  d={anat.crown}
                  fill="url(#gradTempCrown)"
                  className="stroke-[#8F7E4A] dark:stroke-[#C2B06F]"
                  strokeWidth="1.35"
                />
              ) : (
                <path
                  d={anat.crown}
                  className={`${KRON_PLAN_DOLGU} ${KRON_PLAN_CIZGI}`}
                  strokeWidth="1.5"
                  strokeDasharray="3,2"
                />
              )}
            </g>
            {/* Köprü bağlantıları ekran yönüne göredir (aynalanmaz) */}
            <g
              className={
                isDeliveredCrown
                  ? 'stroke-[#1D4ED8] dark:stroke-[#60A5FA]'
                  : isTempCrown
                    ? 'stroke-[#8F7E4A] dark:stroke-[#C2B06F]'
                    : KRON_PLAN_CIZGI
              }
              strokeWidth={isTempCrown ? '2.8' : '2.6'}
            >
              {(st.bridgeLeft || st.pontic) && <line x1="-3" y1={bridgeY} x2={crownX0 + 1.5} y2={bridgeY} />}
              {(st.bridgeRight || st.pontic) && <line x1={crownX1 - 1.5} y1={bridgeY} x2="43" y2={bridgeY} />}
            </g>
          </g>
        )}
      </g>

      {/* Yarı gömülü: kronun gömülü kısmını örten yarı saydam mukoza + kesikli mukoza (dişeti) çizgisi */}
      {gomuluTransform && (
        <g transform={altCevir} pointerEvents="none">
          <path
            d="M-1,-4 L41,-4 L41,50 Q30.5,46.6 20,50 Q9.5,53.4 -1,50 Z"
            className="fill-[rgba(244,114,182,0.30)] dark:fill-[rgba(244,114,182,0.22)]"
          />
          <path
            d="M-1,50 Q9.5,53.4 20,50 Q30.5,46.6 41,50"
            fill="none"
            className="stroke-[#DB2777] dark:stroke-[#F472B6]"
            strokeWidth="1.5"
            strokeDasharray="3,2"
            strokeLinecap="round"
          />
        </g>
      )}

      {destekRole && !st.extracted && (
        <g transform={altCevir}>
          <DestekTutucu role={destekRole} x0={crownX0} x1={crownX1} />
        </g>
      )}

      {st.extracted && (
        <g className="stroke-[#DC2626] dark:stroke-[#F87171]" strokeWidth="2.5" strokeLinecap="round">
          <line x1="8" y1="14" x2="32" y2="58" />
          <line x1="32" y1="14" x2="8" y2="58" />
        </g>
      )}

      {plannedLayer}
    </svg>
  );
}

function renderToothOverlayBadge(tState, isUpper, size) {
  if (!tState) return null;
  const posCls = isUpper ? 'bottom-0 -left-0.5' : 'top-0 -left-0.5';
  const textCls =
    size === 'lg' ? 'text-[11px] sm:text-xs px-1.5 py-0.5 rounded-md' : 'text-[9.5px] px-1 py-0.5 rounded';
  const baseCls = `absolute ${posCls} ${textCls} font-extrabold leading-none ring-1 ring-white dark:ring-slate-100 shadow-xs`;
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

// Aktif planı olan diş kutusu: kron / köprü planı mor, diğer planlar amber (kesikli çerçeve + "P" rozeti)
const PLAN_KUTU = {
  amber: {
    border: 'border-dashed border-amber-500 dark:border-amber-400',
    label: 'text-amber-700 dark:text-amber-300',
    badge: 'bg-amber-500',
  },
  purple: {
    border: 'border-dashed border-purple-500 dark:border-purple-400',
    label: 'text-purple-700 dark:text-purple-300',
    badge: 'bg-purple-600',
  },
};
const planTone = (ps) => (ps?.items?.length > 0 ? (ps.crown ? 'purple' : 'amber') : null);
const planLines = (ps) =>
  (ps?.items || []).map(
    (it) => `📋 Plan: ${it.islem}${it.disNo ? ` (${it.disNo})` : ''}${it.durum === 'Onaylandı' ? ' • onaylı' : ''}`
  );

function renderPlanRemovalBadge(isUpper, size) {
  const posCls = isUpper ? 'bottom-0 -left-0.5' : 'top-0 -left-0.5';
  const textCls =
    size === 'lg' ? 'text-[11px] sm:text-xs px-1.5 py-0.5 rounded-md' : 'text-[9.5px] px-1 py-0.5 rounded';
  return (
    <span
      className={`absolute ${posCls} ${textCls} font-extrabold leading-none ring-1 ring-white dark:ring-slate-100 shadow-xs bg-stone-500 text-white`}
      title="Planlanan söküm"
    >
      Sök
    </span>
  );
}

export function OdontogramLegend({ size = 'default', showPlanned = true }) {
  return (
    <div
      className={
        size === 'lg'
          ? 'flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm font-medium text-slate-700 pt-3 border-t border-slate-200/80'
          : 'flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-[13px] font-medium text-slate-700 pt-2 border-t border-slate-200/80'
      }
    >
      <span className="inline-flex items-center gap-1.5">
        <span className="w-3 h-3.5 rounded-sm bg-[#2563EB] border border-[#172554] dark:border-[#BFDBFE] inline-block" /> Teslim Kron/Protez
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="w-3 h-3.5 rounded-sm border border-dashed border-[#2563EB] dark:border-[#3B82F6] bg-[rgba(37,99,235,0.14)] dark:bg-[rgba(96,165,250,0.20)] inline-block" /> Yapım Aşamasında Kron
      </span>
      {showPlanned && (
        <>
          <span className="inline-flex items-center gap-1.5" title="Tedavi planındaki dolgu (henüz yapılmadı)">
            <span className="w-3 h-3.5 rounded-sm border-[1.5px] border-dashed border-[#D97706] dark:border-[#FBBF24] bg-[rgba(245,158,11,0.22)] inline-block" /> Planlanan Dolgu
          </span>
          <span className="inline-flex items-center gap-1.5" title="Tedavi planındaki kanal tedavisi (henüz yapılmadı)">
            <svg viewBox="0 0 24 14" className="w-6 h-3.5" aria-hidden="true">
              <path d="M2,7 L19,7" fill="none" className="stroke-[#D946EF] dark:stroke-[#F0ABFC]" strokeWidth="2.3" strokeDasharray="3,2" strokeLinecap="round" />
              <circle cx="20.5" cy="7" r="2.2" fill="rgba(217,70,239,0.18)" className="stroke-[#C026D3] dark:stroke-[#E879F9]" strokeWidth="1.2" />
            </svg>
            Planlanan Kanal
          </span>
          <span className="inline-flex items-center gap-1.5" title="Tedavi planındaki kron / köprü (henüz yapılmadı)">
            <span className="w-3 h-3.5 rounded-sm border-[1.5px] border-dashed border-[#9333EA] dark:border-[#C084FC] bg-[rgba(147,51,234,0.16)] inline-block" /> Planlanan Kron/Köprü
          </span>
          <span className="inline-flex items-center gap-1.5" title="Üzerinde aktif tedavi planı olan diş">
            <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[11px] font-extrabold leading-none">P</span> Aktif Planlı Diş
          </span>
        </>
      )}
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
        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
          <path d="M8.5,3 L8.9,2 Q9.2,0.8 12,0.8 Q14.8,0.8 15.1,2 L15.5,3 L15.5,18 L8.5,18 Z" transform="translate(0 3)" fill="url(#gradImplant)" stroke="#475569" strokeWidth="0.8" />
          <path d="M8,8 L16,9 M8,11.5 L16,12.5 M8,15 L16,16" stroke="#334155" strokeWidth="0.9" strokeLinecap="round" />
        </svg>
        İmplant
      </span>
      <span className="inline-flex items-center gap-1.5" title="İyileşme başlığı (gingiva former) takılı implant">
        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
          <path d="M9,3 L15,3 L15.2,6 L19,14 Q19,17 12,17 Q5,17 5,14 L8.8,6 Z" fill="url(#gradHealingTeal)" stroke="#115E59" strokeWidth="0.9" strokeLinejoin="round" />
          <ellipse cx="12" cy="15.6" rx="1.8" ry="0.6" fill="#042F2E" opacity="0.75" />
        </svg>
        İyileşme Başlığı
      </span>
      <span className="inline-flex items-center gap-1.5" title="Abutment takılı implant">
        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
          <path d="M7.5,3 L16.5,3 L17.5,6 L6.5,6 Z" fill="url(#gradAbutCollar)" stroke="#78350F" strokeWidth="0.8" strokeLinejoin="round" />
          <path d="M7,6 L17,6 L15.2,19 Q15,20.5 12,20.5 Q9,20.5 8.8,19 Z" fill="url(#gradAbutment)" stroke="#334155" strokeWidth="0.9" strokeLinejoin="round" />
        </svg>
        Abutment
      </span>
      <span className="inline-flex items-center gap-1.5" title="Kron / köprü için kesilmiş doğal diş">
        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
          <path d="M4,4 Q12,2.2 20,4 L19.4,6.4 L17.4,19 Q17,20.5 12,20.5 Q7,20.5 6.6,19 L4.6,6.4 Z" fill="url(#gradPrep)" className="stroke-[#8C8272] dark:stroke-[#A89F8F]" strokeWidth="0.9" strokeLinejoin="round" />
          <path d="M4.6,6.4 Q12,8.4 19.4,6.4" fill="none" className="stroke-[#8C8272] dark:stroke-[#A89F8F]" strokeWidth="0.8" />
        </svg>
        Prep (Kesilmiş Diş)
      </span>
      <span className="inline-flex items-center gap-1.5" title="Geçici kron / köprü">
        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
          <path d="M5,5 Q12,2 19,5 L18.4,13 Q17.5,20 12,20 Q6.5,20 5.6,13 Z" fill="url(#gradTempCrown)" className="stroke-[#8F7E4A] dark:stroke-[#C2B06F]" strokeWidth="1" strokeLinejoin="round" />
        </svg>
        Geçici Protez
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[11px] font-bold leading-none">G</span> Gövde
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[11px] font-bold leading-none">K</span> Kanat
      </span>
      <span
        className="inline-flex items-center gap-1.5"
        title="Gömülü diş: kemiğe doğru kaydırılmış, hafif açılı; gömülü kısım pembe mukoza ile örtülü"
      >
        <svg viewBox="0 0 24 14" className="w-6 h-3.5" aria-hidden="true">
          <g transform="rotate(-16 12 9)" opacity="0.85">
            <path
              d="M8,3.5 Q12,2 16,3.5 L16.4,9.5 Q12,12.2 7.6,9.5 Z"
              fill="#F8FAFC"
              className="stroke-[#7C3AED] dark:stroke-[#A78BFA]"
              strokeWidth="1"
              strokeDasharray="2,1.4"
            />
          </g>
          <path
            d="M0,0 L24,0 L24,7 Q18,5.4 12,7 Q6,8.6 0,7 Z"
            className="fill-[rgba(244,114,182,0.34)] dark:fill-[rgba(244,114,182,0.26)]"
          />
          <path
            d="M0,7 Q6,8.6 12,7 Q18,5.4 24,7"
            fill="none"
            className="stroke-[#DB2777] dark:stroke-[#F472B6]"
            strokeWidth="1.1"
            strokeDasharray="2.2,1.4"
          />
        </svg>
        <span className="px-1.5 py-0.5 rounded bg-purple-600 text-white text-[11px] font-bold leading-none">Göm</span>{' '}
        Yarı Gömülü
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="px-1.5 py-0.5 rounded bg-amber-700 text-white text-[11px] font-bold leading-none">Kök</span> Kök Artığı
      </span>
      <span className="inline-flex items-center gap-1.5" title="Klinikte çekilen diş: soluk diş üzerinde X">
        <span className="text-sm font-extrabold text-rose-600">X</span> Klinik Çekimi
      </span>
      <span className="inline-flex items-center gap-1.5" title="Klinikten önce çekilmiş (anamnez) diş ya da implantı sökülmüş diş yeri: hiç çizilmez">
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
  // Başka yere atanmış dişler: dolu yeşil görünür, tıklanamaz
  assignedTeeth = null,
  // Çene kısayolları, süt dişi düğmesi ve açıklama satırı olmadan yalnız şema
  bare = false,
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
  // Aktif tedavi planları (computePlannedOdontogram): { [num]: { filling, canal, crown, ..., items[] } } —
  // kesikli "plan" katmanı + "P" rozeti olarak mevcut ağız durumunun üzerine çizilir
  plannedOdontogramMap = {},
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
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border bg-white text-[#BE185D] dark:text-[#F9A8D4] text-[10px] sm:text-[11px] font-extrabold tracking-wide leading-none"
          style={{ borderColor: vakumlu ? '#0284C7' : bant.color || '#F9A8D4' }}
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
    const plannedState = plannedOdontogramMap?.[num] || null;
    const tone = planTone(plannedState);
    const planPaint = tone ? PLAN_KUTU[tone] : null;
    const planSatirlari = planLines(plannedState);
    const badgeEl = dentureProps
      ? null
      : renderToothOverlayBadge(tState, isUpper, size) ||
        (plannedState?.removal ? renderPlanRemovalBadge(isUpper, size) : null);
    const toothSvg = (
      <AnatomicalToothSvg
        num={num}
        toothState={tState}
        isUpper={isUpper}
        size={size}
        dentureProps={dentureProps}
        destekRole={destekRole}
        plannedState={plannedState}
      />
    );
    // Aktif plan rozeti: film noktasıyla çakışmaması için film varsa soldan biraz içeride durur
    const planBadgeEl = tone ? (
      <span
        className={`absolute z-10 -top-1.5 ${
          filmCount > 0 ? 'right-2' : '-right-1'
        } px-1 py-0.5 rounded text-[9px] sm:text-[10px] font-extrabold leading-none text-white ring-1 ring-white dark:ring-slate-100 shadow-xs ${planPaint.badge}`}
        title={planSatirlari.join(' | ')}
      >
        P
      </span>
    ) : null;

    if (mode === 'detail') {
      const planCount = planSatirlari.length;
      // Yalnızca planı olan (kaydı / filmi olmayan) diş de tıklanabilir: detay penceresinde plan görünür
      const count = history.length + filmCount + planCount;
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
        cls += `${
          planPaint ? planPaint.border : 'border-dashed border-slate-200/80 dark:border-slate-300'
        } bg-slate-50/40 ${count > 0 ? 'hover:border-emerald-500 ' : ''}${imlec}`;
      } else if (destekRole) {
        cls += `${
          destekRole.tur === 'hassas' ? 'border-amber-500 ring-1 ring-amber-300' : 'border-slate-500 ring-1 ring-slate-300'
        } ${zemin} ${count > 0 ? 'hover:border-emerald-500 ' : ''}${imlec}`;
      } else if (planPaint) {
        cls += `${planPaint.border} ${zemin} hover:border-emerald-500 cursor-pointer`;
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
              : planPaint
              ? planPaint.label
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
        ...planSatirlari,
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
              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-sky-500 ring-1 ring-white dark:ring-slate-100 z-10"
              title={`${filmCount} film`}
            />
          )}
          {planBadgeEl}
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
    const isAssigned = Boolean(assignedTeeth?.includes(num));
    const barZemin = !isPrimary && jawProtez[isUpper ? 'ust' : 'alt'].barSpan.has(num) ? 'bg-transparent' : 'bg-white';
    const archHl = !isDisallowed && isToothInArchOrQuadrant(num, selectedArch, isUpper);

    let cls = `tooth-btn relative flex flex-col items-center justify-between ${padCls} border select-none ${
      isPrimary ? primaryWidthCls : 'w-full '
    }`;
    if (isAssigned) {
      cls += 'border-emerald-700 ring-2 ring-emerald-600 bg-emerald-200 pointer-events-none';
    } else if (isSel && isDisallowed) {
      cls += 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-50/70 cursor-pointer';
    } else if (isDisallowed) {
      cls += `${
        dentureProps ? 'border-transparent bg-transparent' : 'border-slate-200 bg-slate-100/70'
      } ${onDisabledToothClick ? 'opacity-35 cursor-not-allowed' : 'opacity-25 pointer-events-none'}`;
    } else if (isSel) {
      cls += 'border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-50/60 cursor-pointer';
    } else if (archHl) {
      cls += 'border-teal-400 ring-1 ring-teal-400 bg-teal-50/60 cursor-pointer';
    } else if (dentureProps) {
      cls += 'border-transparent bg-transparent hover:border-rose-400/70 hover:bg-rose-500/10 cursor-pointer';
    } else if (allowedSet !== null) {
      cls += `border-teal-300 ${anamnezBos ? 'border-dashed ' : ''}bg-teal-50/35 hover:border-teal-500 cursor-pointer`;
    } else if (anamnezBos) {
      cls += `${
        planPaint ? planPaint.border : 'border-dashed border-slate-200/80 dark:border-slate-300'
      } bg-slate-50/40 hover:border-teal-400 cursor-pointer`;
    } else if (planPaint) {
      cls += `${planPaint.border} ${barZemin} hover:border-teal-400 cursor-pointer`;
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
            : isDisallowed
            ? 'text-slate-400'
            : planPaint
            ? planPaint.label
            : anamnezBos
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
    const tumSatirlar = [...history, ...planSatirlari];
    const toothTitle =
      isDisallowed && disabledToothHint
        ? tumSatirlar.length > 0
          ? `${disabledToothHint} (${num}: ${tumSatirlar.join(', ')})`
          : disabledToothHint
        : tumSatirlar.length > 0
        ? `${num}: ${tumSatirlar.join(', ')}`
        : undefined;

    return (
      <button
        key={num}
        type="button"
        disabled={isAssigned || (isDisallowed && !isSel && !onDisabledToothClick)}
        onClick={() => {
          if (isDisallowed && !isSel) {
            onDisabledToothClick?.(num);
            return;
          }
          onToggleTooth && onToggleTooth(num);
        }}
        onMouseEnter={() => tumSatirlar.length > 0 && setHoveredTooth({ num, history: tumSatirlar })}
        onMouseLeave={() => setHoveredTooth(null)}
        title={toothTitle}
        className={cls}
      >
        {planBadgeEl}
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
      {mode === 'interactive' && !bare && (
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
          <div className="font-bold text-teal-300 dark:text-[#5EEAD4] mb-0.5">Diş {hoveredTooth.num} Geçmişi:</div>
          {hoveredTooth.history.map((h, i) => (
            <div key={i}>• {h}</div>
          ))}
        </div>
      )}

      {!bare && (
        <OdontogramLegend size={size} showPlanned={Object.keys(plannedOdontogramMap || {}).length > 0} />
      )}
    </div>
  );
}
