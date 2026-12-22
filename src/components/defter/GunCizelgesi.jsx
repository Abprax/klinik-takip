import { useEffect, useMemo, useState } from 'react';
import { SHIFT_TYPES } from '../../lib/constants';
import { formatDoctorName, isUzmanHekim, parseNoteMetadata, timeToMinutes, toIsoDateLocal } from '../../lib/utils';
import { DisKosesi, kisaHekim, kisaUzmanlik, saatNokta, saglikNotuMu } from './parcalar';

const SAAT_BOYU = 5.75; // rem
const ILK_SAAT = 9;
const SON_SAAT = 21;
// Mesai aralıkları (dakika): dışında kalan saatler gri
const MESAI = { Sabahçı: [570, 1110], Akşamcı: [720, 1260], 'Tam Gün': [540, 1260], İzinli: [0, 0] };
const VARDIYA_ADI = {
  Sabahçı: 'Sabahçı, 09.30–18.30',
  Akşamcı: 'Akşamcı, 12.00–21.00',
  'Tam Gün': 'Tam gün, 09.00–21.00',
  İzinli: 'İzinli',
};
const WA_DURUM = {
  gonderildi: ['Hatırlatma gönderildi', ''],
  bekliyor: ['Hatırlatma sırada', ''],
  gonderiliyor: ['Hatırlatma sırada', ''],
  hata: ['Hatırlatma gönderilemedi', 'df-red'],
};
const dkSaat = (dk) => `${String(Math.floor(dk / 60)).padStart(2, '0')}:${String(dk % 60).padStart(2, '0')}`;

/** Aynı anda çakışan randevular yan yana dizilsin diye sıra (kol) numarası verir */
function kollaraBol(liste) {
  const sirali = liste
    .map((a) => {
      const bas = timeToMinutes(a.baslangicSaati);
      const bit = timeToMinutes(a.bitisSaati);
      return { a, bas, bit: bit > bas ? bit : bas + 30 };
    })
    .filter((x) => !Number.isNaN(x.bas))
    .sort((x, y) => x.bas - y.bas || x.bit - y.bit);
  let kume = [];
  let kumeSonu = -1;
  const kapat = () => {
    const n = Math.max(1, ...kume.map((x) => x.kol + 1));
    kume.forEach((x) => (x.kolSayisi = n));
    kume = [];
  };
  sirali.forEach((x) => {
    if (x.bas >= kumeSonu) kapat();
    const dolu = new Set(kume.filter((y) => y.bit > x.bas).map((y) => y.kol));
    x.kol = 0;
    while (dolu.has(x.kol)) x.kol += 1;
    kume.push(x);
    kumeSonu = Math.max(kumeSonu, x.bit);
  });
  kapat();
  return sirali;
}

function Blok({ x, ilk, secili, onSec }) {
  const { a, bas, bit, kol, kolSayisi } = x;
  const boy = ((bit - bas) / 60) * SAAT_BOYU;
  const kisa = boy < 3.4;
  const bekliyor = a.durum === 'Planlandı';
  const en = 100 / kolSayisi;
  return (
    <button
      type="button"
      onClick={() => onSec(a.id)}
      aria-pressed={secili}
      aria-label={`${saatNokta(a.baslangicSaati)} ${a.hasta}, ${a.islem}, ${a.durum}`}
      className={`df-blok ${bekliyor ? '' : 'bitti'} ${kisa ? 'kisa' : ''}`}
      style={{
        top: `calc(${((bas - ilk) / 60) * SAAT_BOYU}rem + 1px)`,
        height: `calc(${boy}rem - 3px)`,
        left: `calc(${kol * en}% + 4px)`,
        width: `calc(${en}% - 8px)`,
      }}
    >
      <span className={`text-[0.9375rem] leading-[1.125rem] font-semibold ${a.durum === 'Gelmedi' ? 'line-through' : ''}`}>{a.hasta}</span>
      <span className={`text-[0.8125rem] leading-4 ${kisa ? 'truncate max-w-full' : ''}`}>{a.islem}</span>
      {boy > 4.3 && a.disNo && (
        <span className="mt-1">
          <DisKosesi disNo={a.disNo} />
        </span>
      )}
    </button>
  );
}

function Bilgi({ ad, children }) {
  return (
    <div className="py-3 border-t border-[var(--df-line)]">
      <div className="text-sm df-mut">{ad}</div>
      <div className="text-base">{children}</div>
    </div>
  );
}

