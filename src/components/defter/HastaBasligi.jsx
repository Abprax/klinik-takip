import { useRole } from '../../lib/role';
import { cerrahiAsama } from '../../lib/cerrahi';
import { ortoAsama } from '../../lib/orto';
import { formatDoctorName, formatTL, parseIsoDateLocal } from '../../lib/utils';
import { DAYS_TR, MONTHS_TR } from '../../lib/constants';
import { DigerMenu, saatNokta } from './parcalar';

function yas(dogum) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dogum || ''))) return null;
  const d = parseIsoDateLocal(dogum);
  const b = new Date();
  const y = b.getFullYear() - d.getFullYear() - (b.getMonth() < d.getMonth() || (b.getMonth() === d.getMonth() && b.getDate() < d.getDate()) ? 1 : 0);
  return y >= 0 && y < 130 ? y : null;
}

function Olgu({ ad, renk = '', onClick, children }) {
  const icerik = (
    <>
      <span className="block text-sm df-mut">{ad}</span>
      <span className={`block text-xl leading-snug font-semibold ${renk}`}>{children}</span>
    </>
  );
  const cls = 'flex-[1_1_11rem] min-w-0 px-2.5 py-3 text-left';
  return onClick ? (
    <button type="button" className={`${cls} hover:bg-[var(--df-off)]`} onClick={onClick}>
      {icerik}
    </button>
  ) : (
    <div className={cls}>{icerik}</div>
  );
}

/** Yeni görünüm: hasta kartının üst bölümü (ad, düğmeler, dört temel bilgi, sekmeler) */
export default function HastaBasligi({
  detay,
  saglik,
  siradaki,
  ortoItem,
  cerrahiItem,
  doctors,
  sekmeler,
  sekme,
  onSekme,
  onOdemeAl,
  onKapat,
  onHekimDegistir,
  hekimGecmisi,
  onIslemEkle,
  onRandevu,
  menu,
}) {
  const { isDoctor } = useRole();
  const p = detay.profile || {};
  const y = yas(p.dogumTarihi);
  const alerji = (saglik.alerjikIlaclar || []).map((a) => (typeof a === 'string' ? a : a.ad || a.isim || a.name || '')).filter(Boolean);
  const etiketler = (saglik.etiketler || []).map((e) => (typeof e === 'string' ? e : e.ad || e.label || '')).filter(Boolean);
  const randevu = siradaki[0];
  const randevuGun = randevu && parseIsoDateLocal(randevu.tarih);
  const bakiye = Number(detay.bakiye) || 0;
  const plan = (detay.treatmentPlans || []).find((x) => ['Planlandı', 'Onaylandı'].includes(x.durum));

  return (
    <header>
      <button type="button" onClick={onKapat} className="df-yazi !min-h-9 -mt-2">
        ‹ Hasta listesi
      </button>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
        <div className="min-w-0">
          <h1 className="df-baslik">{detay.hastaAdi}</h1>
          <p className="mt-2 text-base df-mut">
            {y !== null && `${y} yaşında. `}
            {p.protokolNo && `Protokol ${p.protokolNo}. `}
            {p.tcNo && `TC ${p.tcNo}. `}
            {p.telefon && (
              <a href={`tel:${p.telefon}`} className="underline underline-offset-3 whitespace-nowrap">
                {p.telefon}
              </a>
            )}
            {p.telefon2 && (
              <>
                {', '}
                <a href={`tel:${p.telefon2}`} className="underline underline-offset-3 whitespace-nowrap">
                  {p.telefon2}
                </a>{' '}
                ({p.iletisimKisi || 'iletişim kişisi'}
                {p.hatirlatmaIletisim ? ', hatırlatmalar buna gider' : ''})
              </>
            )}
          </p>
          <p className="text-base df-mut">
            <label>
              Hekimi{' '}
              <select
                value={p.doktorId || ''}
                onChange={(e) => onHekimDegistir(e.target.value)}
                className="bg-transparent text-[var(--df-ink)] font-semibold cursor-pointer min-h-8 max-w-full"
              >
                <option value="">Atanmamış</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {formatDoctorName(doc)}
                  </option>
                ))}
              </select>
            </label>{' '}
            {hekimGecmisi}
          </p>
          {(ortoItem || cerrahiItem || p.teklifTakip?.durum === 'red') && (
            <p className="text-base font-semibold">
              {[
                ortoItem && `Ortodonti: ${ortoAsama(ortoItem.asama).label}`,
                cerrahiItem && `Cerrahi: ${cerrahiAsama(cerrahiItem.asama).label}`,
                p.teklifTakip?.durum === 'red' && 'Teklifi reddetti',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          {p.not && <p className="mt-1 text-base">{p.not}</p>}
        </div>
        <div className="df-dugmeler flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button type="button" className="df-dolu" onClick={onIslemEkle}>
            İşlem ekle
          </button>
          <button type="button" className="df-cizgi" onClick={onOdemeAl}>
            Ödeme al
          </button>
          {onRandevu && (
            <button type="button" className="df-cizgi" onClick={onRandevu}>
              Randevu ver
            </button>
          )}
          <DigerMenu etiket={`${detay.hastaAdi} için diğer işlemler`} secenekler={menu} />
        </div>
      </div>

      <div className="flex flex-wrap border-y border-[var(--df-line)]">
        <Olgu ad="Sağlık uyarısı" renk={alerji.length || etiketler.length ? 'df-red' : ''} onClick={() => onSekme('saglik')}>
          {[...alerji, ...etiketler].join(', ') || 'Girilmemiş'}
        </Olgu>
        <Olgu
          ad={bakiye < 0 ? 'Avans' : isDoctor && !bakiye ? 'Bakiye' : 'Kalan borç'}
          renk={bakiye > 0 ? 'df-red' : ''}
          onClick={() => onSekme('odeme')}
        >
          {bakiye === 0 ? 'Yok' : formatTL(Math.abs(bakiye))}
        </Olgu>
        <Olgu ad="Sonraki randevu">
          {randevu
            ? `${randevuGun.getDate()} ${MONTHS_TR[randevuGun.getMonth()]} ${DAYS_TR[randevuGun.getDay()]} ${saatNokta(randevu.baslangicSaati)}`
            : 'Yok'}
        </Olgu>
        <Olgu ad="Sırada" onClick={() => onSekme('plan')}>
          {plan ? [plan.islem, plan.disNo].filter(Boolean).join(', ') : 'Plan yok'}
        </Olgu>
      </div>

      <div role="tablist" aria-label="Hasta kartı bölümleri" className="flex gap-6 overflow-x-auto px-2.5 pt-2 border-b border-[var(--df-line)]">
        {sekmeler.map(([id, ad]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={sekme === id}
            onClick={() => onSekme(id)}
            className={`shrink-0 min-h-11 text-base font-semibold border-b-[3px] ${
              sekme === id ? 'border-[var(--df-main-yazi)]' : 'border-transparent df-mut'
            }`}
          >
            {ad}
          </button>
        ))}
      </div>
    </header>
  );
}
