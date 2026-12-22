import { useEffect, useMemo, useRef, useState } from 'react';
import { DAYS_TR, MONTHS_TR } from '../../lib/constants';
import { buildOdemeyenler } from '../../lib/odemeTakip';
import { useRole } from '../../lib/role';
import {
  formatDoctorName,
  formatTL,
  isHekimGunde,
  isUzmanHekim,
  parseIsoDateLocal,
  parseNoteMetadata,
  timeToMinutes,
} from '../../lib/utils';
import { odemeGecikmeMetni } from '../OdemeTakipKarti';
import { TeklifKararButonlari } from '../TeklifHaberVerModal';
import { bekleyenIsler, IS_TURLERI } from './bekleyenIsler';
import { DigerMenu, DisKosesi, kisaUzmanlik, saatNokta, saglikNotuMu } from './parcalar';

const ILK_IS = 8;
const ILK_BORC = 5;
const trLower = (s) => String(s || '').toLocaleLowerCase('tr-TR');

function HastaAra({ hastalar, onSec }) {
  const [metin, setMetin] = useState('');
  const [acik, setAcik] = useState(false);
  const [secili, setSecili] = useState(0);
  const q = trLower(metin.trim());
  const sonuc = useMemo(() => {
    if (q.length < 2) return [];
    const bul = hastalar.filter((h) => trLower(h.ad).includes(q) || h.ek.includes(q));
    // Adı aramayla başlayanlar önce
    return bul.sort((a, b) => trLower(b.ad).startsWith(q) - trLower(a.ad).startsWith(q)).slice(0, 8);
  }, [hastalar, q]);
  const sec = (h) => {
    if (!h) return;
    setMetin('');
    setAcik(false);
    onSec(h.ad);
  };
  return (
    <div className="relative flex-1 min-w-0 basis-40 max-w-sm">
      <input
        type="search"
        role="combobox"
        aria-expanded={acik && q.length >= 2}
        aria-controls="df-hasta-sonuc"
        aria-label="Hasta ara"
        placeholder="Hasta ara"
        autoComplete="off"
        value={metin}
        onChange={(e) => {
          setMetin(e.target.value);
          setAcik(true);
          setSecili(0);
        }}
        onFocus={() => setAcik(true)}
        onBlur={() => setTimeout(() => setAcik(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setSecili((s) => Math.min(s + 1, sonuc.length - 1));
          else if (e.key === 'ArrowUp') setSecili((s) => Math.max(s - 1, 0));
          else if (e.key === 'Enter') sec(sonuc[secili]);
          else if (e.key === 'Escape') setAcik(false);
          else return;
          e.preventDefault();
        }}
        className="w-full min-h-11 border-0 border-b border-[var(--df-mut)] bg-transparent text-[0.9375rem]"
      />
      {acik && q.length >= 2 && (
        <div id="df-hasta-sonuc" role="listbox" className="df-menu left-0 right-0 top-full mt-1">
          {sonuc.length === 0 && <div className="px-3 py-3 text-[0.9375rem] df-mut">Bu adla hasta bulunamadı.</div>}
          {sonuc.map((h, i) => (
            <button
              key={h.ad}
              type="button"
              role="option"
              aria-selected={i === secili}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => sec(h)}
              className={i === secili ? 'bg-[var(--df-wash)]' : ''}
            >
              {h.ad}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function RandevuSatiri({ appt, simdi, onHasta, onGeldi, onGelmedi, onDuzenle, onSil }) {
  const bas = timeToMinutes(appt.baslangicSaati);
  const bit = timeToMinutes(appt.bitisSaati) || bas + 30; // bitiş girilmemişse yarım saat sayılır
  const planli = appt.durum === 'Planlandı';
  // Sırası gelen: 15 dakika kala "Geldi" düğmesi açığa çıkar, geciken randevuda da kalır
  const sirada = planli && bas - 15 <= simdi;
  const suan = sirada && bit > simdi;
  const not = parseNoteMetadata(appt.not || '').cleanNote;
  return (
    <div className={`df-randevu ${suan ? 'suan' : ''}`}>
      <div className="text-base font-semibold tabular-nums">{saatNokta(appt.baslangicSaati)}</div>
      <div className="min-w-0 flex flex-wrap items-center gap-x-3.5">
        <div className="min-w-0 flex-[1_1_9.5rem]">
          <button type="button" className={`df-hasta ${planli ? '' : 'df-mut'}`} onClick={() => onHasta(appt.hasta)}>
            {appt.hasta}
          </button>
          {not && <div className={`text-sm leading-snug ${saglikNotuMu(not) ? 'df-red' : 'df-mut'}`}>{not}</div>}
        </div>
        <div className="min-w-0 flex-[2_1_12rem] flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.9375rem] df-mut">
          {appt.islem}
          {appt.disNo && (
            <span className="text-[var(--df-ink)]">
              <DisKosesi disNo={appt.disNo} />
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center justify-end">
        {!planli && <span className={`text-sm font-semibold ${appt.durum === 'Gelmedi' ? 'df-red' : 'df-mut'}`}>{appt.durum}</span>}
        {sirada && (
          <button type="button" className="df-cizgi ana" onClick={() => onGeldi(appt)}>
            Geldi
          </button>
        )}
        <DigerMenu
          etiket={`${appt.hasta} için diğer işlemler`}
          secenekler={[
            planli && !sirada && ['Geldi', () => onGeldi(appt)],
            planli && ['Gelmedi', () => onGelmedi(appt)],
            ['Randevuyu düzenle', () => onDuzenle(appt)],
            ['Hasta kartı', () => onHasta(appt.hasta)],
            ['Randevuyu sil', () => onSil(appt), true],
          ]}
        />
      </div>
    </div>
  );
}

function IsSatiri({ is, onHasta, onTeklifKarar }) {
  const [karar, setKarar] = useState(false);
  const diger = [
    ...(is.diger || []),
    is.teklif && [karar ? 'Karar düğmelerini gizle' : 'Kararını işle', () => setKarar((v) => !v)],
  ].filter(Boolean);
  return (
    <div className="py-2.5 border-t border-[var(--df-line)]">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          {is.hasta ? (
            <button type="button" className="df-hasta" onClick={() => onHasta(is.hasta)}>
              {is.hasta}
            </button>
          ) : (
            <div className="text-base font-semibold">{is.baslik}</div>
          )}
          <div className="text-sm leading-normal df-mut line-clamp-2">
            {is.ne} {is.dis && <DisKosesi disNo={is.dis} />}
          </div>
          <div className={`text-sm leading-normal font-semibold df-${is.renk}`}>{is.durum}</div>
        </div>
        <div className="flex items-center shrink-0">
          {is.eylem && (
            <button type="button" className="df-yazi" onClick={is.eylem[1]}>
              {is.eylem[0]}
            </button>
          )}
          <DigerMenu etiket={`${is.hasta || is.baslik} için diğer işlemler`} secenekler={diger} className="-mr-3" />
        </div>
      </div>
      {karar && is.teklif && (
        <div className="pt-2">
          <TeklifKararButonlari
            teklif={is.teklif.teklifTakip}
            align="start"
            onKarar={(payload) => onTeklifKarar?.({ ...payload, hasta: is.teklif.hastaAdi })}
          />
        </div>
      )}
    </div>
  );
}

/** Yeni görünüm: Bugün. Solda hekim hekim randevular, sağda tek "Bekleyen işler" listesi. */
export default function BugunDefter({
  dashboardData,
  loading = false,
  onRefresh,
  onSwitchTab,
  onOpenPatient,
  onOpenApptModal,
  onAppointmentArrived,
  onMarkNoShow,
  onDeleteAppt,
  onCompleteNote,
  onMarkLabSent,
  onMarkLabArrived,
  onTeklifHaberVer,
  onTeklifKarar,
  cerrahiData,
  ortoData,
  onCerrahiAction,
  onOrtoRandevu,
  hastaAdlari = [],
  odemeHastalari = [],
  changeRequestCount = 0,
  onOpenChangeRequests,
  pendingFilmsCount = 0,
  onOpenPendingFilms,
}) {
  const { isAdmin, isDoctor } = useRole();
  const [saat, setSaat] = useState(() => new Date());
  const [tur, setTur] = useState('');
  const [hepsi, setHepsi] = useState(false);
  const [borcHepsi, setBorcHepsi] = useState(false);
  const [biten, setBiten] = useState(() => new Set());
  useEffect(() => {
    const t = setInterval(() => setSaat(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  const d = dashboardData;
  const gun = d?.todayIso ? parseIsoDateLocal(d.todayIso) : saat;
  const simdi = saat.getHours() * 60 + saat.getMinutes();
  const randevular = d?.todayAppointments || [];
  const hekimler = d?.doctors || [];
  const vardiya = d?.todayShiftsByDoctor || {};

  const bolumler = useMemo(() => {
    const sirali = [...randevular].sort((a, b) => String(a.baslangicSaati).localeCompare(String(b.baslangicSaati)));
    const liste = hekimler
      .map((doc) => ({ doc, r: sirali.filter((a) => a.doktorId === doc.id) }))
      // Randevusu olmayan uzman hekim ancak bugün geliyorsa yazılır; diğerleri randevusuzsa listeyi uzatmaz
      .filter(({ doc, r }) => r.length > 0 || (isUzmanHekim(doc) && isHekimGunde(doc, vardiya[doc.id]?.vardiyaTipi, false)));
    const bilinen = new Set(hekimler.map((h) => h.id));
    const hekimsiz = sirali.filter((a) => !bilinen.has(a.doktorId));
    return hekimsiz.length ? [...liste, { doc: null, r: hekimsiz }] : liste;
  }, [randevular, hekimler, vardiya]);

  const say = (durum) => randevular.filter((a) => a.durum === durum).length;
  const ozet = !d
    ? 'Yükleniyor…'
    : [
        randevular.length === 0
          ? 'Bugün randevu yok.'
          : `${randevular.length} randevu: ${[
              [say('Tamamlandı'), 'tamamlandı'],
              [say('Planlandı'), 'bekliyor'],
              [say('Gelmedi'), 'gelmedi'],
            ]
              .filter(([n]) => n > 0)
              .map(([n, ad]) => `${n} ${ad}`)
              .join(', ')}.`,
        isAdmin && d.todayStats?.collected > 0 && `Bugün ${formatTL(d.todayStats.collected)} tahsil edildi.`,
      ]
        .filter(Boolean)
        .join(' ');

  const islevRef = useRef({});
  islevRef.current = {
    cerrahi: onCerrahiAction,
    ortoRandevu: onOrtoRandevu,
    labVerildi: onMarkLabSent,
    labGeldi: onMarkLabArrived,
    haberVer: onTeklifHaberVer,
    notTamam: onCompleteNote,
  };
  const isler = useMemo(() => {
    const cagir = (ad) => (...a) => islevRef.current[ad]?.(...a);
    return bekleyenIsler({
      dashboard: d,
      cerrahiData,
      ortoData,
      yetkili: !isDoctor,
      islevler: Object.fromEntries(
        ['cerrahi', 'ortoRandevu', 'labVerildi', 'labGeldi', 'haberVer', 'notTamam'].map((ad) => [ad, cagir(ad)])
      ),
    });
  }, [d, cerrahiData, ortoData, isDoctor]);
  const turler = Object.keys(IS_TURLERI).filter((t) => isler.some((i) => i.tur === t));
  const seciliTur = turler.includes(tur) ? tur : '';
  const gorunen = isler.filter((i) => !seciliTur || i.tur === seciliTur);

  const borclular = useMemo(() => (isAdmin ? buildOdemeyenler(odemeHastalari) : []), [isAdmin, odemeHastalari]);
  const ameliyatBekleyen = (cerrahiData?.items || []).filter((i) => i.asama === 'hazir' && !i.randevu).length;
  const labHazir = d?.readyInClinicLabs?.length || 0;

  const hastalar = useMemo(() => {
    const ek = new Map(
      odemeHastalari.map((p) => [trLower(p.hastaAdi), trLower([p.telefon, p.telefon2, p.protokolNo].filter(Boolean).join(' '))])
    );
    return hastaAdlari.map((ad) => ({ ad, ek: ek.get(trLower(ad)) || '' }));
  }, [hastaAdlari, odemeHastalari]);

  return (
    <section>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-5">
        <div className="min-w-0">
          <h1 className="df-baslik">
            {gun.getDate()} {MONTHS_TR[gun.getMonth()]} {DAYS_TR[gun.getDay()]}
          </h1>
          <p className="mt-2 text-base df-mut">
            {ozet}{' '}
            <button type="button" className="underline underline-offset-3" onClick={onRefresh} disabled={loading}>
              {loading ? 'Yenileniyor…' : 'Yenile'}
            </button>
          </p>
        </div>
        <div className="flex flex-1 basis-80 flex-wrap items-center justify-end gap-4">
          <HastaAra hastalar={hastalar} onSec={onOpenPatient} />
          <button type="button" className="df-dolu" onClick={() => onSwitchTab('ekle')}>
            İşlem ekle
          </button>
        </div>
      </header>

      <div className="df-iki">
        <section aria-label="Bugünkü randevular" className="min-w-0">
          {bolumler.length === 0 && (
            <div className="df-bolum py-6 text-base df-mut">{d ? 'Bugün için planlanmış randevu yok.' : 'Randevular yükleniyor…'}</div>
          )}
          {bolumler.map(({ doc, r }) => {
            const id = doc?.id || 'yok';
            const kapali = r.filter((a) => a.durum !== 'Planlandı');
            const acik = biten.has(id);
            const bitenOzet = [
              [kapali.filter((a) => a.durum === 'Tamamlandı').length, 'tamamlandı'],
              [kapali.filter((a) => a.durum === 'Gelmedi').length, 'gelmedi'],
              [kapali.filter((a) => !['Tamamlandı', 'Gelmedi'].includes(a.durum)).length, 'diğer'],
            ]
              .filter(([n]) => n > 0)
              .map(([n, ad]) => `${n} ${ad}`)
              .join(', ');
            const liste = acik ? r : r.filter((a) => a.durum === 'Planlandı');
            return (
              <div key={id} className="df-bolum mb-3.5">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2">
                  <h2 className="text-base font-bold">{doc ? formatDoctorName(doc) : 'Hekim atanmamış'}</h2>
                  {doc && <span className="text-sm df-mut">{kisaUzmanlik(doc)}</span>}
                  {bitenOzet && (
                    <button
                      type="button"
                      aria-expanded={acik}
                      className="ml-auto text-sm df-mut underline underline-offset-3"
                      onClick={() =>
                        setBiten((s) => {
                          const y = new Set(s);
                          if (!y.delete(id)) y.add(id);
                          return y;
                        })
                      }
                    >
                      {acik ? 'Bitenleri gizle' : bitenOzet}
                    </button>
                  )}
                </div>
                {liste.map((a) => (
                  <RandevuSatiri
                    key={a.id}
                    appt={a}
                    simdi={simdi}
                    onHasta={onOpenPatient}
                    onGeldi={onAppointmentArrived}
                    onGelmedi={onMarkNoShow}
                    onDuzenle={(x) => onOpenApptModal?.({ editingAppt: x })}
                    onSil={onDeleteAppt}
                  />
                ))}
                {liste.length === 0 && (
                  <div className="px-3 py-3 border-t border-[var(--df-line)] text-[0.9375rem] df-mut">
                    {r.length === 0 ? 'Bugün klinikte, randevusu yok.' : 'Bekleyen randevusu kalmadı.'}
                  </div>
                )}
              </div>
            );
          })}
          <button
            type="button"
            className="df-yazi px-3"
            onClick={() => onOpenApptModal?.({ editingAppt: null, defaultDate: d?.todayIso, defaultStart: '09:00' })}
          >
            Randevu ver
          </button>
        </section>

        <div className="min-w-0 space-y-8">
          <section aria-label="Bekleyen işler" className="df-bolum">
            <div className="flex items-center justify-between gap-3 min-h-11">
              <h2 className="text-base font-bold">
                Bekleyen işler {isler.length > 0 && <span className="font-normal df-mut tabular-nums">{isler.length}</span>}
              </h2>
              {turler.length > 1 && (
                <select
                  aria-label="İş türü"
                  value={seciliTur}
                  onChange={(e) => {
                    setTur(e.target.value);
                    setHepsi(false);
                  }}
                  className="min-h-11 bg-transparent text-sm df-mut text-right cursor-pointer"
                >
                  <option value="">Hepsi</option>
                  {turler.map((t) => (
                    <option key={t} value={t}>
                      {IS_TURLERI[t]} ({isler.filter((i) => i.tur === t).length})
                    </option>
                  ))}
                </select>
              )}
            </div>
            {[
              [changeRequestCount, 'değişiklik talebi', onOpenChangeRequests],
              [pendingFilmsCount, 'WhatsApp filmi', onOpenPendingFilms],
            ]
              .filter(([n, , ac]) => isAdmin && n > 0 && ac)
              .map(([n, ad, ac]) => (
                <div key={ad} className="flex items-center justify-between gap-3 py-2.5 border-t border-[var(--df-line)]">
                  <div>
                    <div className="text-base font-semibold">
                      {n} {ad}
                    </div>
                    <div className="text-sm font-semibold df-amb">Onayınızı bekliyor</div>
                  </div>
                  <button type="button" className="df-yazi" onClick={ac}>
                    İncele
                  </button>
                </div>
              ))}
            {isler.length === 0 && (
              <div className="py-4 border-t border-[var(--df-line)] text-[0.9375rem] df-mut">
                {d ? 'Bekleyen iş yok.' : 'Yükleniyor…'}
              </div>
            )}
            {(hepsi ? gorunen : gorunen.slice(0, ILK_IS)).map((is) => (
              <IsSatiri key={is.id} is={is} onHasta={onOpenPatient} onTeklifKarar={onTeklifKarar} />
            ))}
            <div className="border-t border-[var(--df-line)] pt-1 flex flex-col items-start">
              {gorunen.length > ILK_IS && (
                <button type="button" className="df-yazi" onClick={() => setHepsi((v) => !v)}>
                  {hepsi ? 'Listeyi kısalt' : `${gorunen.length - ILK_IS} iş daha`}
                </button>
              )}
              {ameliyatBekleyen > 0 && (
                <button type="button" className="df-yazi" onClick={() => onSwitchTab('cerrahi')}>
                  {ameliyatBekleyen} hasta ameliyat randevusu bekliyor
                </button>
              )}
              {labHazir > 0 && (
                <button type="button" className="df-yazi" onClick={() => onSwitchTab('lab')}>
                  {labHazir} laboratuvar işi klinikte hazır
                </button>
              )}
            </div>
          </section>

          {borclular.length > 0 && (
            <section aria-label="Bir aydır ödeme yapmayanlar" className="df-bolum">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                <h2 className="text-base font-bold">
                  Bir aydır ödeme yapmayanlar <span className="font-normal df-mut tabular-nums">{borclular.length}</span>
                </h2>
                <span className="text-sm df-mut tabular-nums">
                  Toplam {formatTL(borclular.reduce((s, p) => s + p.bakiye, 0))}
                </span>
              </div>
              {(borcHepsi ? borclular : borclular.slice(0, ILK_BORC)).map((p) => (
                <div key={p.hastaAdi} className="flex items-center justify-between gap-3 py-2 border-t border-[var(--df-line)]">
                  <div className="min-w-0">
                    <button type="button" className="df-hasta" onClick={() => onOpenPatient(p.hastaAdi)}>
                      {[p.hastaAdi, ...(p.ortakUyeler || [])].join(' + ')}
                    </button>
                    <div className="text-sm df-mut">
                      {odemeGecikmeMetni(p.odemeTakip)}
                      {p.telefon && (
                        <>
                          {', '}
                          <a href={`tel:${p.telefon}`} className="underline underline-offset-3 whitespace-nowrap">
                            {p.telefon}
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                  <span className="text-base font-semibold df-red tabular-nums whitespace-nowrap">{formatTL(p.bakiye)}</span>
                </div>
              ))}
              {borclular.length > ILK_BORC && (
                <div className="border-t border-[var(--df-line)] pt-1">
                  <button type="button" className="df-yazi" onClick={() => setBorcHepsi((v) => !v)}>
                    {borcHepsi ? 'Listeyi kısalt' : `${borclular.length - ILK_BORC} hasta daha`}
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
