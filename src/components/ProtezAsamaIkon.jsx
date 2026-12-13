// Protez zaman çizelgesindeki aşama minisimgeleri (24x24).
// Gradient kimlikleri useId ile örneğe özeldir: aynı simge sayfada birçok kez çizilebilir.
import { useId } from 'react';

// Koordinatlar viewBox birimindedir (userSpaceOnUse)
function Grad({ id, x1, y1, x2, y2, stops }) {
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
      {stops.map(([offset, color]) => (
        <stop key={offset} offset={offset} stopColor={color} />
      ))}
    </linearGradient>
  );
}

// Dentin provasının diş silueti (mat ve glaze'li aynı)
const DENTIN_DIS =
  'M4.6 10.2C4.6 6.1 6.9 4.2 9.4 4.2C10.7 4.2 11.4 5 12 5C12.6 5 13.3 4.2 14.6 4.2C17.1 4.2 19.4 6.1 19.4 10.2C19.4 13.5 18.2 17.2 17 19.2C16.4 20.1 15.4 20.2 14.6 19.3L13.2 17.2C12.7 16.4 11.3 16.4 10.8 17.2L9.4 19.3C8.6 20.2 7.6 20.1 7 19.2C5.8 17.2 4.6 13.5 4.6 10.2Z';

const IKONLAR = {
  // İyileşme başlığı
  healing: (url, id) => (
    <>
      <defs>
        <Grad id={id('metal')} x1="6" y1="3" x2="18" y2="14" stops={[['0%', '#f8fafc'], ['45%', '#cbd5e1'], ['85%', '#64748b'], ['100%', '#94a3b8']]} />
        <Grad id={id('gum')} x1="2" y1="14" x2="22" y2="21" stops={[['0%', '#fb7185'], ['100%', '#be123c']]} />
      </defs>
      <rect x="9.5" y="15" width="5" height="6.5" rx="1.2" fill="#94a3b8" stroke="#334155" strokeWidth="1.1" />
      <path d="M9.5 17.6h5M9.5 19.6h5" stroke="#334155" strokeWidth="0.9" />
      <path d="M2.5 16.5C4.5 13.5 7 13.5 8.5 14.5H15.5C17 13.5 19.5 13.5 21.5 16.5C20 18 17.5 18.5 15.5 17.5H8.5C6.5 18.5 4 18 2.5 16.5Z" fill={url('gum')} stroke="#881337" strokeWidth="0.9" />
      <path d="M7 6.5C7 4.6 9.2 3.5 12 3.5C14.8 3.5 17 4.6 17 6.5V14.5H7V6.5Z" fill={url('metal')} stroke="#334155" strokeWidth="1.1" />
      <ellipse cx="12" cy="6.2" rx="4.2" ry="1.6" fill="#f1f5f9" stroke="#64748b" strokeWidth="0.7" />
      <ellipse cx="12" cy="6.2" rx="1.6" ry="0.65" fill="#334155" />
    </>
  ),
  // Ölçü postu (sarı anodize çubuk + turkuaz silikon)
  post_imp: (url, id) => (
    <>
      <defs>
        <Grad id={id('anodized')} x1="8" y1="2" x2="16" y2="16" stops={[['0%', '#fef9c3'], ['32%', '#facc15'], ['68%', '#eab308'], ['100%', '#a16207']]} />
        <Grad id={id('silicone')} x1="3" y1="12" x2="21" y2="21" stops={[['0%', '#67e8f9'], ['60%', '#06b6d4'], ['100%', '#0e7490']]} />
      </defs>
      <path d="M3.5 13.5C3.5 11.8 4.8 11 6.5 11H17.5C19.2 11 20.5 11.8 20.5 13.5V17.5C20.5 19.5 18.5 21 12 21C5.5 21 3.5 19.5 3.5 17.5V13.5Z" fill={url('silicone')} stroke="#0e7490" strokeWidth="1.1" />
      <rect x="8.8" y="3" width="6.4" height="12.5" rx="1.2" fill={url('anodized')} stroke="#713f12" strokeWidth="1.1" />
      <path d="M8.5 6.5H15.5M8.5 9.3H15.5M8.5 12.1H15.5" stroke="#713f12" strokeWidth="1.15" />
      <rect x="10.4" y="1.4" width="3.2" height="2" rx="0.6" fill="#fef08a" stroke="#713f12" strokeWidth="0.9" />
      <path d="M10.5 4.2V14" stroke="#ffffff" strokeWidth="1.1" strokeLinecap="round" opacity="0.75" />
    </>
  ),
  // Abutment ölçüsü (titanyum abutment + mor silikon)
  abut_imp: (url, id) => (
    <>
      <defs>
        <Grad id={id('titanium')} x1="7" y1="3" x2="17" y2="15" stops={[['0%', '#f8fafc'], ['35%', '#cbd5e1'], ['70%', '#64748b'], ['100%', '#94a3b8']]} />
        <Grad id={id('purple')} x1="3" y1="13" x2="21" y2="21" stops={[['0%', '#c084fc'], ['55%', '#9333ea'], ['100%', '#6b21a8']]} />
      </defs>
      <path d="M3.5 14C3.5 12.3 4.8 11.5 6.5 11.5H17.5C19.2 11.5 20.5 12.3 20.5 14V17.5C20.5 19.5 18.5 21 12 21C5.5 21 3.5 19.5 3.5 17.5V14Z" fill={url('purple')} stroke="#581c87" strokeWidth="1.1" />
      <path d="M9.4 3.4C9.6 2.6 10.6 2.3 12 2.3C13.4 2.3 14.4 2.6 14.6 3.4L16.4 13.8C16.5 14.6 14.6 15.4 12 15.4C9.4 15.4 7.5 14.6 7.6 13.8L9.4 3.4Z" fill={url('titanium')} stroke="#334155" strokeWidth="1.1" />
      <path d="M7.4 13.2C9 14.2 15 14.2 16.6 13.2" stroke="#f8fafc" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M10.5 4.6L9.6 11.8" stroke="#ffffff" strokeWidth="1.25" strokeLinecap="round" opacity="0.85" />
    </>
  ),
  // Metal prova
  metal_tryin: (url, id) => (
    <>
      <defs>
        <Grad id={id('steel')} x1="3" y1="5" x2="21" y2="19" stops={[['0%', '#f8fafc'], ['28%', '#94a3b8'], ['52%', '#e2e8f0'], ['76%', '#475569'], ['100%', '#94a3b8']]} />
      </defs>
      <path d="M4.2 10C4.2 5.9 6.6 4 9.2 4C10.6 4 11.3 5 12 5C12.7 5 13.4 4 14.8 4C17.4 4 19.8 5.9 19.8 10C19.8 13.2 18.7 16.4 17.7 18.6C17.3 19.5 16.4 19.8 15.5 19.5L13.6 17.4C12.8 16.6 11.2 16.6 10.4 17.4L8.5 19.5C7.6 19.8 6.7 19.5 6.3 18.6C5.3 16.4 4.2 13.2 4.2 10Z" fill={url('steel')} stroke="#334155" strokeWidth="1.25" />
      <path d="M6.8 14.6L14.2 6.2" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" opacity="0.8" />
      <path d="M5.6 14.8C8 15.8 16 15.8 18.4 14.8" stroke="#1e293b" strokeWidth="1.25" strokeLinecap="round" />
      <path d="M19.2 2.4L19.8 4.2L21.6 4.8L19.8 5.4L19.2 7.2L18.6 5.4L16.8 4.8L18.6 4.2L19.2 2.4Z" fill="#e2e8f0" stroke="#475569" strokeWidth="0.4" />
    </>
  ),
  // Zirkon core altyapı
  zirkon_core: (url, id) => (
    <>
      <defs>
        <Grad id={id('core')} x1="5" y1="4" x2="19" y2="20" stops={[['0%', '#ffffff'], ['55%', '#f1f5f9'], ['85%', '#dbeafe'], ['100%', '#bae6fd']]} />
      </defs>
      <path d="M4.4 10.1C4.4 6 6.7 4.1 9.3 4.1C10.6 4.1 11.3 4.9 12 4.9C12.7 4.9 13.4 4.1 14.7 4.1C17.3 4.1 19.6 6 19.6 10.1C19.6 13.3 18.5 16.5 17.5 18.7C17.1 19.5 16.2 19.8 15.3 19.4L13.5 17.4C12.7 16.6 11.3 16.6 10.5 17.4L8.7 19.4C7.8 19.8 6.9 19.5 6.5 18.7C5.5 16.5 4.4 13.3 4.4 10.1Z" fill={url('core')} stroke="#0284c7" strokeWidth="1.35" />
      <path d="M5.8 14.6C8.1 15.6 15.9 15.6 18.2 14.6" stroke="#38bdf8" strokeWidth="1.35" strokeLinecap="round" />
      <path d="M12 6.8L14.8 10.2L12 13.2L9.2 10.2Z" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="0.9" />
    </>
  ),
  // Dentin prova, glaze'siz (mat)
  dentin_matte: (url, id) => (
    <>
      <defs>
        <Grad id={id('matte')} x1="12" y1="4" x2="12" y2="20" stops={[['0%', '#e7dcc8'], ['55%', '#d6c2a3'], ['100%', '#b09169']]} />
      </defs>
      <path d={DENTIN_DIS} fill={url('matte')} stroke="#786349" strokeWidth="1.25" />
      <path d="M6.8 12.2C9 13.2 15 13.2 17.2 12.2" stroke="#8c7355" strokeWidth="1" strokeDasharray="1.8 1.8" strokeLinecap="round" />
      <circle cx="9.2" cy="8.5" r="0.8" fill="#8c7355" opacity="0.55" />
      <circle cx="14.6" cy="9.2" r="0.8" fill="#8c7355" opacity="0.55" />
      <circle cx="12" cy="10.4" r="0.7" fill="#8c7355" opacity="0.45" />
    </>
  ),
  // Dentin prova, glaze'li (parlak)
  dentin_glaze: (url, id) => (
    <>
      <defs>
        <Grad id={id('glaze')} x1="12" y1="4" x2="12" y2="20" stops={[['0%', '#ffffff'], ['38%', '#fef9e7'], ['75%', '#f6d594'], ['100%', '#d9973b']]} />
      </defs>
      <path d={DENTIN_DIS} fill={url('glaze')} stroke="#b45309" strokeWidth="1.2" />
      <path d="M7.2 7.4C8.1 6.1 9.5 5.9 10.6 6.3" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
      <path d="M7.2 10.4L7.7 12.2" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.9" />
      <path d="M19.2 1.8L20 4.2L22.4 5L20 5.8L19.2 8.2L18.4 5.8L16 5L18.4 4.2L19.2 1.8Z" fill="#fde047" stroke="#a16207" strokeWidth="0.45" />
      <path d="M4.2 16.2L4.7 17.5L6 18L4.7 18.5L4.2 19.8L3.7 18.5L2.4 18L3.7 17.5L4.2 16.2Z" fill="#fef08a" />
    </>
  ),
  // Metal kaşık ölçü
  metal_tray: (url, id) => (
    <>
      <defs>
        <Grad id={id('tray')} x1="3" y1="3" x2="21" y2="21" stops={[['0%', '#f1f5f9'], ['100%', '#64748b']]} />
        <Grad id={id('mat')} x1="5" y1="5" x2="19" y2="16" stops={[['0%', '#67e8f9'], ['55%', '#06b6d4'], ['100%', '#0e7490']]} />
      </defs>
      <path d="M10.2 16.5H13.8V21C13.8 21.8 13.1 22.3 12 22.3C10.9 22.3 10.2 21.8 10.2 21V16.5Z" fill={url('tray')} stroke="#334155" strokeWidth="1.15" />
      <path d="M4 5.5C4 3.8 5.2 2.8 6.8 2.8H8.2C9.2 2.8 9.8 3.5 9.8 4.5V9.2C9.8 10.5 10.8 11.4 12 11.4C13.2 11.4 14.2 10.5 14.2 9.2V4.5C14.2 3.5 14.8 2.8 15.8 2.8H17.2C18.8 2.8 20 3.8 20 5.5V10.5C20 14.7 16.4 17.5 12 17.5C7.6 17.5 4 14.7 4 10.5V5.5Z" fill={url('tray')} stroke="#334155" strokeWidth="1.15" />
      <path d="M5.6 5.6C5.6 4.7 6.2 4.3 7 4.3H7.8C8.1 4.3 8.3 4.6 8.3 5V9.5C8.3 11.5 10 13 12 13C14 13 15.7 11.5 15.7 9.5V5C15.7 4.6 15.9 4.3 16.2 4.3H17C17.8 4.3 18.4 4.7 18.4 5.6V10.3C18.4 13.7 15.5 16 12 16C8.5 16 5.6 13.7 5.6 10.3V5.6Z" fill={url('mat')} />
      <circle cx="7" cy="7.2" r="0.85" fill="#083344" opacity="0.55" />
      <circle cx="7.6" cy="11.2" r="0.85" fill="#083344" opacity="0.55" />
      <circle cx="12" cy="14.3" r="0.85" fill="#083344" opacity="0.55" />
      <circle cx="16.4" cy="11.2" r="0.85" fill="#083344" opacity="0.55" />
      <circle cx="17" cy="7.2" r="0.85" fill="#083344" opacity="0.55" />
    </>
  ),
  // Kişisel kaşık ölçü
  custom_tray: (url, id) => (
    <>
      <defs>
        <Grad id={id('acrylic')} x1="4" y1="3" x2="20" y2="21" stops={[['0%', '#f9a8d4'], ['55%', '#ec4899'], ['100%', '#be185d']]} />
        <Grad id={id('border')} x1="5" y1="4" x2="19" y2="16" stops={[['0%', '#a7f3d0'], ['60%', '#10b981'], ['100%', '#047857']]} />
      </defs>
      <path d="M10.4 16.6H13.6V20.5C13.6 21.3 12.9 21.8 12 21.8C11.1 21.8 10.4 21.3 10.4 20.5V16.6Z" fill={url('acrylic')} stroke="#831843" strokeWidth="1.15" />
      <path d="M4.2 5.6C4.2 3.9 5.5 2.8 7.2 2.8H8.4C9.3 2.8 9.9 3.5 9.9 4.5V9C9.9 10.4 10.9 11.3 12 11.3C13.1 11.3 14.1 10.4 14.1 9V4.5C14.1 3.5 14.7 2.8 15.6 2.8H16.8C18.5 2.8 19.8 3.9 19.8 5.6V10.4C19.8 14.6 16.3 17.3 12 17.3C7.7 17.3 4.2 14.6 4.2 10.4V5.6Z" fill={url('acrylic')} stroke="#831843" strokeWidth="1.15" />
      <path d="M6.2 5.7C6.2 5 6.6 4.6 7.3 4.6H7.9C8.2 4.6 8.4 4.8 8.4 5.2V9.3C8.4 11.4 10 13 12 13C14 13 15.6 11.4 15.6 9.3V5.2C15.6 4.8 15.8 4.6 16.1 4.6H16.7C17.4 4.6 17.8 5 17.8 5.7V10.1C17.8 13.3 15.2 15.4 12 15.4C8.8 15.4 6.2 13.3 6.2 10.1V5.7Z" fill="none" stroke={url('border')} strokeWidth="2.1" />
    </>
  ),
  // İskelet prova (HBP)
  rpd_frame: (url, id) => (
    <>
      <defs>
        <Grad id={id('chrome')} x1="3" y1="4" x2="21" y2="20" stops={[['0%', '#f8fafc'], ['35%', '#cbd5e1'], ['70%', '#64748b'], ['100%', '#e2e8f0']]} />
      </defs>
      <path d="M5 10.5C5 15.4 8.1 18.8 12 18.8C15.9 18.8 19 15.4 19 10.5" fill="none" stroke={url('chrome')} strokeWidth="3.2" strokeLinecap="round" />
      <path d="M5 10.5C5 15.4 8.1 18.8 12 18.8C15.9 18.8 19 15.4 19 10.5" fill="none" stroke="#334155" strokeWidth="0.9" strokeLinecap="round" />
      <path d="M4.8 10.5C3.2 8.8 3.2 6 5.2 4.6C6.4 3.8 7.8 4.3 8.2 5.6" fill="none" stroke="#e2e8f0" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M19.2 10.5C20.8 8.8 20.8 6 18.8 4.6C17.6 3.8 16.2 4.3 15.8 5.6" fill="none" stroke="#e2e8f0" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M6.8 12.2H17.2" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="8.5" cy="15.8" r="0.9" fill="#0f172a" />
      <circle cx="12" cy="18.6" r="0.9" fill="#0f172a" />
      <circle cx="15.5" cy="15.8" r="0.9" fill="#0f172a" />
    </>
  ),
  // Dikey boyut / kapanış
  vdo: (url, id) => (
    <>
      <defs>
        <Grad id={id('wax')} x1="4" y1="4" x2="20" y2="20" stops={[['0%', '#fda4af'], ['100%', '#e11d48']]} />
      </defs>
      <path d="M3.5 5.5C3.5 4.1 4.6 3.2 6.2 3.2H17.8C19.4 3.2 20.5 4.1 20.5 5.5V8.2C20.5 9.1 19.8 9.6 18.8 9.6H5.2C4.2 9.6 3.5 9.1 3.5 8.2V5.5Z" fill={url('wax')} stroke="#881337" strokeWidth="1" />
      <path d="M3.5 15.8C3.5 14.9 4.2 14.4 5.2 14.4H18.8C19.8 14.4 20.5 14.9 20.5 15.8V18.5C20.5 19.9 19.4 20.8 17.8 20.8H6.2C4.6 20.8 3.5 19.9 3.5 18.5V15.8Z" fill={url('wax')} stroke="#881337" strokeWidth="1" />
      <path d="M12 5.4V18.6" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
      <path d="M9.3 7.8L12 5L14.7 7.8" fill="none" stroke="#fef08a" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9.3 16.2L12 19L14.7 16.2" fill="none" stroke="#fef08a" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // Dişli prova
  teeth_tryin: (url, id) => (
    <>
      <defs>
        <Grad id={id('gum')} x1="2" y1="4" x2="22" y2="15" stops={[['0%', '#fb7185'], ['100%', '#be123c']]} />
      </defs>
      <path d="M2.5 10.5C2.5 6.4 6.5 4 12 4C17.5 4 21.5 6.4 21.5 10.5V13.2C21.5 14 20.8 14.5 19.8 14.5H4.2C3.2 14.5 2.5 14 2.5 13.2V10.5Z" fill={url('gum')} stroke="#881337" strokeWidth="1" />
      <rect x="4.1" y="11.2" width="3.5" height="6.8" rx="1.4" fill="#ffffff" stroke="#64748b" strokeWidth="0.9" />
      <rect x="7.8" y="11" width="4" height="7.6" rx="1.5" fill="#ffffff" stroke="#64748b" strokeWidth="0.9" />
      <rect x="12.2" y="11" width="4" height="7.6" rx="1.5" fill="#ffffff" stroke="#64748b" strokeWidth="0.9" />
      <rect x="16.4" y="11.2" width="3.5" height="6.8" rx="1.4" fill="#ffffff" stroke="#64748b" strokeWidth="0.9" />
    </>
  ),
  // Teslim
  delivery: (url, id) => (
    <>
      <defs>
        <Grad id={id('green')} x1="4" y1="3" x2="20" y2="21" stops={[['0%', '#34d399'], ['100%', '#059669']]} />
      </defs>
      <circle cx="12" cy="12" r="9.5" fill={url('green')} stroke="#065f46" strokeWidth="1.2" />
      <path d="M7.6 12.2L10.6 15.2L16.8 8.8" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // Vuruk / kontrol
  sore: (url, id) => (
    <>
      <defs>
        <Grad id={id('gum')} x1="3" y1="11" x2="21" y2="20" stops={[['0%', '#fb7185'], ['100%', '#be123c']]} />
        <radialGradient id={id('glow')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="40%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M3 16.5C5.5 12.5 9.5 11 14 11.5C17.2 11.8 19.6 13.4 21 16C18.5 18.8 14.5 20.2 10.5 19.8C6.8 19.4 4.2 18.2 3 16.5Z" fill={url('gum')} stroke="#881337" strokeWidth="1" />
      <circle cx="10.5" cy="14.8" r="4.8" fill={url('glow')} />
      <circle cx="10.5" cy="14.8" r="2.1" fill="#ef4444" stroke="#fef08a" strokeWidth="1.1" />
      <path d="M19.5 3.5L13.5 10.5" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M14.3 9.6L11.8 12.6L12.8 13.5L15.3 10.5Z" fill="#f8fafc" stroke="#334155" strokeWidth="0.8" />
    </>
  ),
};

export default function ProtezAsamaIkon({ tip, size = 17, className = 'inline-block shrink-0' }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const ciz = IKONLAR[tip];
  if (!ciz) return null;
  const id = (ad) => `pai-${uid}-${ad}`;
  const url = (ad) => `url(#${id(ad)})`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      {ciz(url, id)}
    </svg>
  );
}
