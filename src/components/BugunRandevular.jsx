import { useState } from 'react';
import { AlertTriangle, CalendarClock, Check, StickyNote, X } from 'lucide-react';
import { DAYS_TR, MONTHS_TR } from '../lib/constants';
import { katlamaOzeti, katlanacaklar, randevuBolumleri, sonucuGirilmedi } from '../lib/anaSayfa';
import { formatDisNoFdi, formatDoctorName, getDoctorColorStyles, parseIsoDateLocal, parseNoteMetadata } from '../lib/utils';
import { BAGLANTI, Cip, DUGME_SADE, DUGME_YESIL, HastaAdi, Kart, KartBasligi, SERIT } from './BugunOrtak';

const SUZGEC_RANDEVU = 12;
const YARIN_SATIR = 6;

function Hekim({ doc }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-slate-500 whitespace-nowrap">
      <span className={`w-2 h-2 rounded-full shrink-0 ${doc ? getDoctorColorStyles(doc.renk).dot : 'bg-slate-300'}`} />
      {doc ? formatDoctorName(doc) : 'Hekim atanmadı'}
    </span>
  );
}

function Durum({ durum }) {
  const [Icon, renk] = durum === 'Tamamlandı' ? [Check, 'text-emerald-700'] : durum === 'Gelmedi' ? [X, 'text-rose-700'] : [null, 'text-slate-500'];
  return (
    <span className={`inline-flex items-center gap-1 shrink-0 text-xs font-semibold whitespace-nowrap ${renk}`}>
      {Icon && <Icon className="w-3.5 h-3.5" aria-hidden="true" />}
      {durum}
    </span>
  );
}

/** Tek satırlık sessiz görünüm: bitmiş randevular ve sonraki günün listesi */
function SessizSatir({ grup, doc, onOpenPatient, children }) {
  return (
    <div className="px-4 sm:px-5 py-1.5 flex items-center gap-3.5 text-sm text-slate-500">
      <span className="w-[3.25rem] shrink-0 font-medium tabular-nums">{grup.bas}</span>
      <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2.5">
        <HastaAdi hasta={grup.hasta} onOpenPatient={onOpenPatient} className="text-sm font-medium text-slate-700 min-h-7 sm:min-h-0" />
        <Hekim doc={doc} />
        <span className="min-w-0 break-words">
          <span className="hidden sm:inline">· </span>
          {grup.islemler.map((a) => a.islem).filter(Boolean).join(' + ')}
        </span>
      </div>
      {children}
    </div>
  );
}