function SeciliRandevu({ appt, hekim, waDurumu, onKapat, onArrived, onNoShow, onEdit, onDelete, onOpenPatient }) {
  const meta = parseNoteMetadata(appt.not || '');
  const [wa, waCls] = WA_DURUM[waDurumu] || [];
  return (
    <aside aria-label="Seçili randevu" className="df-secili">
      <div className="flex items-start justify-between gap-3">
        <div className="text-[0.9375rem] df-mut pt-2">
          {[appt.baslangicSaati, appt.bitisSaati].filter(Boolean).map(saatNokta).join('–')}, {appt.durum.toLocaleLowerCase('tr-TR')}
        </div>
        <button type="button" onClick={onKapat} className="df-yazi -my-1">
          Kapat
        </button>
      </div>
      <h2 className="mt-1 text-[1.625rem] leading-tight font-semibold">{appt.hasta}</h2>
      {meta.cleanNote && (
        <p className={`mt-2 text-base ${saglikNotuMu(meta.cleanNote) ? 'font-semibold df-red' : ''}`}>{meta.cleanNote}</p>
      )}
      <div className="mt-4">
        <Bilgi ad="İşlem">
          {appt.islem}
          {meta.implantBrand && `, ${meta.implantBrand}`}
        </Bilgi>
        {appt.disNo && (
          <Bilgi ad="Diş">
            <DisKosesi disNo={appt.disNo} />
          </Bilgi>
        )}
        <Bilgi ad="Hekim">{hekim ? formatDoctorName(hekim) : 'Atanmamış'}</Bilgi>
        {wa && (
          <Bilgi ad="WhatsApp">
            <span className={waCls}>{wa}</span>
          </Bilgi>
        )}
      </div>
      {appt.durum === 'Planlandı' && (
        <div className="flex gap-2 py-3 border-t border-[var(--df-line)]">
          <button type="button" className="df-cizgi ana flex-1" onClick={() => onArrived?.(appt)}>
            Geldi
          </button>
          <button type="button" className="df-cizgi flex-1" onClick={() => onNoShow?.(appt)}>
            Gelmedi
          </button>
        </div>
      )}
      <div className="flex flex-wrap justify-between gap-x-4 pt-1.5 border-t border-[var(--df-line)]">
        <button type="button" className="df-yazi" onClick={() => onOpenPatient?.(appt.hasta)}>
          Hasta kartı
        </button>
        <button type="button" className="min-h-11 text-[0.9375rem]" onClick={() => onEdit(appt)}>
          Düzenle
        </button>
        <button type="button" className="min-h-11 text-[0.9375rem] df-red" onClick={() => onDelete?.(appt)}>
          Sil
        </button>
      </div>
    </aside>
  );
}

