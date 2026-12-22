import { useEffect, useRef, useState } from 'react';
import { formatDoctorName, parseDisNoDisplay } from '../../lib/utils';

export const saatNokta = (s) => String(s || '').replace(':', '.');

const UNVAN = /^((Prof|Doç|Dr|Uzm|Dt|Öğr|Üyesi)\.?\s+)+/i;
/** Dar yerlerde unvansız ad */
export const kisaHekim = (doc) => formatDoctorName(doc).replace(UNVAN, '');

const UZMANLIK = { 'Genel Diş Hekimi': 'Genel', 'Ağız, Diş ve Çene Cerrahisi': 'Cerrahi' };
export const kisaUzmanlik = (doc) => {
  const u = String(doc?.uzmanlik || '').trim();
  return UZMANLIK[u] || u.replace(/\s*\(.*\)$/, '');
};

/** Hastanın sağlığını ilgilendiren randevu notu kırmızı yazılır */
export const saglikNotuMu = (not) => /alerji|sulandırıcı|pıhtı|gebe|hamile|kalp|bulaşıcı|hepatit|hiv/i.test(String(not || ''));

// Süt dişi kadranları (5-8) daimi kadranlarla aynı köşeye düşer
const kadran = (n) => ((Math.floor(n / 10) - 1) % 4) + 1;

/** Dişler, çenedeki yerini gösteren köşe çizgisiyle. Kadran başına tek işaret. */
export function DisKosesi({ disNo = '' }) {
  const { teeth, etiketler } = parseDisNoDisplay(disNo);
  if (!teeth.length && !etiketler.length) return null;
  const gruplar = [1, 2, 4, 3].map((k) => [k, teeth.filter((n) => kadran(n) === k)]).filter(([, l]) => l.length);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 align-middle">
      {etiketler.length > 0 && <span className="text-[0.8125rem]">{etiketler.join(', ')}</span>}
      {gruplar.map(([k, l]) => (
        <span key={k} className={`df-dis k${k} max-w-full !whitespace-normal`} aria-label={`Diş ${l.join(', ')}`}>
          {l.join(' ')}
        </span>
      ))}
    </span>
  );
}

/** "⋯" menüsü: ikinci derecedeki işlemler. secenekler: [etiket, işlev, tehlikeli?] */
export function DigerMenu({ etiket, secenekler, children = null, className = '' }) {
  const [acik, setAcik] = useState(false);
  const [yukari, setYukari] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!acik) return undefined;
    const kapat = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setAcik(false);
    };
    document.addEventListener('pointerdown', kapat);
    document.addEventListener('keydown', kapat);
    return () => {
      document.removeEventListener('pointerdown', kapat);
      document.removeEventListener('keydown', kapat);
    };
  }, [acik]);
  const liste = secenekler.filter(Boolean);
  if (liste.length === 0) return null;
  return (
    <span ref={ref} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={acik}
        aria-label={children ? undefined : etiket}
        onClick={(e) => {
          const kutu = e.currentTarget.getBoundingClientRect();
          const boy = liste.length * 44 + 24;
          setYukari(kutu.bottom + boy > window.innerHeight && kutu.top > boy);
          setAcik((v) => !v);
        }}
        className={children ? 'df-cizgi' : 'w-11 h-11 text-lg df-mut'}
      >
        {children || '⋯'}
      </button>
      {acik && (
        <span role="menu" className={`df-menu right-0 ${yukari ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
          {liste.map(([ad, islev, tehlikeli]) => (
            <button
              key={ad}
              type="button"
              role="menuitem"
              className={tehlikeli ? 'df-red' : ''}
              onClick={() => {
                setAcik(false);
                islev();
              }}
            >
              {ad}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