function AcikSatir({ grup, doc, simdi, onOpenPatient, onArrived, onNoShow }) {
  return (
    <div className="px-4 sm:px-5 py-2.5 sm:flex sm:gap-3.5">
      <div className="hidden sm:block w-[3.25rem] shrink-0 tabular-nums">
        <div className="text-[0.9375rem] font-bold text-slate-900">{grup.bas}</div>
        {grup.bit && <div className="text-xs text-slate-500">{grup.bit}</div>}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
          <span className="sm:hidden text-[0.9375rem] font-bold text-slate-900 tabular-nums">{grup.bas}</span>
          <HastaAdi hasta={grup.hasta} onOpenPatient={onOpenPatient} />
          <Hekim doc={doc} />
          {sonucuGirilmedi(grup, simdi) && (
            <Cip renk="sari">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              Sonucu girilmedi
            </Cip>
          )}
        </div>
        <div className="divide-y divide-slate-100">
          {grup.islemler.map((appt) => {
            const not = parseNoteMetadata(appt.not || '').cleanNote;
            return (
              <div key={appt.id} className="py-1.5 last:pb-0 first:pt-1 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1.5">
                <div className="basis-full sm:basis-0 sm:flex-1 min-w-0 text-sm text-slate-700 break-words">
                  {appt.islem}
                  {appt.disNo && <span className="text-slate-500"> · Diş {formatDisNoFdi(appt.disNo)}</span>}
                  {not && (
                    <span className="ml-2 text-amber-800">
                      <StickyNote className="inline w-3.5 h-3.5 mr-1 align-[-0.15em]" aria-label="Not:" />
                      {not}
                    </span>
                  )}
                </div>
                {appt.durum === 'Planlandı' ? (
                  <div className="flex flex-1 sm:flex-none gap-1.5 shrink-0">
                    <button type="button" onClick={() => onArrived?.(appt)} className={`${DUGME_YESIL} flex-1 sm:flex-none`}>
                      <Check className="w-4 h-4" aria-hidden="true" />
                      Geldi
                    </button>
                    <button
                      type="button"
                      onClick={() => onNoShow?.(appt)}
                      title={grup.islemler.length > 1 ? 'Randevunun bekleyen bütün işlemleri "Gelmedi" olur' : undefined}
                      className={`${DUGME_SADE} flex-1 sm:flex-none`}
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                      Gelmedi
                    </button>
                  </div>
                ) : (
                  <Durum durum={appt.durum} />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Bugünün randevuları. Katlanacaklar yalnızca ilk çizimde seçilir: işaretlenen randevu yerinde kalır. */
export function BugunRandevular({ gruplar, doctors, simdi, onOpenPatient, onArrived, onNoShow, onTakvim }) {
  const [katli] = useState(() => katlanacaklar(gruplar, simdi));
  const [eskiAcik, setEskiAcik] = useState(false);
  const [secilenHekim, setSecilenHekim] = useState(null);
  const docOf = (id) => doctors.find((d) => d.id === id);

  const sayilan = gruplar.filter((g) => g.durum !== 'iptal');
  const hekimler = [...new Set(gruplar.map((g) => g.doktorId))];
  const suzgecVar = sayilan.length >= SUZGEC_RANDEVU && hekimler.length > 1;
  const hekim = suzgecVar && hekimler.includes(secilenHekim) ? secilenHekim : null;
  const { katlanan, once, sonra, cizgi } = randevuBolumleri(gruplar, { simdi, katli, hekim });

  const satir = (g) => {
    const doc = docOf(g.doktorId);
    if (g.durum === 'bekliyor') {
      return <AcikSatir key={g.key} grup={g} doc={doc} simdi={simdi} onOpenPatient={onOpenPatient} onArrived={onArrived} onNoShow={onNoShow} />;
    }
    const durum = g.islemler.some((a) => a.durum === 'Tamamlandı') ? 'Tamamlandı' : g.durum === 'iptal' ? 'İptal' : 'Gelmedi';
    return (
      <SessizSatir key={g.key} grup={g} doc={doc} onOpenPatient={onOpenPatient}>
        <Durum durum={durum} />
      </SessizSatir>
    );
  };
  const suzgecDugmesi = (id, icerik) => (
    <button
      key={id ?? 'tumu'}
      type="button"
      aria-pressed={hekim === id}
      onClick={() => setSecilenHekim(id)}
      className={`shrink-0 inline-flex items-center gap-1.5 min-h-11 sm:min-h-0 px-3 py-1 rounded-full border text-xs font-semibold whitespace-nowrap tabular-nums transition ${
        hekim === id ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-slate-200 text-slate-600 hover:border-slate-300'
      }`}
    >
      {icerik}
    </button>
  );

  return (
    <Kart>
      <KartBasligi Icon={CalendarClock} baslik="Bugünkü Randevular" sayi={sayilan.length}>
        <button type="button" onClick={onTakvim} className={BAGLANTI}>
          Takvim →
        </button>
      </KartBasligi>
      {suzgecVar && (
        <div className="px-4 sm:px-5 py-2 flex sm:flex-wrap gap-1.5 overflow-x-auto border-b border-slate-100">
          {suzgecDugmesi(null, `Tümü ${sayilan.length}`)}
          {hekimler.map((id) => {
            const doc = docOf(id);
            return suzgecDugmesi(
              id,
              <>
                <span className={`w-2 h-2 rounded-full ${doc ? getDoctorColorStyles(doc.renk).dot : 'bg-slate-300'}`} />
                {doc ? formatDoctorName(doc) : 'Hekim atanmadı'} {sayilan.filter((g) => g.doktorId === id).length}
              </>
            );
          })}
        </div>
      )}
      <div className="divide-y divide-slate-100">
        {katlanan.length > 0 && (
          <button type="button" aria-expanded={eskiAcik} onClick={() => setEskiAcik((v) => !v)} className={SERIT}>
            <span>{katlamaOzeti(katlanan)}</span>
            <span className="shrink-0">{eskiAcik ? 'Gizle ▴' : 'Göster ▾'}</span>
          </button>
        )}
        {eskiAcik && katlanan.map(satir)}
        {once.map(satir)}
        {cizgi && (
          <div className="px-4 sm:px-5 py-1 flex items-center gap-2.5 text-xs font-bold text-teal-700 tabular-nums">
            <span className="w-10 h-0.5 bg-teal-600/40" />
            Şimdi · {simdi}
            <span className="flex-1 h-0.5 bg-teal-600/40" />
          </div>
        )}
        {sonra.map(satir)}
        {sonra.length === 0 && (
          <p className="px-4 sm:px-5 py-4 text-sm text-slate-500">
            {gruplar.length === 0 ? 'Bugün için planlanmış randevu bulunmuyor.' : 'Günün kalanında randevu yok.'}
          </p>
        )}
      </div>
    </Kart>
  );
}

/** Yarının (yarın boşsa ilk randevulu günün) kısa listesi */
export function SonrakiGun({ gun, bugunSakin, doctors, onOpenPatient, onTakvim }) {
  const [secim, setSecim] = useState(null);
  if (!gun) return null;
  const acik = secim ?? bugunSakin;
  const d = parseIsoDateLocal(gun.tarih);
  const ad = gun.yarin ? 'Yarın' : `${d.getDate()} ${MONTHS_TR[d.getMonth()]} ${DAYS_TR[d.getDay()]}`;
  const { gruplar } = gun;
  const fazla = gruplar.length - YARIN_SATIR;
  return (
    <Kart>
      <button type="button" aria-expanded={acik} onClick={() => setSecim(!acik)} className={SERIT}>
        <span>
          <span className={acik ? 'text-slate-900' : ''}>{ad}</span> · {gruplar.length} randevu
          {!acik && `, ilki ${gruplar[0].bas}`}
        </span>
        <span className="shrink-0">{acik ? 'Gizle ▴' : 'Göster ▾'}</span>
      </button>
      {acik && (
        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {gruplar.slice(0, YARIN_SATIR).map((g) => (
            <SessizSatir key={g.key} grup={g} doc={doctors.find((x) => x.id === g.doktorId)} onOpenPatient={onOpenPatient} />
          ))}
          {fazla > 0 && (
            <div className="px-4 sm:px-5 py-1 sm:py-2">
              <button type="button" onClick={onTakvim} className={BAGLANTI}>
                +{fazla} randevu daha →
              </button>
            </div>
          )}
        </div>
      )}
    </Kart>
  );
}
