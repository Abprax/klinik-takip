import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Columns2,
  Flag,
  Hand,
  Image,
  MinusCircle,
  PauseCircle,
  RotateCcw,
  X,
} from 'lucide-react';
import { ilkVeSonFilm } from '../lib/implantKontrol';
import { gunFarki } from '../lib/orto';
import { formatDateTR, formatDisNoFdi } from '../lib/utils';
import { BTN_ANA, BTN_SADE, BTN_SATIR } from './CerrahiShared';
import FilmKarsilastirModal, { filmDurumEtiketi } from './FilmKarsilastirModal';

const FILM_STIL = {
  ameliyat: { Icon: Flag, rozet: 'bg-indigo-50 text-indigo-800 border-indigo-200', kart: 'border-indigo-200' },
  kontrol: { Icon: CheckCircle2, rozet: 'bg-teal-50 text-teal-800 border-teal-200', kart: 'border-teal-200' },
  ara: { Icon: MinusCircle, rozet: 'bg-slate-100 text-slate-600 border-slate-200', kart: 'border-slate-200' },
  sureSonu: { Icon: Award, rozet: 'bg-emerald-50 text-emerald-800 border-emerald-200', kart: 'border-emerald-200' },
};
const EKSIK = 'bg-amber-100 text-amber-900 border-amber-300';
const BIRAKILDI = 'bg-slate-100 text-slate-700 border-slate-300';
const GECIKTI = 'bg-rose-50 text-rose-700 border-rose-200';
const SIRADA = 'bg-indigo-50 text-indigo-800 border-indigo-200';
const KART = 'shrink-0 snap-start rounded-xl border flex flex-col';
const KART_EN = 'w-[232px] sm:w-[220px]';
const UST_DUGME = 'min-h-11 sm:min-h-0';
const KART_DUGME = `${BTN_SADE} w-full justify-center min-h-11 sm:min-h-7 py-1`;

const Rozet = ({ Icon, cls, buyuk = false, children }) => (
  <span
    className={`self-start inline-flex items-center gap-1 rounded-md border font-bold tabular-nums whitespace-nowrap ${
      buyuk ? 'px-2 py-0.5 text-xs' : 'px-1.5 py-0.5 text-[11px]'
    } ${cls}`}
  >
    <Icon className="w-3.5 h-3.5 shrink-0" />
    {children}
  </span>
);

const gunMetni = (gun) => (gun === 0 ? 'Ameliyat günü' : `+${gun} gün`);

/** Kontrol günü değişirken kendiliğinden sabitlenen karar elle verilmiş sayılmaz */
const elleKararli = (film) => Boolean(film.karar) && !film.otomatik;

/** Filmin elle müdahale düğmesi: [metin, ikon, yeni karar] */
function mudahale(film) {
  if (elleKararli(film)) return ['Otomatiğe dön', RotateCcw, ''];
  return { ara: ['Kontrol say', Check, 'say'], kontrol: ['Sayma', X, 'sayma'] }[film.durum] || null;
}

