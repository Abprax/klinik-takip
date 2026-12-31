import { useState } from 'react';
import { CalendarClock, Check, Flag, Pencil, Plus, Trash2, Undo2, X } from 'lucide-react';
import { gunFarki, ortoAralikLabel, ortoPekistirmeLabel } from '../lib/orto';
import { CENELER, donemTurLabel, pekistirmeDonemi, plakMetni, sureMetni } from '../lib/ortoDonem';
import { useRole } from '../lib/role';
import { formatDateTR, formatTL, toIsoDateLocal } from '../lib/utils';
import OrtoDonemModal from './OrtoDonemModal';
import { ErkenBitirModal, AktifeDonModal } from './OrtoDurumModals';
import { EksikRozeti, EvreRozetleri, GrupRozeti, ORTO_GRUPLARI, OrtoActions, TakipBadge } from './OrtoShared';

const KISA_LISTE = 6;
const BASLIK = 'text-sm font-bold text-slate-900';
const KUCUK_DUGME =
  'inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition';

const grupOf = (d) => (pekistirmeDonemi(d.tur) ? 'pekistirme' : 'aktif');
const donemAdi = (d) => [donemTurLabel(d.tur), plakMetni(d)].filter(Boolean).join(' · ');

// Süren tedavi koyu, biten tedaviler açık ton: en eski en açık
const TONLAR = {
  aktif: { suren: 'bg-violet-700 text-white', eski: ['bg-violet-300 text-violet-950', 'bg-violet-200 text-violet-950', 'bg-violet-100 text-violet-950'] },
  pekistirme: { suren: 'bg-teal-700 text-white', eski: ['bg-teal-300 text-teal-950', 'bg-teal-200 text-teal-950', 'bg-teal-100 text-teal-950'] },
};
function tonu(d, donemler) {
  const ton = TONLAR[grupOf(d)];
  if (d.acik) return ton.suren;
  const yeniler = donemler.filter(
    (x) => !x.acik && x.cene === d.cene && grupOf(x) === grupOf(d) && (x.baslangic || '') > (d.baslangic || '')
  ).length;
  return ton.eski[Math.min(yeniler, ton.eski.length - 1)];
}

function donemTarihi(d) {
  const bas = d.baslangic ? formatDateTR(d.baslangic) : 'Başlangıç tarihi girilmemiş';
  if (d.acik) return `${bas} – sürüyor`;
  return `${bas} – ${d.bitis ? formatDateTR(d.bitis) : 'bitiş tarihi girilmemiş'}`;
}