/** Yeni görünüm: gerçek ölçekli günlük çizelge. Randevuya tıklanınca işlemleri sağda açılır. */
export default function GunCizelgesi({
  tarih,
  hekimler,
  tumHekimler,
  randevular,
  vardiyalar,
  waDurumu,
  onSaveShift,
  onOpenApptModal,
  onArrived,
  onNoShow,
  onDelete,
  onOpenPatient,
}) {
  const [seciliId, setSeciliId] = useState('');
  const [saat, setSaat] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setSaat(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  const kolonlar = useMemo(
    () => hekimler.map((doc) => ({ doc, bloklar: kollaraBol(randevular.filter((a) => a.doktorId === doc.id)) })),
    [hekimler, randevular]
  );
  // Mesai dışına yazılmış randevu varsa çizelge o saate kadar uzar
  const tum = kolonlar.flatMap((k) => k.bloklar);
  const ilk = Math.min(ILK_SAAT * 60, ...tum.map((x) => Math.floor(x.bas / 60) * 60));
  const son = Math.max(SON_SAAT * 60, ...tum.map((x) => Math.ceil(x.bit / 60) * 60));
  const saatler = Array.from({ length: (son - ilk) / 60 + 1 }, (_, i) => ilk + i * 60);
  const y = (dk) => ((dk - ilk) / 60) * SAAT_BOYU;
  const boy = y(son);
  const simdi = saat.getHours() * 60 + saat.getMinutes();
  const simdiGorunur = tarih === toIsoDateLocal(saat) && simdi >= ilk && simdi <= son;
  const secili = randevular.find((a) => a.id === seciliId);
  const kolonCss = { gridTemplateColumns: `3.25rem repeat(${hekimler.length}, minmax(9.5rem, 1fr))` };

  const bosTikla = (e, doc) => {
    // Boş yere tıklanınca o saatten (yarım saate yuvarlanmış) yeni randevu açılır
    const kutu = e.currentTarget.getBoundingClientRect();
    const dk = ilk + Math.floor((((e.clientY - kutu.top) / kutu.height) * (son - ilk)) / 30) * 30;
    onOpenApptModal({ editingAppt: null, defaultDate: tarih, defaultStart: dkSaat(Math.min(dk, son - 30)), defaultDoktorId: doc.id });
  };

  return (
    <div className={secili ? 'df-cizelge acik' : 'df-cizelge'}>
      <section aria-label="Günlük randevu çizelgesi" className="df-bolum min-w-0 overflow-x-auto">
        <div style={{ minWidth: `${3.25 + hekimler.length * 9.5}rem` }}>
          <div className="grid border-b border-[var(--df-line)]" style={kolonCss}>
            <div />
            {hekimler.map((doc) => {
              const v = vardiyalar[doc.id]?.vardiyaTipi || '';
              return (
                <div key={doc.id} className="min-w-0 px-2 py-2">
                  <div className="text-[0.9375rem] leading-snug font-bold">{kisaHekim(doc)}</div>
                  <div className="text-[0.8125rem] df-mut">{kisaUzmanlik(doc)}</div>
                  <select
                    aria-label={`${formatDoctorName(doc)} vardiyası`}
                    value={v}
                    onChange={(e) => onSaveShift(tarih, e.target.value, doc.id)}
                    className="w-full min-h-8 bg-transparent text-[0.8125rem] df-mut cursor-pointer"
                  >
                    <option value="">{isUzmanHekim(doc) && v ? 'Bu gün gelmiyor' : 'Vardiya seç'}</option>
                    {SHIFT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {VARDIYA_ADI[t] || t}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
          <div className="relative grid mt-2.5" style={{ ...kolonCss, height: `${boy + 1}rem` }}>
            <div className="relative">
              {saatler.map((s) => (
                <div
                  key={s}
                  className="absolute left-0 text-sm leading-4 -translate-y-1/2 df-mut tabular-nums"
                  style={{ top: `${y(s)}rem` }}
                >
                  {dkSaat(s).replace(':', '.')}
                </div>
              ))}
            </div>
            {kolonlar.map(({ doc, bloklar }) => {
              const mesai = MESAI[vardiyalar[doc.id]?.vardiyaTipi];
              const kapali = !mesai
                ? []
                : mesai[1] === 0
                ? [[ilk, son]]
                : [
                    [ilk, mesai[0]],
                    [mesai[1], son],
                  ].filter(([a, b]) => b > a);
              return (
                <div
                  key={doc.id}
                  className="relative border-l border-[var(--df-line)] df-saatler"
                  style={{ height: `${boy}rem`, backgroundSize: `100% ${SAAT_BOYU}rem` }}
                >
                  {kapali.map(([a, b]) => (
                    <div
                      key={a}
                      className="absolute inset-x-0 bg-[var(--df-off)] text-[0.8125rem] df-mut text-center"
                      style={{ top: `${y(a)}rem`, height: `${y(b) - y(a)}rem` }}
                    >
                      {mesai[1] === 0 && <span className="block pt-4">İzinli</span>}
                    </div>
                  ))}
                  <button
                    type="button"
                    aria-label={`${formatDoctorName(doc)} için randevu ver`}
                    title="Boş saate tıklayın: randevu ver"
                    onClick={(e) =>
                      e.detail === 0
                        ? onOpenApptModal({ editingAppt: null, defaultDate: tarih, defaultStart: '09:00', defaultDoktorId: doc.id })
                        : bosTikla(e, doc)
                    }
                    className="absolute inset-0 w-full cursor-cell"
                  />
                  {bloklar.map((x) => (
                    <Blok key={x.a.id} x={x} ilk={ilk} secili={x.a.id === seciliId} onSec={(id) => setSeciliId((s) => (s === id ? '' : id))} />
                  ))}
                </div>
              );
            })}
            {simdiGorunur && (
              <>
                <div className="absolute left-13 right-0 border-t-2 border-[var(--df-main-yazi)] pointer-events-none" style={{ top: `${y(simdi)}rem` }} />
                <div
                  className="absolute left-0 -translate-y-1/2 px-1.5 rounded-[3px] bg-[var(--df-main)] text-white text-[0.8125rem] leading-5 font-semibold tabular-nums"
                  style={{ top: `${y(simdi)}rem` }}
                >
                  {dkSaat(simdi).replace(':', '.')}
                </div>
              </>
            )}
          </div>
        </div>
      </section>
      {secili && (
        <SeciliRandevu
          appt={secili}
          hekim={tumHekimler.find((h) => h.id === secili.doktorId)}
          waDurumu={waDurumu(secili)}
          onKapat={() => setSeciliId('')}
          onArrived={onArrived}
          onNoShow={onNoShow}
          onEdit={(a) => onOpenApptModal({ editingAppt: a })}
          onDelete={onDelete}
          onOpenPatient={onOpenPatient}
        />
      )}
    </div>
  );
}