function FilmKarti({ film, url, secimModu, secili, kararVerilir, onClick, onKarar }) {
  const stil = FILM_STIL[film.durum];
  const [metin, Icon, karar] = (kararVerilir && mudahale(film)) || [];
  return (
    <article className={`${KART} ${KART_EN} bg-white overflow-hidden transition ${secili ? 'ring-2 ring-inset ring-indigo-600 border-indigo-600' : stil.kart}`}>
      <div className="px-2.5 pt-2 pb-1.5 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 min-w-0">
          <Rozet Icon={stil.Icon} cls={stil.rozet}>{filmDurumEtiketi(film)}</Rozet>
          {elleKararli(film) && (
            <span
              title="Otomatik kural yerine elle belirlendi"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-bold shrink-0"
            >
              <Hand className="w-3 h-3" />
              Elle
            </span>
          )}
        </div>
        <span className="text-[11px] font-semibold text-slate-500 tabular-nums whitespace-nowrap shrink-0">{gunMetni(film.gunSonra)}</span>
      </div>

      <button
        type="button"
        aria-pressed={secimModu ? secili : undefined}
        aria-label={`${formatDateTR(film.filmTarihi)} ${filmDurumEtiketi(film)}, ${film.filmTuru}: ${secimModu ? 'karşılaştırmak için seç' : 'filmi aç'}`}
        onClick={onClick}
        className="relative w-full aspect-[16/10] bg-slate-900 flex items-center justify-center overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500"
      >
        {url ? (
          <img src={url} alt="" loading="lazy" decoding="async" className="w-full h-full object-contain" />
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <Image className="w-4 h-4" />
            Önizleme yok
          </span>
        )}
        <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[11px] font-semibold max-w-[90%] truncate">
          {film.filmTuru}
          {film.disNo ? ` · ${formatDisNoFdi(film.disNo)}` : ''}
        </span>
        {secimModu && (
          <span
            className={`absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
              secili ? 'bg-indigo-600 text-white' : 'bg-slate-950/75 text-slate-200 border border-white/30'
            }`}
          >
            {secili && <Check className="w-3 h-3" />}
            {secili ? 'Seçili' : 'Seç'}
          </span>
        )}
      </button>

      <div className="p-2.5 flex-1 flex flex-col gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-900 tabular-nums">{formatDateTR(film.filmTarihi)}</div>
          {film.not && <p className="text-[11px] text-slate-500 truncate">{film.not}</p>}
        </div>
        {metin && !secimModu && (
          <div className="mt-auto pt-2 border-t border-slate-100">
            <button type="button" onClick={() => onKarar(karar)} className={KART_DUGME}>
              <Icon className="w-3.5 h-3.5" />
              {metin}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

/** Film olmayan kart: filmsiz kapatılmış kontrol, sıradaki kontrol, bırakılmış takip */
const BilgiKarti = ({ cls, soluk, tek, children }) => (
  <article className={`${KART} ${tek ? 'w-full sm:w-[260px]' : KART_EN} border-dashed p-2.5 gap-2 ${cls} ${soluk ? 'opacity-50 pointer-events-none' : ''}`} inert={soluk}>
    {children}
  </article>
);

/** Hasta kartı > Cerrahi: ameliyattan bugüne kontrol filmleri, sıradaki kontrol ve iki filmin karşılaştırılması */
export default function KontrolFilmleri({ item, todayIso, yazabilir, filmUrlCache, onEnsureFilmUrl, onOpenLightbox, onAction }) {
  const { filmler, kontroller, siradaki, elle, filmEksik, birakildi, bitis, greftli, disler, olaganSure, kararHazir } =
    item.kontrolFilmleri;
  const [secimModu, setSecimModu] = useState(false);
  const [secilenler, setSecilenler] = useState([]);
  const [karsilastirilan, setKarsilastirilan] = useState(null); // iki film kimliği, eski olan önce
  const seritRef = useRef(null);

  // En yeni film ve sıradaki kontrol sağdadır; yalnızca ilk açılışta oraya kaydırılır
  useLayoutEffect(() => {
    if (seritRef.current) seritRef.current.scrollLeft = seritRef.current.scrollWidth;
  }, []);

  const secimdenCik = () => {
    setSecimModu(false);
    setSecilenler([]);
  };
  const karsilastirmayiKapat = useCallback(() => {
    setKarsilastirilan(null);
    setSecimModu(false);
    setSecilenler([]);
  }, []);
  const sec = (id) =>
    setSecilenler((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 2 ? [...s, id] : [s[0], id]));

  const kalanGun = siradaki ? gunFarki(todayIso, siradaki) : 0;
  const gecikti = Boolean(siradaki) && kalanGun < 0;
  const kontrolGorevi = item.gorevler.find((g) => g.tur === 'kontrol') || null;
  const birakanTarih = item.gorevler.filter((g) => g.birakildi).map((g) => g.randevu.tarih).sort()[0] || '';
  const kartlar = [
    ...filmler.map((film) => ({ tarih: film.filmTarihi, film })),
    ...kontroller.filter((k) => k.filmEksik).map((kontrol) => ({ tarih: kontrol.tarih, kontrol })),
  ].sort((a, b) => a.tarih.localeCompare(b.tarih));

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-3.5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-bold text-slate-900">Kontrol Filmleri</h4>
            <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 text-xs font-semibold tabular-nums">
              {filmler.length} film
            </span>
            {birakildi ? (
              <Rozet buyuk Icon={PauseCircle} cls={BIRAKILDI}>Takip bırakıldı</Rozet>
            ) : filmEksik ? (
              <Rozet buyuk Icon={AlertTriangle} cls={EKSIK}>Son kontrolde film eksik</Rozet>
            ) : gecikti ? (
              <Rozet buyuk Icon={AlertCircle} cls={GECIKTI}>Kontrol gecikti</Rozet>
            ) : (
              siradaki && <Rozet buyuk Icon={CalendarClock} cls={SIRADA}>Sıradaki kontrol: {formatDateTR(siradaki)}</Rozet>
            )}
          </div>
          <div className="text-xs text-slate-600 tabular-nums">
            {[
              disler.length > 0 && `Diş: ${disler.join(', ')}`,
              // Süre elle değiştirildiyse "3 ay" / "6 ay" yazılmaz, yalnızca süre sonu görünür
              olaganSure && (greftli ? '6 ay takip (kemik tozlu)' : '3 ay takip'),
              `Süre sonu: ${formatDateTR(bitis)}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        </div>

        {filmler.length >= 2 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {secimModu ? (
              <>
                <span role="status" className="text-xs font-semibold text-slate-600 mr-1">
                  {['Karşılaştırmak için 2 film seçin', '1 film daha seçin', '2 film seçildi'][secilenler.length]}
                </span>
                <button
                  type="button"
                  disabled={secilenler.length !== 2}
                  onClick={() => setKarsilastirilan(filmler.filter((f) => secilenler.includes(f.id)).map((f) => f.id))}
                  className={`${BTN_ANA} ${UST_DUGME} disabled:opacity-40`}
                >
                  <Columns2 className="w-4 h-4" />
                  Karşılaştır
                </button>
                <button type="button" onClick={secimdenCik} className={`${BTN_SADE} ${UST_DUGME}`}>
                  Vazgeç
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setKarsilastirilan(ilkVeSonFilm(filmler).map((f) => f.id))}
                  className={`${BTN_SATIR} ${UST_DUGME}`}
                >
                  <Columns2 className="w-4 h-4" />
                  {filmler.some((f) => f.durum === 'ameliyat') ? 'Başlangıç ↔ Son' : 'İlk ↔ Son'}
                </button>
                <button type="button" onClick={() => setSecimModu(true)} className={`${BTN_SADE} ${UST_DUGME}`}>
                  <CheckSquare className="w-4 h-4" />
                  Film Seç
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {kartlar.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-3">
          <div className="text-sm font-bold text-slate-800">Henüz kontrol filmi yok</div>
          <p className="text-xs text-slate-500">
            Ameliyat veya kontrol filmi eklendiğinde bu şeritte tarih sırasıyla görünür ve aylık kontrol kendiliğinden kapanır.
          </p>
        </div>
      )}

      {(kartlar.length > 0 || birakildi || siradaki) && (
        <div ref={seritRef} className="flex items-stretch gap-3 overflow-x-auto pb-1.5 snap-x snap-mandatory">
          {kartlar.map(({ film, kontrol }) =>
            film ? (
              <FilmKarti
                key={film.id}
                film={film}
                url={filmUrlCache[film.thumbPath || film.storagePath] || filmUrlCache[film.storagePath]}
                secimModu={secimModu}
                secili={secilenler.includes(film.id)}
                kararVerilir={yazabilir && kararHazir}
                onClick={() => (secimModu ? sec(film.id) : onOpenLightbox(film))}
                onKarar={(karar) => onAction('filmKarar', item, { filmId: film.id, karar })}
              />
            ) : (
              <BilgiKarti key={`k${kontrol.no}`} cls="bg-amber-50/70 border-amber-300" soluk={secimModu}>
                <Rozet Icon={AlertTriangle} cls={EKSIK}>{kontrol.no}. Kontrol · Film eksik</Rozet>
                <div>
                  <div className="text-sm font-bold text-slate-900 tabular-nums">{formatDateTR(kontrol.tarih)}</div>
                  <div className="text-xs font-semibold text-slate-600 tabular-nums">{gunMetni(kontrol.gunSonra)}</div>
                </div>
                <p className="text-[11px] text-slate-600">
                  Bu kontrol filmsiz kapatıldı. 7 gün içinde film eklenirse uyarı kalkar.
                </p>
              </BilgiKarti>
            )
          )}

          {birakildi && (
            <BilgiKarti cls="bg-slate-50 border-slate-300" soluk={secimModu} tek={kartlar.length === 0}>
              <Rozet Icon={PauseCircle} cls={BIRAKILDI}>Takip bırakıldı</Rozet>
              <p className="text-xs text-slate-600 tabular-nums">
                Ölçü / başlık randevusu verildi{birakanTarih && `: ${formatDateTR(birakanTarih)}`}. Randevu iptal edilirse aylık
                kontrol geri başlar.
              </p>
            </BilgiKarti>
          )}

          {siradaki && (
            <BilgiKarti cls={gecikti ? 'bg-rose-50/60 border-rose-300' : 'bg-white border-indigo-300'} soluk={secimModu} tek={kartlar.length === 0}>
              <Rozet Icon={gecikti ? AlertCircle : CalendarClock} cls={gecikti ? GECIKTI : SIRADA}>
                {gecikti ? 'Geciken kontrol' : 'Sıradaki kontrol'}
              </Rozet>
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-slate-900 tabular-nums">{formatDateTR(siradaki)}</div>
                <div className={`text-xs font-semibold tabular-nums ${gecikti ? 'text-rose-700' : 'text-slate-600'}`}>
                  {gecikti ? `${-kalanGun} gün geçti` : kalanGun === 0 ? 'Bugün' : `${kalanGun} gün kaldı`}
                </div>
                <p className="text-[11px] text-slate-500 pt-1">
                  Film yüklendiğinde kontrol kendiliğinden kapanır.{elle && ' Tarih elle belirlendi.'}
                </p>
              </div>
              {yazabilir && (
                <div className="mt-auto pt-2 border-t border-slate-200/70 flex flex-col gap-1.5">
                  <button type="button" onClick={() => onAction('kart', item)} className={KART_DUGME}>
                    <CalendarDays className="w-3.5 h-3.5" />
                    Tarihi değiştir
                  </button>
                  {/* Zamanı gelen kontrolün düğmesi görev satırında zaten var */}
                  {(!kontrolGorevi || kontrolGorevi.durum === 'bekliyor') && (
                    <button type="button" onClick={() => onAction('kontrol', item, { gorev: kontrolGorevi })} className={KART_DUGME}>
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      Filmsiz kapat
                    </button>
                  )}
                </div>
              )}
            </BilgiKarti>
          )}
        </div>
      )}

      {karsilastirilan && (
        <FilmKarsilastirModal
          hasta={item.hasta}
          filmler={filmler}
          secilen={karsilastirilan}
          filmUrlCache={filmUrlCache}
          onEnsureFilmUrl={onEnsureFilmUrl}
          onClose={karsilastirmayiKapat}
        />
      )}
    </div>
  );
}