/** Üst ve alt çene için ortak eksende tedavi çubukları */
function ZamanCizgisi({ item, bugun }) {
  const tarihli = item.donemler.filter((d) => d.baslangic);
  if (tarihli.length === 0) return null;
  const bas = tarihli.map((d) => d.baslangic).sort()[0];
  const son = [bugun, item.tahminiBitis, ...tarihli.map((d) => d.bitis)].sort().pop();
  const toplam = Math.max(1, gunFarki(bas, son));
  const yer = (t) => (Math.max(0, gunFarki(bas, t)) / toplam) * 100;
  return (
    <div>
      <div className="space-y-1.5">
        {CENELER.map((c) => {
          const satirlar = [false, true]
            .map((pek) => tarihli.filter((d) => d.cene === c.id && pekistirmeDonemi(d.tur) === pek))
            .filter((l) => l.length > 0);
          if (satirlar.length === 0) return null;
          return (
            <div key={c.id} className="flex items-center gap-2">
              <span className="w-8 shrink-0 text-xs font-bold text-slate-600">{c.label}</span>
              <div className="relative h-7 flex-1 rounded-lg bg-slate-100 overflow-hidden">
                {satirlar.flat().map((d) => {
                  const sol = yer(d.baslangic);
                  const bitis = d.bitis || (d.acik ? bugun : d.baslangic);
                  return (
                    <div
                      key={d.key}
                      title={`${donemAdi(d)}: ${donemTarihi(d)}${d.sure ? ` (${d.sure})` : ''}`}
                      style={{ left: `${sol}%`, width: `max(4px, ${yer(bitis) - sol}%)` }}
                      className={`absolute inset-y-0 flex items-center px-2 text-xs font-semibold whitespace-nowrap overflow-hidden border-r-2 border-white ${tonu(d, item.donemler)}`}
                    >
                      <span className="truncate">{[donemTurLabel(d.tur), d.sure].filter(Boolean).join(' · ')}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="ml-10 mt-1 flex justify-between text-xs text-slate-500 tabular-nums">
        <span>{formatDateTR(bas)}</span>
        <span>Koyu renk süren, açık renk biten tedavi</span>
        <span>{son > bugun ? `Tahmini bitiş ${formatDateTR(son)}` : 'Bugün'}</span>
      </div>
    </div>
  );
}

/** Aktif tedavi ya da pekiştirme bölümü: içinde üst ve alt çene ayrı */
function GrupKarti({ grup, item, duzenlenebilir, onDonem, children }) {
  const g = ORTO_GRUPLARI[grup];
  const pek = grup === 'pekistirme';
  const hepsi = item.donemler.filter((d) => grupOf(d) === grup);
  const suren = hepsi.some((d) => d.acik);
  let durum = pek ? 'Başlamadı' : item.planliDonemler.length > 0 ? 'Planlandı' : 'Yok';
  if (suren) durum = 'Sürüyor';
  else if (hepsi.length > 0) durum = 'Bitti';
  return (
    <div className={`rounded-xl border-2 overflow-hidden min-w-0 ${suren ? g.cls.split(' ').pop() : 'border-slate-200'}`}>
      <div className={`px-3 py-2 flex items-center justify-between gap-2 ${suren ? `${g.dolu} text-white` : 'bg-slate-100 text-slate-700'}`}>
        <h4 className="text-sm sm:text-base font-bold">{g.label}</h4>
        <span className="text-xs font-bold">{durum}</span>
      </div>
      <div className="px-3 divide-y divide-slate-200">
        {CENELER.map((c) => {
          const donemler = hepsi
            .filter((d) => d.cene === c.id)
            .sort((a, b) => Number(b.acik) - Number(a.acik) || (b.baslangic || '').localeCompare(a.baslangic || ''));
          const plan = !pek && item.planliDonemler.find((d) => d.cene === c.id);
          const bekleyen = c.id === 'ust' ? item.pekistirmeUst : item.pekistirmeAlt;
          const teslim = item.plakBekleyenler.find((b) => b.cene === c.id && (b.tur === 'essix') === pek);
          const telPlani = pek && bekleyen === 'tel_plan' && !donemler.some((d) => d.acik);
          return (
            <div key={c.id} className="py-2.5 flex items-start gap-3">
              <span className="w-8 shrink-0 text-sm font-bold text-slate-600">{c.label}</span>
              <div className="min-w-0 flex-1 space-y-2">
                {donemler.map((d) => (
                  <div key={d.key} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className={`flex items-center gap-1.5 text-sm font-bold ${d.acik ? 'text-slate-900' : 'text-slate-600'}`}>
                        <span className={`w-3 h-3 shrink-0 rounded-sm ${tonu(d, item.donemler)}`} />
                        {donemAdi(d)}
                        {!d.acik && <span className="text-xs font-semibold text-slate-500">(bitti)</span>}
                      </div>
                      <div className="text-xs text-slate-600 tabular-nums">
                        {donemTarihi(d)}
                        {d.sure && <b> · {d.sure}</b>}
                      </div>
                      {d.acik && d.tahminiBitis && (
                        <div className={`text-xs tabular-nums ${d.tahminiBitis < toIsoDateLocal(new Date()) ? 'font-semibold text-rose-700' : 'text-slate-600'}`}>
                          Tahmini bitiş {formatDateTR(d.tahminiBitis)}
                        </div>
                      )}
                      {d.erkenNeden && <div className="text-xs font-semibold text-rose-700">Erken bitirildi: {d.erkenNeden}</div>}
                      {d.donusNeden && <div className="text-xs font-semibold text-amber-800">Pekiştirmeden dönüş: {d.donusNeden}</div>}
                      {d.not && <div className="text-xs text-slate-600">{d.not}</div>}
                    </div>
                    {duzenlenebilir && (
                      <button
                        type="button"
                        onClick={() => onDonem(d)}
                        title="Tarihleri düzenle"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-violet-700 hover:bg-violet-50 transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
                {teslim && (
                  <p className="text-sm font-semibold text-amber-800">
                    {donemTurLabel(teslim.tur)} teslimi bekliyor
                    {teslim.tarih && ` · ölçü ${formatDateTR(teslim.tarih)}`}
                  </p>
                )}
                {telPlani && <p className="text-sm font-semibold text-amber-800">{ortoPekistirmeLabel(bekleyen)}</p>}
                {donemler.length === 0 && !teslim && !telPlani && (
                  <p className="text-sm text-slate-500">{plan ? `Planlanan: ${donemTurLabel(plan.tur)}` : 'Yok'}</p>
                )}
              </div>
              {duzenlenebilir && !donemler.some((d) => d.acik) && (
                <button type="button" onClick={() => onDonem({ cene: c.id, grup })} className={KUCUK_DUGME}>
                  <Plus className="w-3.5 h-3.5" />
                  Ekle
                </button>
              )}
            </div>
          );
        })}
      </div>
      {children && <div className="px-3 pb-2.5">{children}</div>}
    </div>
  );
}

const DURUM = {
  geldi: ['Geldi', 'bg-emerald-50 text-emerald-800 border-emerald-200', Check],
  gelmedi: ['Gelmedi', 'bg-rose-50 text-rose-800 border-rose-200', X],
  gelecek: ['Gelecek', 'bg-violet-50 text-violet-800 border-violet-200', CalendarClock],
};

function KontrolSatiri({ k }) {
  const [etiket, cls, Icon] = DURUM[k.durum];
  return (
    <li className="py-2 flex items-start gap-2.5">
      <span className={`shrink-0 w-[5.5rem] inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-xs font-bold ${cls}`}>
        <Icon className="w-3.5 h-3.5" />
        {etiket}
      </span>
      <div className="min-w-0 text-sm">
        <div className="text-slate-900">
          <b className="tabular-nums">
            {formatDateTR(k.tarih)} {k.saat}
          </b>{' '}
          {k.islem}
        </div>
        {(k.gruplar?.length > 0 || k.tedavi) && (
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
            {(k.gruplar || []).map((g) => (
              <GrupRozeti key={g} grup={g}>
                {g === 'aktif' ? 'Aktif' : 'Pekiştirme'}
              </GrupRozeti>
            ))}
            {k.tedavi}
          </div>
        )}
        {k.not && <div className="text-xs text-slate-600">{k.not}</div>}
        {k.sonraki && <div className="text-xs font-semibold text-violet-800">Sonraki seansta: {k.sonraki}</div>}
      </div>
    </li>
  );
}

function Kontroller({ item }) {
  const [hepsi, setHepsi] = useState(false);
  const gecmis = item.kontroller;
  const gorunen = hepsi ? gecmis : gecmis.slice(0, KISA_LISTE);
  return (
    <div className="rounded-xl border border-slate-200 p-3 min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className={BASLIK}>Kontroller</h4>
        <span className="text-xs text-slate-600">
          {gecmis.length - item.gelmediSayisi} geliş
          {item.gelmediSayisi > 0 && <b className="text-rose-700"> · {item.gelmediSayisi} kez gelmedi</b>}
        </span>
      </div>
      <ul className="mt-1 divide-y divide-slate-100">
        {[...item.randevular].reverse().map((r) => (
          <KontrolSatiri
            key={r.id}
            k={{ durum: 'gelecek', tarih: r.tarih, saat: r.baslangicSaati, islem: r.islem, tedavi: item.acikOzet || item.tedaviOzet, gruplar: item.acikGruplar, not: r.not }}
          />
        ))}
        {item.randevular.length === 0 && item.sonrakiKontrol && (
          <li className="py-2 text-sm text-amber-900">
            <b className="tabular-nums">{formatDateTR(item.sonrakiKontrol)}</b> kontrol zamanı, randevu verilmemiş
            {!item.elleSonraki && <span className="text-xs text-slate-600"> ({ortoAralikLabel(item.kontrolAraligi)} arayla)</span>}
          </li>
        )}
        {gorunen.map((k, i) => (
          <KontrolSatiri key={`${k.tarih}-${i}`} k={k} />
        ))}
      </ul>
      {gecmis.length === 0 && <p className="mt-1 text-sm text-slate-500">Henüz işlenmiş seans yok.</p>}
      {gecmis.length > KISA_LISTE && (
        <button type="button" onClick={() => setHepsi((v) => !v)} className="mt-1 text-xs font-semibold text-violet-700 hover:underline">
          {hepsi ? 'Daha az göster' : `Tümünü göster (${gecmis.length})`}
        </button>
      )}
    </div>
  );
}

function Odemeler({ item }) {
  const [hepsi, setHepsi] = useState(false);
  const gorunen = hepsi ? item.odemeler : item.odemeler.slice(0, KISA_LISTE);
  const oran = item.anlasilan > 0 ? Math.min(100, (item.odenen / item.anlasilan) * 100) : 0;
  return (
    <div className="rounded-xl border border-slate-200 p-3 min-w-0">
      <h4 className={BASLIK}>Ödemeler</h4>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {[
          ['Anlaşılan', item.anlasilan, 'text-slate-900'],
          ['Ödenen', item.odenen, 'text-emerald-700'],
          ['Kalan', item.kalan, item.kalan > 0 ? 'text-rose-700' : 'text-slate-900'],
        ].map(([ad, tutar, cls]) => (
          <div key={ad} className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">{ad}</div>
            <div className={`text-sm sm:text-base font-bold tabular-nums ${cls}`}>{formatTL(tutar)}</div>
          </div>
        ))}
      </div>
      {item.anlasilan > 0 ? (
        <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full bg-emerald-600" style={{ width: `${oran}%` }} />
        </div>
      ) : (
        <p className="mt-2 text-xs font-semibold text-amber-800">Anlaşılan ücret girilmemiş.</p>
      )}
      {item.odemesizKontrol >= 2 && (
        <p className="mt-2 text-xs font-semibold text-rose-700">Son {item.odemesizKontrol} gelişinde ödeme alınmadı.</p>
      )}
      {item.aylikGereken > 0 && (
        <p className="mt-2 text-xs text-slate-600">
          Tahmini bitişe kadar borcun kapanması için ayda ortalama <b>{formatTL(item.aylikGereken)}</b> gerekiyor.
        </p>
      )}
      <ul className="mt-1 divide-y divide-slate-100">
        {gorunen.map((o) => (
          <li key={o.id} className="py-2 flex items-start justify-between gap-3 text-sm">
            <div className="min-w-0">
              <span className="tabular-nums text-slate-900">{o.devir ? 'Sistemden önce' : formatDateTR(o.tarih) || 'Tarih belirsiz'}</span>
              <div className="text-xs text-slate-600">{[o.yontem, o.aciklama].filter(Boolean).join(' · ')}</div>
            </div>
            <b className="shrink-0 tabular-nums text-slate-900">{formatTL(o.tutar)}</b>
          </li>
        ))}
      </ul>
      {item.odemeler.length === 0 && <p className="mt-2 text-sm text-slate-500">Henüz orto ödemesi yok.</p>}
      {item.odemeler.length > KISA_LISTE && (
        <button type="button" onClick={() => setHepsi((v) => !v)} className="mt-1 text-xs font-semibold text-violet-700 hover:underline">
          {hepsi ? 'Daha az göster' : `Tümünü göster (${item.odemeler.length})`}
        </button>
      )}
      {item.primYuzde !== null && (
        <p className="mt-2 pt-2 border-t border-slate-100 text-xs text-slate-600 tabular-nums">
          Hekim payı (%{item.primYuzde}): {formatTL(item.hekimOdenen)} / {formatTL(item.hekimToplam)}
        </p>
      )}
    </div>
  );
}

/** Hasta kartındaki ortodonti bölümü: aktif tedavi, pekiştirme, kontroller, ödemeler */
export default function OrtoPanel({ item, klinikAdi, donemHazir = false, onEdit, onRemove, onRandevu, onSeans, onChanged, showToast }) {
  const { isDoctor } = useRole();
  const [donem, setDonem] = useState(null);
  const [durum, setDurum] = useState('');
  // Otomatik kart henüz veritabanında yoktur: dönemler, bilgileri tamamlanınca düzenlenir
  const duzenlenebilir = !isDoctor && donemHazir && !item.otomatik;
  const pencere = { item, onClose: () => setDurum(''), onSaved: onChanged, showToast };
  const bugun = toIsoDateLocal(new Date());
  const toplamSure = item.baslangic && item.takipte ? sureMetni(item.baslangic, bugun) : '';

  return (
    <section className="bg-white border border-violet-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base sm:text-lg font-bold text-slate-900">Ortodonti</h3>
          <EvreRozetleri item={item} ozet={false} yatay />
          <TakipBadge item={item} />
          <EksikRozeti item={item} />
        </div>
        {!isDoctor && (
          <div className="flex flex-wrap items-center gap-1.5">
            <OrtoActions item={item} klinikAdi={klinikAdi} onRandevu={onRandevu} onSeans={onSeans} />
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              <Pencil className="w-4 h-4" />
              {item.eksikler.length > 0 ? 'Bilgileri Tamamla' : 'Düzenle'}
            </button>
            {!item.otomatik && (
              <button
                type="button"
                onClick={() => onRemove(item)}
                title="Orto kartını kaldır"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      <div>
        <p className="text-sm text-slate-600 tabular-nums">
          {[
            item.baslangic && `Tedaviye başlama: ${formatDateTR(item.baslangic)}`,
            toplamSure && `toplam ${toplamSure}`,
            item.tahminiBitis &&
              (item.bitisGecikti
                ? `tahmini bitiş ${formatDateTR(item.tahminiBitis)} geçti`
                : `tahmini bitiş ${formatDateTR(item.tahminiBitis)}`),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>

      {item.eksikler.length > 0 && !isDoctor && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
          Bu kart işlem ve randevu kayıtlarından okunabilen bilgilerle dolduruldu. Hasta geldiğinde &quot;Seans İşle&quot; penceresi
          eksikleri sorar; dosyası elinizdeyse &quot;Bilgileri Tamamla&quot; ile şimdi de girebilirsiniz.
        </p>
      )}

      {item.sokumVar && !isDoctor && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-sm text-indigo-900">
          Çenelerdeki tedavi bitmiş görünüyor ama hasta hâlâ Aktif Tedavi aşamasında. Tedavi bittiyse Düzenle&apos;den Pekiştirme
          aşamasına alın.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
        {['aktif', 'pekistirme'].map((g) => (
          <GrupKarti key={g} grup={g} item={item} duzenlenebilir={duzenlenebilir} onDonem={setDonem}>
            {duzenlenebilir && g === 'aktif' && item.acikGruplar.includes('aktif') && (
              <button type="button" onClick={() => setDurum('erken')} className={KUCUK_DUGME}>
                <Flag className="w-3.5 h-3.5" />
                Tedaviyi Erken Bitir
              </button>
            )}
            {duzenlenebilir && g === 'pekistirme' && (['pekistirme', 'bitti'].includes(item.asama) || item.acikGruplar.includes('pekistirme')) && (
              <button type="button" onClick={() => setDurum('don')} className={KUCUK_DUGME}>
                <Undo2 className="w-3.5 h-3.5" />
                Aktif Tedaviye Dön
              </button>
            )}
          </GrupKarti>
        ))}
      </div>

      <ZamanCizgisi item={item} bugun={bugun} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
        <Kontroller item={item} />
        <Odemeler item={item} />
      </div>
      {item.not && <p className="text-sm text-slate-600">{item.not}</p>}

      {durum === 'erken' && <ErkenBitirModal {...pencere} />}
      {durum === 'don' && <AktifeDonModal {...pencere} />}
      {donem && (
        <OrtoDonemModal item={item} donem={donem} onClose={() => setDonem(null)} onSaved={onChanged} showToast={showToast} />
      )}
    </section>
  );
}
