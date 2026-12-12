import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Contrast,
  Hand,
  Maximize2,
  Minimize2,
  Ruler,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FILM_CIHAZ_OLCEKLERI } from '../lib/constants';

// Röntgen görüntüleyici: tekerlek/pinch ile zoom, sürükleyerek kaydırma,
// cetvel ile ölçüm (bilinen bir uzunlukla kalibre edilir), parlaklık/kontrast/negatif.
// Canvas kullanılmaz (imzalı URL'lerde CORS sorunu çıkmasın diye); filtreler CSS ile,
// ölçümler görüntü piksel koordinatında bir SVG katmanında tutulur.

const MIN_SCALE_FACTOR = 0.5; // sığdırma ölçeğinin en az yarısı
const MAX_SCALE = 12; // doğal piksel başına en fazla 12 ekran pikseli
const HANDLE_HIT_PX = 14;
const CALIB_PREFIX = 'xray-calib:';

function readCalibration(key) {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(CALIB_PREFIX + key);
    const v = raw ? Number(raw) : NaN;
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

function writeCalibration(key, mmPerPx) {
  if (!key) return;
  try {
    if (mmPerPx) localStorage.setItem(CALIB_PREFIX + key, String(mmPerPx));
    else localStorage.removeItem(CALIB_PREFIX + key);
  } catch {
    /* depolama yoksa kalibrasyon yalnızca bu oturumda kalır */
  }
}

// Cihaz ölçeği: önce bu cihazda kaydedilen (localStorage), yoksa koddaki sabit
const DEVICE_PREFIX = 'xray-calib-device:';
const ASPECT_TOLERANCE = 0.03;

function readDeviceScale(filmType) {
  if (!filmType) return null;
  try {
    const raw = localStorage.getItem(DEVICE_PREFIX + filmType);
    if (raw) {
      const v = JSON.parse(raw);
      if (Number(v?.mmGenislik) > 0) return { mmGenislik: Number(v.mmGenislik), enBoy: Number(v.enBoy) || null, local: true };
    }
  } catch {
    /* yoksa koddaki sabit */
  }
  const c = FILM_CIHAZ_OLCEKLERI[filmType];
  return c && Number(c.mmGenislik) > 0 ? { mmGenislik: Number(c.mmGenislik), enBoy: Number(c.enBoy) || null, local: false } : null;
}

function writeDeviceScale(filmType, value) {
  try {
    if (value) localStorage.setItem(DEVICE_PREFIX + filmType, JSON.stringify(value));
    else localStorage.removeItem(DEVICE_PREFIX + filmType);
  } catch {
    /* depolama yoksa yalnızca bu oturumda */
  }
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export default function XrayViewer({
  src,
  calibrationKey = '',
  filmType = '',
  className = '',
  emptyText = 'Görsel yükleniyor...',
}) {
  const containerRef = useRef(null);
  const [loaded, setLoaded] = useState(null); // { w, h, src }
  const natural = loaded && loaded.src === src ? loaded : null;
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const fitScaleRef = useRef(1);

  const [mode, setMode] = useState('pan'); // 'pan' | 'ruler' | 'calibrate'
  const [measures, setMeasures] = useState([]); // [{ a:{x,y}, b:{x,y} }]
  const [draft, setDraft] = useState(null); // çizilmekte olan çizgi
  const [calibLine, setCalibLine] = useState(null); // kalibrasyon için çizilen çizgi
  const [calibMm, setCalibMm] = useState('10');
  // Kalibrasyon "görüntü genişliği başına mm" olarak saklanır; böylece küçük önizleme
  // ile tam çözünürlüklü dosya arasında geçişte ölçek bozulmaz.
  const [mmPerWidth, setMmPerWidth] = useState(() => readCalibration(calibrationKey));
  const [deviceScale, setDeviceScale] = useState(() => readDeviceScale(filmType));
  const supportsDeviceScale = Boolean(filmType) && Object.prototype.hasOwnProperty.call(FILM_CIHAZ_OLCEKLERI, filmType);
  const aspectOk =
    deviceScale && natural
      ? !deviceScale.enBoy || Math.abs(natural.w / natural.h / deviceScale.enBoy - 1) <= ASPECT_TOLERANCE
      : false;
  const deviceUsable = Boolean(deviceScale && natural && aspectOk);
  const calibSource = mmPerWidth ? 'film' : deviceUsable ? 'device' : null;
  const effectiveMmPerWidth = mmPerWidth || (deviceUsable ? deviceScale.mmGenislik : null);
  const mmPerPx = effectiveMmPerWidth && natural ? effectiveMmPerWidth / natural.w : null;

  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [invert, setInvert] = useState(false);
  const [showAdjust, setShowAdjust] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const pointersRef = useRef(new Map());
  const gestureRef = useRef(null);

  // Film değişince her şeyi sıfırla
  useEffect(() => {
    setMeasures([]);
    setDraft(null);
    setCalibLine(null);
    setMmPerWidth(readCalibration(calibrationKey));
    setDeviceScale(readDeviceScale(filmType));
    setMode('pan');
  }, [src, calibrationKey, filmType]);

  const fitToView = useCallback(() => {
    const el = containerRef.current;
    if (!el || !natural) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    if (!cw || !ch) return;
    const s = Math.min(cw / natural.w, ch / natural.h);
    fitScaleRef.current = s;
    setView({ scale: s, x: (cw - natural.w * s) / 2, y: (ch - natural.h * s) / 2 });
  }, [natural]);

  useLayoutEffect(() => {
    fitToView();
  }, [fitToView, fullscreen]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let last = { w: el.clientWidth, h: el.clientHeight };
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w === last.w && h === last.h) return;
      // Kullanıcı hâlâ sığdırılmış görünümdeyse yeniden sığdır
      const atFit = Math.abs(viewRef.current.scale - fitScaleRef.current) < 1e-6;
      last = { w, h };
      if (atFit) fitToView();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitToView]);

  const clampScale = (s) => Math.min(MAX_SCALE, Math.max(fitScaleRef.current * MIN_SCALE_FACTOR, s));

  const zoomAt = useCallback((factor, cx, cy) => {
    setView((v) => {
      const ns = clampScale(v.scale * factor);
      const k = ns / v.scale;
      return { scale: ns, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k };
    });
  }, []);

  const zoomCenter = (factor) => {
    const el = containerRef.current;
    if (!el) return;
    zoomAt(factor, el.clientWidth / 2, el.clientHeight / 2);
  };

  // React'in onWheel'i passive olduğu için sayfa kaymasını engelleyemez; elle bağlıyoruz
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
      zoomAt(factor, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt, fullscreen]);

  useEffect(() => {
    if (!fullscreen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [fullscreen]);

  const toLocal = (e) => {
    const r = containerRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toImage = (p) => {
    const v = viewRef.current;
    return { x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale };
  };
  const clampToImage = (p) =>
    natural ? { x: Math.min(natural.w, Math.max(0, p.x)), y: Math.min(natural.h, Math.max(0, p.y)) } : p;

  const findHandle = (localPt) => {
    const v = viewRef.current;
    const hitImg = HANDLE_HIT_PX / v.scale;
    const img = toImage(localPt);
    for (let i = measures.length - 1; i >= 0; i -= 1) {
      if (dist(img, measures[i].a) <= hitImg) return { index: i, end: 'a' };
      if (dist(img, measures[i].b) <= hitImg) return { index: i, end: 'b' };
    }
    if (calibLine) {
      if (dist(img, calibLine.a) <= hitImg) return { index: -1, end: 'a' };
      if (dist(img, calibLine.b) <= hitImg) return { index: -1, end: 'b' };
    }
    return null;
  };

  const startPinch = () => {
    const pts = [...pointersRef.current.values()];
    const v = viewRef.current;
    const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    gestureRef.current = { type: 'pinch', startDist: dist(pts[0], pts[1]) || 1, startView: v, startMid: mid };
    setDraft(null);
  };

  const onPointerDown = (e) => {
    if (!natural) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = toLocal(e);
    pointersRef.current.set(e.pointerId, p);

    if (pointersRef.current.size === 2) {
      startPinch();
      return;
    }
    if (pointersRef.current.size > 2) return;

    const handle = mode !== 'pan' ? findHandle(p) : null;
    if (handle) {
      gestureRef.current = { type: 'handle', ...handle };
      return;
    }
    if (mode === 'ruler' || mode === 'calibrate') {
      const a = clampToImage(toImage(p));
      gestureRef.current = { type: 'draw' };
      setDraft({ a, b: a });
      return;
    }
    gestureRef.current = { type: 'pan', start: p, startView: viewRef.current };
  };

  const onPointerMove = (e) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    const p = toLocal(e);
    pointersRef.current.set(e.pointerId, p);
    const g = gestureRef.current;
    if (!g) return;

    if (g.type === 'pinch' && pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()];
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const sv = g.startView;
      const ns = clampScale(sv.scale * (dist(pts[0], pts[1]) / g.startDist));
      const k = ns / sv.scale;
      setView({
        scale: ns,
        x: mid.x - (g.startMid.x - sv.x) * k,
        y: mid.y - (g.startMid.y - sv.y) * k,
      });
      return;
    }
    if (g.type === 'pan') {
      setView({ ...g.startView, x: g.startView.x + (p.x - g.start.x), y: g.startView.y + (p.y - g.start.y) });
      return;
    }
    if (g.type === 'draw') {
      const b = clampToImage(toImage(p));
      setDraft((d) => (d ? { ...d, b } : d));
      return;
    }
    if (g.type === 'handle') {
      const pt = clampToImage(toImage(p));
      if (g.index === -1) setCalibLine((c) => (c ? { ...c, [g.end]: pt } : c));
      else setMeasures((ms) => ms.map((m, i) => (i === g.index ? { ...m, [g.end]: pt } : m)));
    }
  };

  const onPointerUp = (e) => {
    pointersRef.current.delete(e.pointerId);
    const g = gestureRef.current;
    if (g?.type === 'draw' && draft) {
      const lenScreen = dist(draft.a, draft.b) * viewRef.current.scale;
      if (lenScreen >= 6) {
        if (mode === 'calibrate') setCalibLine(draft);
        else setMeasures((ms) => [...ms, draft]);
      }
      setDraft(null);
    }
    if (pointersRef.current.size === 1 && g?.type === 'pinch') {
      // Pinch bitti, kalan parmakla kaydırmaya devam et
      const [rest] = [...pointersRef.current.values()];
      gestureRef.current = { type: 'pan', start: rest, startView: viewRef.current };
      return;
    }
    if (pointersRef.current.size === 0) gestureRef.current = null;
  };

  const applyCalibration = () => {
    const mm = Number(String(calibMm).replace(',', '.'));
    if (!calibLine || !Number.isFinite(mm) || mm <= 0) return;
    const px = dist(calibLine.a, calibLine.b);
    if (px <= 0 || !natural) return;
    const v = (mm / px) * natural.w;
    setMmPerWidth(v);
    writeCalibration(calibrationKey, v);
    setCalibLine(null);
    // Cihaz ölçeği tanımlanabilen türde "tüm filmlerde kullan" düğmesi görünsün diye bu modda kal
    if (!supportsDeviceScale) setMode('ruler');
  };

  const clearCalibration = () => {
    setMmPerWidth(null);
    writeCalibration(calibrationKey, null);
  };

  // Bu filmin kalibrasyonunu aynı türdeki tüm filmler için cihaz ölçeği yap
  const saveAsDeviceScale = () => {
    if (!mmPerWidth || !natural || !filmType) return;
    const value = {
      mmGenislik: Number(mmPerWidth.toFixed(2)),
      enBoy: Number((natural.w / natural.h).toFixed(3)),
    };
    writeDeviceScale(filmType, value);
    setDeviceScale({ ...value, local: true });
  };

  const clearDeviceScale = () => {
    writeDeviceScale(filmType, null);
    setDeviceScale(readDeviceScale(filmType));
  };

  const formatLen = (line) => {
    const px = dist(line.a, line.b);
    if (mmPerPx) return `${(px * mmPerPx).toFixed(1)} mm`;
    return `${Math.round(px)} px`;
  };

  const s = view.scale;
  const filterCss = `brightness(${brightness}%) contrast(${contrast}%)${invert ? ' invert(1)' : ''}`;
  const zoomPct = natural ? Math.round((s / (fitScaleRef.current || 1)) * 100) : 100;
  const adjusted = brightness !== 100 || contrast !== 100 || invert;

  const renderLine = (line, key, { color = '#facc15', label = null, dashed = false } = {}) => {
    const mid = { x: (line.a.x + line.b.x) / 2, y: (line.a.y + line.b.y) / 2 };
    const fs = 13 / s;
    const text = label ?? formatLen(line);
    const padX = 5 / s;
    const w = text.length * fs * 0.6 + padX * 2;
    const h = fs * 1.5;
    return (
      <g key={key}>
        <line x1={line.a.x} y1={line.a.y} x2={line.b.x} y2={line.b.y} stroke="#000" strokeOpacity="0.6" strokeWidth="4" vectorEffect="non-scaling-stroke" />
        <line
          x1={line.a.x}
          y1={line.a.y}
          x2={line.b.x}
          y2={line.b.y}
          stroke={color}
          strokeWidth="2"
          strokeDasharray={dashed ? '6 4' : undefined}
          vectorEffect="non-scaling-stroke"
        />
        {[line.a, line.b].map((pt, i) => (
          <circle key={i} cx={pt.x} cy={pt.y} r={5 / s} fill={color} stroke="#000" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        <rect x={mid.x - w / 2} y={mid.y - h - 6 / s} width={w} height={h} rx={4 / s} fill="#0f172a" fillOpacity="0.85" />
        <text
          x={mid.x}
          y={mid.y - 6 / s - h / 2}
          fontSize={fs}
          fontWeight="700"
          fill={color}
          textAnchor="middle"
          dominantBaseline="central"
          style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
        >
          {text}
        </text>
      </g>
    );
  };

  const toolBtn = (active) =>
    `inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition ${
      active ? 'bg-teal-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
    }`;

  const cursorCls = mode === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair';

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-[70] flex flex-col bg-slate-950'
          : `flex flex-col bg-slate-950 overflow-hidden ${className}`
      }
    >
      <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5 bg-slate-900 border-b border-slate-800">
        <button type="button" onClick={() => setMode('pan')} className={toolBtn(mode === 'pan')} title="Kaydır / yakınlaştır">
          <Hand className="w-4 h-4" />
          <span className="hidden sm:inline">Kaydır</span>
        </button>
        <button
          type="button"
          onClick={() => setMode((m) => (m === 'ruler' ? 'pan' : 'ruler'))}
          className={toolBtn(mode === 'ruler')}
          title="Cetvel: iki nokta arasına çizin; uçları sürükleyerek düzeltebilirsiniz"
        >
          <Ruler className="w-4 h-4" />
          Cetvel
        </button>
        <button
          type="button"
          onClick={() => {
            setMode((m) => (m === 'calibrate' ? 'pan' : 'calibrate'));
            setCalibLine(null);
          }}
          className={`${toolBtn(mode === 'calibrate')} ${!mmPerPx && mode !== 'calibrate' ? 'ring-1 ring-amber-400/70' : ''}`}
          title="Uzunluğu bilinen bir nesne (ör. mevcut implant) üzerine çizip mm değerini girin"
        >
          Kalibre{calibSource === 'film' ? ' ✓' : calibSource === 'device' ? ' ✓ (cihaz)' : ''}
        </button>
        {measures.length > 0 && (
          <>
            <button type="button" onClick={() => setMeasures((ms) => ms.slice(0, -1))} className={toolBtn(false)} title="Son ölçümü geri al">
              <Undo2 className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => setMeasures([])} className={toolBtn(false)} title="Tüm ölçümleri sil">
              <Trash2 className="w-4 h-4" />
            </button>
          </>
        )}

        <span className="w-px h-5 bg-slate-700 mx-0.5" />

        <button type="button" onClick={() => zoomCenter(1 / 1.3)} className={toolBtn(false)} title="Uzaklaştır">
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="text-xs font-semibold text-slate-300 tabular-nums w-11 text-center">{zoomPct}%</span>
        <button type="button" onClick={() => zoomCenter(1.3)} className={toolBtn(false)} title="Yakınlaştır">
          <ZoomIn className="w-4 h-4" />
        </button>
        <button type="button" onClick={fitToView} className={toolBtn(false)} title="Ekrana sığdır">
          Sığdır
        </button>

        <span className="w-px h-5 bg-slate-700 mx-0.5" />

        <button type="button" onClick={() => setShowAdjust((v) => !v)} className={`${toolBtn(showAdjust)} ${adjusted && !showAdjust ? 'ring-1 ring-teal-400/70' : ''}`} title="Parlaklık / kontrast">
          <SlidersHorizontal className="w-4 h-4" />
          <span className="hidden sm:inline">Ayar</span>
        </button>
        <button type="button" onClick={() => setInvert((v) => !v)} className={toolBtn(invert)} title="Negatif (ters çevir)">
          <Contrast className="w-4 h-4" />
          <span className="hidden sm:inline">Negatif</span>
        </button>

        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          className={`${toolBtn(false)} ml-auto`}
          title={fullscreen ? 'Tam ekrandan çık (Esc)' : 'Tam ekran'}
        >
          {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {showAdjust && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2 bg-slate-900/95 border-b border-slate-800 text-xs text-slate-300">
          <label className="flex items-center gap-2 min-w-[180px] flex-1">
            <span className="w-16 shrink-0">Parlaklık</span>
            <input type="range" min="30" max="250" value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="flex-1 accent-teal-400" />
            <span className="w-9 text-right tabular-nums">{brightness}%</span>
          </label>
          <label className="flex items-center gap-2 min-w-[180px] flex-1">
            <span className="w-16 shrink-0">Kontrast</span>
            <input type="range" min="30" max="300" value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="flex-1 accent-teal-400" />
            <span className="w-9 text-right tabular-nums">{contrast}%</span>
          </label>
          <button
            type="button"
            onClick={() => {
              setBrightness(100);
              setContrast(100);
              setInvert(false);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold text-slate-200"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Sıfırla
          </button>
        </div>
      )}

      {mode === 'calibrate' && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-amber-950/80 border-b border-amber-900 text-xs text-amber-100">
          {calibLine ? (
            <>
              <span>Çizilen uzunluk gerçekte kaç mm?</span>
              <input
                type="text"
                inputMode="decimal"
                value={calibMm}
                onChange={(e) => setCalibMm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') applyCalibration();
                }}
                className="w-16 rounded-md bg-slate-900 border border-amber-700 px-2 py-1 text-amber-50 outline-none"
              />
              <span>mm</span>
              <button type="button" onClick={applyCalibration} className="px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 font-bold">
                Uygula
              </button>
              <button type="button" onClick={() => setCalibLine(null)} className="px-2 py-1 rounded-md bg-slate-800 font-semibold">
                Yeniden çiz
              </button>
            </>
          ) : mmPerWidth ? (
            <span className="font-semibold text-emerald-300">
              ✓ Bu film kalibre edildi. Cetvel artık mm gösterir.
              {supportsDeviceScale ? ' İsterseniz bu ölçeği aynı türdeki tüm filmlerde kullanabilirsiniz.' : ''}
            </span>
          ) : (
            <span>
              Uzunluğu bilinen bir nesnenin (ör. ağızdaki implant) iki ucu arasına çizgi çekin. Panoramikte büyütme bölgeye göre
              değiştiği için ölçeceğiniz bölgeye yakın bir nesne seçin.
            </span>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {mmPerWidth && supportsDeviceScale && (
              <button
                type="button"
                onClick={saveAsDeviceScale}
                className="px-2 py-1 rounded-md bg-teal-500 font-bold text-slate-950"
                title={`Bu ölçek, aynı oranda (kırpılmamış) tüm ${filmType} filmlerine otomatik uygulanır`}
              >
                Tüm {filmType.toLocaleLowerCase('tr-TR')} filmlerinde kullan
              </button>
            )}
            {mmPerWidth && (
              <button type="button" onClick={clearCalibration} className="px-2 py-1 rounded-md bg-slate-800 font-semibold text-amber-200">
                Bu filmin kalibrasyonunu kaldır
              </button>
            )}
            {deviceScale?.local && (
              <button type="button" onClick={clearDeviceScale} className="px-2 py-1 rounded-md bg-slate-800 font-semibold text-amber-200">
                Cihaz ölçeğini kaldır
              </button>
            )}
          </div>
          {deviceScale && (
            <div className="basis-full text-[11px] text-amber-200/80">
              Cihaz ölçeği ({filmType}): genişlik {deviceScale.mmGenislik} mm, oran {deviceScale.enBoy ?? '—'}
              {deviceScale.local ? ' — bu cihazda kayıtlı' : ''}
              {!aspectOk && natural ? ' — bu film farklı oranda (kırpılmış olabilir), uygulanmadı' : ''}
            </div>
          )}
        </div>
      )}

      {mode === 'ruler' && !mmPerPx && (
        <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-xs text-amber-200">
          {deviceScale && natural && !aspectOk
            ? 'Bu film standart oranda değil (kırpılmış olabilir), cihaz ölçeği uygulanmadı. '
            : 'Ölçümler piksel olarak gösteriliyor. '}
          mm için <b>Kalibre</b> ile bilinen bir uzunluk tanımlayın.
        </div>
      )}

      <div
        ref={containerRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => {
          if (mode !== 'pan') return;
          const p = toLocal(e);
          zoomAt(2, p.x, p.y);
        }}
        className={`relative flex-1 min-h-0 overflow-hidden select-none ${cursorCls}`}
        style={{ touchAction: 'none' }}
      >
        {src ? (
          <div
            className="absolute left-0 top-0 origin-top-left"
            style={{
              width: natural?.w || 'auto',
              height: natural?.h || 'auto',
              transform: `translate(${view.x}px, ${view.y}px) scale(${s})`,
              visibility: natural ? 'visible' : 'hidden',
            }}
          >
            <img
              src={src}
              alt="Röntgen"
              draggable={false}
              onLoad={(e) => setLoaded({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight, src })}
              className="block max-w-none pointer-events-none"
              style={{ width: natural?.w, height: natural?.h, filter: filterCss, imageRendering: s > 3 ? 'pixelated' : 'auto' }}
            />
            {natural && (
              <svg
                className="absolute inset-0 overflow-visible pointer-events-none"
                width={natural.w}
                height={natural.h}
                viewBox={`0 0 ${natural.w} ${natural.h}`}
              >
                {measures.map((m, i) => renderLine(m, `m${i}`))}
                {calibLine && renderLine(calibLine, 'calib', { color: '#fb923c', label: `${calibMm || '?'} mm?`, dashed: true })}
                {draft && renderLine(draft, 'draft', mode === 'calibrate' ? { color: '#fb923c', dashed: true } : {})}
              </svg>
            )}
          </div>
        ) : null}
        {(!src || !natural) && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-400 pointer-events-none">{emptyText}</div>
        )}
      </div>
    </div>
  );
}
