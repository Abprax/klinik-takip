import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Copy, Printer } from 'lucide-react';
import { getGunRandevulari } from '../lib/api';
import { cerrahiGunListesi, cerrahiGunMetni, cerrahiGunOzeti, sonrakiCumartesi } from '../lib/cerrahi';
import { printCerrahiListesi } from '../lib/cerrahiTalimat';
import { formatDateTR, formatDoctorName, toIsoDateLocal } from '../lib/utils';
import DoctorSelect from './DoctorSelect';
import { Field, ORTO_INPUT as INPUT, OrtoModal as Modal } from './OrtoShared';

const SADE =
  'inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition disabled:opacity-50';
const IKINCIL =
  'inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 rounded-xl transition disabled:opacity-50';

/** Cerrahi gününün defter formatındaki listesi: saat, hasta, yapılacak işlem. Diş numarası yazılmaz. */
export default function CerrahiListesiModal({ cerrahiData, doctors, randevuEklenebilir, onRandevuEkle, onClose, showToast }) {
  const [tarih, setTarih] = useState(() => sonrakiCumartesi(toIsoDateLocal(new Date())));
  const [doktorId, setDoktorId] = useState(cerrahiData?.cerrahId || '');
  const [gun, setGun] = useState({ tarih: '', randevular: [], hata: '' });

  // Randevu eklenince cerrahi verisi yenilenir; liste de onunla birlikte yeniden okunur
  useEffect(() => {
    if (!tarih) return undefined;
    let iptal = false;
    getGunRandevulari(tarih)
      .then((randevular) => !iptal && setGun({ tarih, randevular, hata: '' }))
      .catch((err) => !iptal && setGun({ tarih, randevular: [], hata: err?.message || 'Randevular yüklenemedi.' }));
    return () => {
      iptal = true;
    };
  }, [tarih, cerrahiData]);

  const yukleniyor = Boolean(tarih) && gun.tarih !== tarih;
  const liste = useMemo(
    () =>
      cerrahiGunListesi({
        randevular: gun.tarih === tarih ? gun.randevular : [],
        tarih,
        doktorId,
        items: cerrahiData?.items || [],
      }),
    [gun, tarih, doktorId, cerrahiData]
  );
  const bos = yukleniyor || liste.satirlar.length === 0;

  const kopyala = async () => {
    try {
      await navigator.clipboard.writeText(cerrahiGunMetni(liste));
      showToast?.('Liste kopyalandı.', 'success');
    } catch {
      showToast?.('Kopyalanamadı; listeyi seçip elle kopyalayın.', 'error');
    }
  };
  const yazdir = () => {
    const cerrah = doctors.find((d) => d.id === doktorId);
    if (!printCerrahiListesi({ liste, cerrah: cerrah ? formatDoctorName(cerrah) : '' })) {
      showToast?.('Yazdırma penceresi açılamadı. Açılır pencere iznini kontrol edin.', 'error');
    }
  };

  return (
    <Modal
      title="Cerrahi Listesi"
      onClose={onClose}
      onSubmit={(e) => e.preventDefault()}
      footer={
        <>
          <button type="button" onClick={onClose} className={SADE}>Kapat</button>
          {randevuEklenebilir && (
            <button type="button" disabled={!tarih} onClick={() => onRandevuEkle({ tarih, doktorId })} className={IKINCIL}>
              <CalendarPlus className="w-4 h-4" />
              Randevu Ekle
            </button>
          )}
          <button type="button" disabled={bos} onClick={kopyala} className={IKINCIL}>
            <Copy className="w-4 h-4" />
            Kopyala
          </button>
          <button
            type="button"
            disabled={bos}
            onClick={yazdir}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            Yazdır
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <Field label="Tarih">
          <input type="date" value={tarih} onChange={(e) => setTarih(e.target.value)} className={INPUT} />
        </Field>
        <DoctorSelect
          id="cerrahiListeDoktor"
          label="Cerrah"
          value={doktorId || 'ALL'}
          onChange={(v) => setDoktorId(v === 'ALL' ? '' : v)}
          doctors={doctors}
          includeAllOption
          allLabel="Tüm cerrahi randevuları"
        />
      </div>
      {gun.hata && !yukleniyor && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
          {gun.hata}
        </div>
      )}
      <div className="rounded-xl border border-slate-200 overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5 bg-slate-50 border-b border-slate-200">
          <b className="text-base text-slate-900 tabular-nums">{formatDateTR(tarih)}</b>
          {!bos && <span className="text-sm font-semibold text-indigo-800">{cerrahiGunOzeti(liste)}</span>}
        </div>
        {bos ? (
          <div className="p-6 text-center text-sm text-slate-500">
            {yukleniyor ? 'Randevular yükleniyor...' : 'Bu günde cerrahi randevusu yok.'}
          </div>
        ) : (
          <ol className="divide-y divide-slate-100">
            {liste.satirlar.map((s) => (
              <li key={s.key} className="flex gap-3 px-4 py-2 text-[0.9375rem] text-slate-900">
                <span className="font-bold tabular-nums shrink-0">{s.saat}</span>
                <span className="min-w-0">
                  {s.hasta} <span className="text-slate-600">({s.etiket})</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Modal>
  );
}
