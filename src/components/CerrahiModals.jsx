import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Check, Copy, MessageCircle, Printer, X } from 'lucide-react';
import {
  cancelQueuedWaReminder,
  cerrahiBilgiOtomatikGonder,
  cerrahiBilgiTeslimEt,
  cerrahiBilgiTeslimGeriAl,
  getCerrahiAdaylari,
  saveAmeliyat,
  saveCerrahiKart,
  saveCerrahiKontrol,
  saveImplantOlculeri,
  setEskiImplantTarihi,
  topluCerrahiKartiAc,
} from '../lib/api';
import {
  ameliyatOzeti,
  AMELIYAT_ONCESI,
  CERRAHI_ASAMALAR,
  CERRAHI_EK_ISLEMLER,
  CERRAHI_ISLEM,
  ekIslemAdedi,
  gunEkle,
  implantOlcuMetni,
  malzemeBedeli,
  ondalikSayi,
  PANSUMAN_GUN,
} from '../lib/cerrahi';
import { cerrahiBilgiMetni, printCerrahiBilgi } from '../lib/cerrahiTalimat';
import { FDI_LOWER, FDI_UPPER, IMPLANT_BRANDS } from '../lib/constants';
import { sabitlenecekKararlar } from '../lib/implantKontrol';
import { getImplantBrandList } from '../lib/procedureCatalog';
import {
  katalogBirlestir,
  MARKA_OLCULERI,
  markaRefleri,
  refUyarisi,
  satirEslestir,
} from '../lib/implantKatalog';
import { aralikEkle } from '../lib/orto';
import { hekimPrimsizDonemde } from '../lib/primsizDonem';
import {
  formatDisNoFdi,
  formatDateTR,
  formatTL,
  getProcedureDefaultFee,
  getProcedureUnitPrim,
  hasPrimsizTag,
  isImplantPlacementProcedure,
  parseNoteMetadata,
  parseRecordTeeth,
  toIsoDateLocal,
} from '../lib/utils';
import { buildWaMeUrl, normalizeTurkishPhoneToE164 } from '../lib/whatsappReminderUtils';
import AutocompleteInput from './AutocompleteInput';
import { bilgiDurumGorunumu } from './CerrahiShared';
import DoctorSelect from './DoctorSelect';
import CekimChoice from './CekimChoice';
import DikisChoice, { EMPTY_DIKIS } from './DikisChoice';
import { ChipGroup, Field, ORTO_INPUT as INPUT, OrtoModal as Modal } from './OrtoShared';
import PhoneInput from './PhoneInput';
import { IslemSaglikUyarisi } from './SaglikUyari';

const KAPAT = 'px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition';
const KAYDET =
  'px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition disabled:opacity-50';
const IKINCIL =
  'inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 rounded-xl transition disabled:opacity-50';
const TOMO = [
  { id: 'istendi', label: 'İstendi' },
  { id: 'var', label: 'Var' },
];
const key = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
const bugunIso = () => toIsoDateLocal(new Date());
const SABIT_KATALOG_LISTESI = katalogBirlestir();

function Hata({ children }) {
  if (!children) return null;
  return (
    <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
      {children}
    </div>
  );
}

function Uyari({ children }) {
  return (
    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-sm text-amber-900">{children}</div>
  );
}

/** Kaydet düğmesinin ortak davranışı: kısmi kayıtta pencere kapanır ki ikinci "Kaydet" mükerrer kayıt açmasın. */
function useKaydet({ showToast, onSaved, onClose }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const kaydet = async (is, sonra = null) => {
    setError('');
    setSaving(true);
    try {
      const res = await is();
      showToast(res.message, 'success');
      if (sonra) sonra();
      else {
        onClose();
        onSaved();
      }
    } catch (err) {
      if (err.kismi) {
        showToast(err.message, 'error');
        onClose();
        onSaved();
      } else setError(err.message || 'Kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };
  return { saving, error, setError, kaydet };
}

// Tarife (implant marka fiyat listesi) pencerelere bağlamla iletilir
const TarifeContext = createContext(null);

function MarkaSelect({ value, onChange, tarife: tarifeProp, ...rest }) {
  const ctxTarife = useContext(TarifeContext);
  const tarife = tarifeProp || ctxTarife;
  const markalar = useMemo(() => (tarife ? getImplantBrandList(tarife) : IMPLANT_BRANDS), [tarife]);
  const secenekler = !value || markalar.includes(value) ? markalar : [value, ...markalar];
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} {...rest}>
      <option value="">Marka seçin</option>
      {secenekler.map((m) => (
        <option key={m} value={m}>{m}</option>
      ))}
    </select>
  );
}

// ---------------------------------------------------------------------------
// Kart
// ---------------------------------------------------------------------------

function kartForm(item, hasta, cerrahId) {
  const elle = (turler) => item?.gorevler.find((g) => turler.includes(g.tur) && g.elle);
  return {
    hasta: item?.hasta || hasta || '',
    telefon: '',
    asama: item?.asama || 'hazir',
    doktorId: item?.doktorId || (item?.kartId ? '' : cerrahId),
    planlanan: item?.planlanan || '',
    implantSayisi: item?.implantSayisi ? String(item.implantSayisi) : '',
    marka: item?.marka || '',
    tomo: item?.tomo || '',
    sonrakiKontrol: item?.kontrolFilmleri?.elle ? item.kontrolFilmleri.siradaki : '',
    ustYapiTarihi: elle(['ust_yapi', 'implant'])?.tarih || '',
    not: item?.not || '',
  };
}

function KartModal({ item, hasta, items, patients, doctors, cerrahId, onClose, onSaved, onListeYenile, showToast }) {
  const [ilk] = useState(() => kartForm(item, hasta, cerrahId));
  const [f, setF] = useState(ilk);
  const [girilen, setGirilen] = useState(0);
  const yeni = !item;
  // Peş peşe girişte yenileme kapanışa bırakılır; yazarken ekran perdelenmez
  const kapat = () => {
    onClose();
    if (girilen) onSaved();
  };
  const { saving, error, setError, kaydet } = useKaydet({ showToast, onSaved, onClose });
  const set = (patch) => setF((s) => ({ ...s, ...patch }));

  const kayitli = patients.some((p) => key(p) === key(f.hasta));
  const kartli = yeni && items.some((i) => i.kartId && key(i.hasta) === key(f.hasta));
  const iyilesen = item?.gorevler.some((g) => g.tur === 'ust_yapi' || g.tur === 'implant');
  const asamalar = item?.ameliyatlar.length
    ? CERRAHI_ASAMALAR
    : CERRAHI_ASAMALAR.filter((a) => AMELIYAT_ONCESI.includes(a.id) || a.id === 'birakti');

  const submit = (siradaki) => {
    if (!f.hasta.trim()) return setError('Hasta adını yazınız.');
    if (kartli) return setError('Bu hastanın zaten cerrahi kartı var.');
    const asamaDegisti = f.asama !== ilk.asama;
    const elleBaz = [item?.sonAmeliyat, item?.sonKontrol].filter(Boolean).sort().pop() || '';
    const patch = {
      hasta: f.hasta.trim(),
      telefon: f.telefon,
      doktorId: f.doktorId,
      planlanan: f.planlanan,
      implantSayisi: f.implantSayisi ? Number(f.implantSayisi) : null,
      marka: f.marka,
      tomo: f.tomo,
      not: f.not,
      // Aşama kayıtlardan hesaplanmış olabilir; elle değiştirilmediyse karta "Tamamlandı" yazılmaz
      ...(asamaDegisti || yeni ? { asama: f.asama } : {}),
      ...(!yeni && !item.kartId && !asamaDegisti ? { asama: 'takip' } : {}),
      ...(f.sonrakiKontrol !== ilk.sonrakiKontrol
        ? {
            sonrakiKontrol: f.sonrakiKontrol,
            sonrakiKontrolBaz: elleBaz,
            // Yeni gün geçmiş kontrolleri değiştirmesin
            sabitlenecek: item.kontrolFilmleri?.kararHazir ? sabitlenecekKararlar(item.kontrolFilmleri.girdi, { elleTarih: f.sonrakiKontrol, elleBaz }) : [],
          }
        : {}),
      ...(f.ustYapiTarihi !== ilk.ustYapiTarihi
        ? { ustYapiTarihi: f.ustYapiTarihi, ustYapiBaz: item.sonAmeliyat || '' }
        : {}),
    };
    return kaydet(
      () => saveCerrahiKart(patch),
      siradaki
        ? () => {
            setGirilen((n) => n + 1);
            setF({ ...kartForm(null, '', cerrahId), asama: f.asama, doktorId: f.doktorId });
            onListeYenile();
          }
        : null
    );
  };

  return (
    <Modal
      title={yeni ? `Cerrahi Hastası Ekle${girilen ? ` (${girilen} hasta girildi)` : ''}` : `${item.hasta} — Cerrahi Kartı`}
      onClose={kapat}
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
      footer={
        <>
          <button type="button" onClick={kapat} className={KAPAT}>{girilen ? 'Kapat' : 'Vazgeç'}</button>
          {yeni && !hasta && (
            <button type="button" disabled={saving} onClick={() => submit(true)} className={IKINCIL}>
              Kaydet ve Sıradaki
            </button>
          )}
          <button type="submit" disabled={saving} className={KAYDET}>{saving ? 'Kaydediliyor...' : 'Kaydet'}</button>
        </>
      }
    >
      <Hata>{error}</Hata>
      {yeni && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Hasta Adı Soyadı *">
            <AutocompleteInput
              value={f.hasta}
              onChange={(v) => set({ hasta: v })}
              options={patients}
              disabled={Boolean(hasta)}
              placeholder="Listede yoksa yeni hasta olarak açılır"
              className={INPUT}
            />
          </Field>
          <Field label="Telefon" hint={kayitli ? 'Kayıtlı hasta. Boş bırakırsanız mevcut telefonu korunur.' : ''}>
            <PhoneInput value={f.telefon} onChange={(v) => set({ telefon: v })} className={INPUT} />
          </Field>
        </div>
      )}
      <ChipGroup label="Aşama" options={asamalar} value={f.asama} onChange={(asama) => set({ asama })} />
      <Field label="Planlanan Cerrahi">
        <input
          type="text"
          value={f.planlanan}
          onChange={(e) => set({ planlanan: e.target.value })}
          placeholder="Örn: 36, 46 implant, sağ üst sinüs lifting"
          className={INPUT}
        />
      </Field>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-start">
        <Field label="Kaç İmplant">
          <input type="number" min={1} max={32} value={f.implantSayisi} onChange={(e) => set({ implantSayisi: e.target.value })} className={INPUT} />
        </Field>
        <Field label="Planlanan Marka">
          <MarkaSelect value={f.marka} onChange={(marka) => set({ marka })} />
        </Field>
        <div className="col-span-2">
          <ChipGroup label="Tomografi" options={TOMO} value={f.tomo} allowEmpty onChange={(tomo) => set({ tomo })} />
        </div>
      </div>
      {iyilesen && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Sonraki Kontrol" hint="Boşsa ayda bir hesaplanır">
            <input type="date" value={f.sonrakiKontrol} onChange={(e) => set({ sonrakiKontrol: e.target.value })} className={INPUT} />
          </Field>
          <Field label="Üst Yapı Tarihi" hint="Cerrah farklı bir süre söylediyse girin; boşsa 3 ay, kemik tozluda 6 ay">
            <input type="date" value={f.ustYapiTarihi} onChange={(e) => set({ ustYapiTarihi: e.target.value })} className={INPUT} />
          </Field>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <DoctorSelect id="cerrahiKartDoktor" label="Cerrah" value={f.doktorId} onChange={(doktorId) => set({ doktorId })} doctors={doctors} />
        <Field label="Not">
          <input type="text" value={f.not} onChange={(e) => set({ not: e.target.value })} placeholder="Örn: kan sulandırıcı kullanıyor" className={INPUT} />
        </Field>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Ameliyat + implant ölçüleri
// ---------------------------------------------------------------------------

/** Daha önce kullanılan ölçüler, marka bazında (yazarken öneri olarak çıkar) */
function kullanilanOlculer(items) {
  const map = {};
  items.forEach((i) =>
    i.implantlar.forEach((x) => {
      const m = (map[x.marka] ||= { cap: new Set(), boy: new Set() });
      if (x.cap) m.cap.add(x.cap);
      if (x.boy) m.boy.add(x.boy);
    })
  );
  return map;
}

function OlcuInput({ ad, alan, satir, kullanilan, onChange }) {
  const yaz = (n) => String(n).replace('.', ',');
  const olcu = MARKA_OLCULERI[satir.marka];
  const liste = olcu?.kesin ? olcu[alan] : null;
  const deger = satir[alan] === null ? '' : yaz(satir[alan] ?? '');
  const etiket = `${satir.dis} ${ad} (mm)`;
  if (liste?.length) {
    const secenekler = liste.map(yaz);
    if (deger && !secenekler.includes(deger)) secenekler.unshift(deger);
    return (
      <select aria-label={etiket} value={deger} onChange={(e) => onChange({ [alan]: e.target.value })} className={INPUT}>
        <option value="">{ad}</option>
        {secenekler.map((s) => (
          <option key={s} value={s}>{s}</option>
        ))}
      </select>
    );
  }
  const listId = `olcu-${alan}-${satir.dis}-${satir.kayitId || ''}`;
  const oneriler = [...new Set([...(olcu?.[alan] || []), ...(kullanilan[satir.marka]?.[alan] || [])])].sort((a, b) => a - b);
  return (
    <>
      <input
        type="text"
        inputMode="decimal"
        aria-label={etiket}
        list={listId}
        value={deger}
        onChange={(e) => onChange({ [alan]: e.target.value })}
        placeholder={ad}
        className={INPUT}
      />
      <datalist id={listId}>
        {oneriler.map((o) => (
          <option key={o} value={yaz(o)} />
        ))}
      </datalist>
    </>
  );
}

/** REF: yazılınca çap / boy dolar; çap / boy seçilince REF dolar. Listede olmayan REF kaydedilince öğrenilir. */
function RefInput({ satir, katalog, onChange }) {
  const listId = `ref-${satir.dis}-${satir.kayitId || ''}`;
  const refler = markaRefleri(katalog, satir.marka);
  return (
    <>
      <input
        type="text"
        aria-label={`${satir.dis} REF kodu`}
        list={listId}
        value={satir.ref || ''}
        onChange={(e) => onChange({ ref: e.target.value })}
        placeholder="REF (ör. C-4310)"
        autoCapitalize="characters"
        className={INPUT}
      />
      <datalist id={listId}>
        {refler.map((k) => (
          <option key={`${k.marka}${k.anahtar}`} value={k.ref}>
            {`${satir.marka ? '' : `${k.marka} `}Ø${String(k.cap).replace('.', ',')} × ${String(k.boy).replace('.', ',')}`}
          </option>
        ))}
      </datalist>
    </>
  );
}

function ImplantSatirlari({ satirlar, onChange, onSil = null, immediatSecimi = false, baslikSecimi = true, kullanilan, katalog }) {
  const degistir = (idx, patch) =>
    onChange(satirlar.map((s, i) => (i === idx ? satirEslestir(katalog, s, patch) : s)));
  return (
    <div className="space-y-2">
      {satirlar.map((s, idx) => {
        const ust = satirlar[idx - 1];
        const uyari = refUyarisi(katalog, s);
        return (
          <div key={`${s.kayitId || ''}${s.dis}`} className="rounded-xl border border-slate-200 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <b className="text-slate-900">{s.dis ? `Diş ${s.dis}` : 'Diş belirtilmemiş'}</b>
              {s.eski ? (
                <span className="text-slate-500">Önceden yapılmış (anamnez)</span>
              ) : (
                s.tarih && <span className="text-slate-500 tabular-nums">{formatDateTR(s.tarih)}</span>
              )}
              {immediatSecimi && (
                <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={s.immediat}
                    onChange={(e) => degistir(idx, { immediat: e.target.checked })}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  Aynı seansta çekim + implant
                </label>
              )}
              {baslikSecimi && !s.eski && !s.sokuldu && !s.ustYapida && (
                <label
                  className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer"
                  title={s.baslikKaydi ? 'Aynı güne ayrı iyileşme başlığı işlemi girilmiş; kaldırmak için o kaydı silin.' : undefined}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(s.baslik)}
                    disabled={Boolean(s.baslikKaydi)}
                    onChange={(e) => degistir(idx, { baslik: e.target.checked })}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  İyileşme başlığı takıldı
                </label>
              )}
              {ust && (ust.marka || ust.cap || ust.boy) && (
                <button
                  type="button"
                  onClick={() =>
                    onChange(
                      satirlar.map((x, i) =>
                        i === idx ? { ...x, marka: ust.marka, cap: ust.cap, boy: ust.boy, ref: ust.ref || '', lot: ust.lot } : x
                      )
                    )
                  }
                  className="text-xs font-semibold text-indigo-700 hover:underline"
                >
                  Üsttekiyle aynı
                </button>
              )}
              {onSil && (
                <button type="button" onClick={() => onSil(s.dis)} title={`${s.dis} implantını çıkar`} className="ml-auto p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <MarkaSelect aria-label={`${s.dis} marka`} value={s.marka} onChange={(marka) => degistir(idx, { marka })} />
              <RefInput satir={s} katalog={katalog} onChange={(p) => degistir(idx, p)} />
              <OlcuInput ad="Çap" alan="cap" satir={s} kullanilan={kullanilan} onChange={(p) => degistir(idx, p)} />
              <OlcuInput ad="Boy" alan="boy" satir={s} kullanilan={kullanilan} onChange={(p) => degistir(idx, p)} />
              <input
                type="text"
                aria-label={`${s.dis} lot numarası`}
                value={s.lot}
                onChange={(e) => degistir(idx, { lot: e.target.value })}
                placeholder="LOT"
                autoCapitalize="characters"
                className={INPUT}
              />
            </div>
            {uyari && <p className="text-xs sm:text-sm font-semibold text-rose-700">{uyari} REF'i veya ölçüyü kontrol edin.</p>}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Boş diş → yeni implant (mor). İmplantı olan diş (kilitli) → işlem yapılacak mevcut implant (turuncu):
 * aşağıda seçilen sinüs lifting, greft vb. bu dişlere uygulanır.
 */
function DisSecici({ secili, onToggle, kilitli = [], seciliMevcut = [], onMevcutToggle = null }) {
  return (
    <div role="group" aria-label="Dişler" className="space-y-1 overflow-x-auto pb-1">
      {[FDI_UPPER, FDI_LOWER].map((sira) => (
        <div key={sira[0]} className="grid gap-1 min-w-[34rem]" style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}>
          {sira.map((d) => {
            const dis = String(d);
            const aktif = secili.includes(dis);
            const dolu = !aktif && kilitli.includes(dis);
            const mevcutSecili = dolu && seciliMevcut.includes(dis);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={aktif || mevcutSecili}
                title={dolu ? 'Bu dişte implant var: seçerseniz aşağıdaki işlemler bu implanta girilir.' : undefined}
                onClick={() => (dolu ? onMevcutToggle?.(dis) : onToggle(dis))}
                className={`py-1.5 rounded-lg border text-sm font-bold tabular-nums transition ${
                  aktif
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : mevcutSecili
                    ? 'border-amber-500 bg-amber-500 text-white'
                    : dolu
                    ? 'border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-500'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400'
                }`}
              >
                {d}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

const CC_SECENEKLERI = ['0,25', '0,5', '1', '1,5', '2'];
// Eski birleşik işlem pencerede gösterilmez: kemik tozu ve membran ayrı ücretlendiği için ayrı seçilir
const EK_ISLEM_SECENEKLERI = CERRAHI_EK_ISLEMLER.filter((islem) => islem !== CERRAHI_ISLEM.membran);
const yeniEkIslem = (islem, disNo = '') => ({ islem, disNo, ...(islem === CERRAHI_ISLEM.greft ? { cc: '1' } : {}) });

function ameliyatForm(item, randevu, cerrahId) {
  const bugun = bugunIso();
  const notMeta = parseNoteMetadata(randevu?.not);
  const randevuEkleri =
    randevu?.islem === CERRAHI_ISLEM.membran
      ? [CERRAHI_ISLEM.greft, CERRAHI_ISLEM.tekMembran]
      : EK_ISLEM_SECENEKLERI.filter((islem) => islem === randevu?.islem);
  const implantRandevusu = randevu && isImplantPlacementProcedure(randevu.islem);
  const yeniImplant = (dis) => ({
    dis: String(dis),
    marka: notMeta.implantBrand || item.marka || '',
    cap: '',
    boy: '',
    ref: '',
    lot: '',
    immediat: randevu?.islem === CERRAHI_ISLEM.immediat,
    baslik: false,
  });
  return {
    tarih: randevu?.tarih && randevu.tarih < bugun ? randevu.tarih : bugun,
    doktorId: randevu?.doktorId || item.doktorId || cerrahId,
    implantlar: implantRandevusu ? parseRecordTeeth(randevu.disNo).map(yeniImplant) : [],
    ekIslemler: randevuEkleri.map((islem) => yeniEkIslem(islem, randevu.disNo || '')),
    not: notMeta.cleanNote,
    gecmis: false,
    dikis: EMPTY_DIKIS,
    cekimDoktorId: '',
    seciliMevcut: [], // işlem yapılacak, hastada zaten olan implant dişleri
  };
}

const disSirala = (list) => [...new Set(list)].sort((a, b) => Number(a) - Number(b));

/** "OMNIcon Ø4,3 × 8 mm · REF C-4308 · LOT AC1240407" */
function implantOzeti(i) {
  return [
    [i.marka || 'marka girilmedi', implantOlcuMetni(i)].filter(Boolean).join(' '),
    i.ref && `REF ${i.ref}`,
    i.lot && `LOT ${i.lot}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

const PROTEZ_DURUMU = { takildi: 'protez takılı', cikti: 'protez çıktı', devam: 'üst yapı devam ediyor' };

/** Açık sinüs: kaç implantlık · Kemik tozu: cc + hasta bedeli · Membran: adet + hasta bedeli */
function EkIslemMiktari({ ek, implantSayisi, birimUcret, onChange }) {
  const greft = ek.islem === CERRAHI_ISLEM.greft;
  const membran = ek.islem === CERRAHI_ISLEM.tekMembran;
  if (!greft && !membran && ek.islem !== CERRAHI_ISLEM.acikSinus) return null;
  // Miktar değişince bedel tarifeden yeniden hesaplanır; elle yazılan tutar ondan sonra girilir
  const miktarYaz = (patch) => onChange({ ...patch, ucret: undefined });
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
      {greft ? (
        <div role="group" aria-label="Kemik tozu miktarı">
          <span className="block text-xs font-semibold text-slate-600 mb-1">Miktar (cc)</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {CC_SECENEKLERI.map((cc) => {
              const secili = ondalikSayi(ek.cc) === ondalikSayi(cc);
              return (
                <button
                  key={cc}
                  type="button"
                  aria-pressed={secili}
                  onClick={() => miktarYaz({ cc })}
                  className={`px-2 py-1.5 rounded-lg border text-sm font-semibold tabular-nums transition ${
                    secili ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-indigo-400'
                  }`}
                >
                  {cc} cc
                </button>
              );
            })}
            <input
              type="text"
              inputMode="decimal"
              aria-label="Kemik tozu miktarı, cc"
              value={ek.cc}
              onChange={(e) => miktarYaz({ cc: e.target.value })}
              className={`${INPUT} !w-20`}
            />
          </div>
        </div>
      ) : (
        <Field label={membran ? 'Kaç membran?' : 'Kaç implantlık?'}>
          <input
            type="number"
            min={1}
            max={32}
            value={ek.adet ?? ekIslemAdedi(ek, implantSayisi)}
            onChange={(e) => miktarYaz({ adet: e.target.value })}
            className={INPUT}
          />
        </Field>
      )}
      {(greft || membran) && (
        <Field
          label="Tahmini Hasta Bedeli (₺)"
          hint={`Tarife: ${greft ? '1 cc' : '1 membran'} ${formatTL(birimUcret(ek.islem))}. Tutarı değiştirebilirsiniz.`}
        >
          <input
            type="number"
            min={0}
            step="any"
            value={ek.ucret ?? malzemeBedeli(ek, birimUcret)}
            onChange={(e) => onChange({ ucret: e.target.value })}
            className={INPUT}
          />
        </Field>
      )}
    </div>
  );
}

function AmeliyatModal({ item, randevu, items, katalog, tarife = [], doctors, cerrahId, onClose, onSaved, onAmeliyatSaved, showToast }) {
  const [f, setF] = useState(() => ameliyatForm(item, randevu, cerrahId));
  const kullanilan = useMemo(() => kullanilanOlculer(items), [items]);
  const { saving, error, kaydet } = useKaydet({ showToast, onSaved, onClose });
  const set = (patch) => setF((s) => ({ ...s, ...patch }));
  const birimPrim = (islem) => getProcedureUnitPrim(islem, tarife) || 0;
  const birimUcret = (islem) => getProcedureDefaultFee(islem, tarife);
  const primsizRandevu = hasPrimsizTag(randevu?.not);
  const donemPrimsiz = hekimPrimsizDonemde(doctors, f.doktorId, f.tarih);
  const ozet = ameliyatOzeti({ implantlar: f.implantlar, ekIslemler: f.ekIslemler, primsiz: primsizRandevu || donemPrimsiz, birimPrim, birimUcret });
  const ayniGun = !f.gecmis && item.ameliyatlar.find((a) => a.tarih === f.tarih);
  const implantDisleri = f.implantlar.map((i) => i.dis);
  // Hastada duran implantlar (ölçüleriyle): yeniden girilmez, söküm buradan seçilir
  const mevcut = item.implantlar.filter((i) => !i.sokuldu && i.dis);
  const sokum = f.ekIslemler.find((e) => e.islem === CERRAHI_ISLEM.sokum);
  const sokulenler = sokum ? parseRecordTeeth(sokum.disNo).map(String) : [];
  const kilitli = mevcut.map((i) => i.dis).filter((d) => !sokulenler.includes(d));
  const sokumToggle = (dis) => {
    const yeni = sokulenler.includes(dis) ? sokulenler.filter((d) => d !== dis) : [...sokulenler, dis];
    // Sökümü geri alınan dişe girilmiş yeni implant satırı kaldırılır
    const implantlar = f.implantlar.filter((i) => yeni.includes(i.dis) || !mevcut.some((m) => m.dis === i.dis));
    const digerleri = f.ekIslemler.filter((e) => e.islem !== CERRAHI_ISLEM.sokum);
    set({
      implantlar,
      ekIslemler: yeni.length ? [...digerleri, { islem: CERRAHI_ISLEM.sokum, disNo: yeni.join(', ') }] : digerleri,
      seciliMevcut: f.seciliMevcut.filter((d) => !yeni.includes(d)),
    });
  };
  // Şemada implantı olan diş seçilince / bırakılınca seçili işlemlerin (söküm hariç) dişleri de güncellenir
  const mevcutToggle = (dis) => {
    const ekle = !f.seciliMevcut.includes(dis);
    set({
      seciliMevcut: ekle ? [...f.seciliMevcut, dis] : f.seciliMevcut.filter((d) => d !== dis),
      ekIslemler: f.ekIslemler.map((e) => {
        if (e.islem === CERRAHI_ISLEM.sokum) return e;
        const disler = parseRecordTeeth(e.disNo).map(String);
        return { ...e, disNo: disSirala(ekle ? [...disler, dis] : disler.filter((d) => d !== dis)).join(', ') };
      }),
    });
  };
  // Söküm kaydının notuna sökülen implantın bilgisi kendiliğinden yazılır
  const gonderilecek = () => ({
    ...f,
    not: f.not.trim(),
    // Geçmiş kayıtta takip olmadığı için başlık sorulmaz
    implantlar: f.gecmis ? f.implantlar.map((i) => ({ ...i, baslik: false })) : f.implantlar,
    ekIslemler: f.ekIslemler.map((e) => {
      // Ekranda görünen adet ve bedel kaydedilir
      if (e.islem !== CERRAHI_ISLEM.sokum) {
        return { ...e, adet: ekIslemAdedi(e, f.implantlar.length), ucret: malzemeBedeli(e, birimUcret) ?? undefined };
      }
      const bilgi = parseRecordTeeth(e.disNo)
        .map(String)
        .map((d) => mevcut.find((m) => m.dis === d))
        .filter((m) => m && (m.marka || m.cap || m.ref || m.lot))
        .map((m) => `${m.dis}: ${implantOzeti(m)}`);
      return bilgi.length ? { ...e, not: `Sökülen implant ${bilgi.join('; ')}` } : e;
    }),
  });
  const eksik = f.implantlar.filter((i) => !i.marka || !i.cap || !i.boy).length;
  // Kaydı engellemez; sticker'daki REF / LOT unutulmasın diye uyarır
  const stickersiz = f.implantlar.filter((i) => !String(i.ref || '').trim() || !String(i.lot || '').trim()).length;

  const disToggle = (dis) =>
    set({
      implantlar: implantDisleri.includes(dis)
        ? f.implantlar.filter((i) => i.dis !== dis)
        : [
            ...f.implantlar,
            { dis, marka: f.implantlar.at(-1)?.marka || item.marka || '', cap: '', boy: '', ref: '', lot: '', immediat: false, baslik: false },
          ],
    });
  // Ek işlemin dişleri tıklanarak seçilir: bu ameliyatın yeni implantları + hastadaki implantlar
  const ekDisAdaylari = disSirala([...implantDisleri, ...kilitli]);
  // Ek işlem şemada seçili dişlerle başlar: yeni implantlar + seçilen mevcut implantlar
  const ekToggle = (islem) =>
    set({
      ekIslemler: f.ekIslemler.some((e) => e.islem === islem)
        ? f.ekIslemler.filter((e) => e.islem !== islem)
        : [
            ...f.ekIslemler,
            yeniEkIslem(islem, islem === CERRAHI_ISLEM.sokum ? '' : disSirala([...implantDisleri, ...f.seciliMevcut]).join(', ')),
          ],
    });
  const islemsizSecim = f.seciliMevcut.length > 0 && !f.ekIslemler.some((e) => e.islem !== CERRAHI_ISLEM.sokum);

  return (
    <Modal
      title={`${item.hasta} — Ameliyat İşle`}
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        kaydet(
          () => saveAmeliyat({ item, randevu, ...gonderilecek() }),
          // Geçmiş kayıtta bilgilendirme formu açılmaz
          f.gecmis ? null : () => onAmeliyatSaved(item.hasta, f.tarih)
        );
      }}
      footer={
        <>
          {(eksik > 0 || stickersiz > 0) && (
            <span className="mr-auto self-center text-sm font-semibold text-amber-700">
              {[eksik > 0 && `${eksik} implantın marka / ölçüsü eksik`, stickersiz > 0 && `${stickersiz} implantın REF / LOT'u boş`]
                .filter(Boolean)
                .join(' · ')}
              , sonra da girilebilir
            </span>
          )}
          <button type="button" onClick={onClose} className={KAPAT}>Vazgeç</button>
          <button type="submit" disabled={saving} className={KAYDET}>{saving ? 'Kaydediliyor...' : 'Ameliyatı Kaydet'}</button>
        </>
      }
    >
      <Hata>{error}</Hata>
      <IslemSaglikUyarisi hasta={item.hasta} islem="İmplant yerleştirme (cerrahi)" />
      {ayniGun && (
        <Uyari>
          Bu tarihte zaten ameliyat kaydı var: <b>{ayniGun.islemler.map((i) => `${i.islem} ${formatDisNoFdi(i.disNo)}`.trim()).join(', ')}</b>.
          Aynı işlemi ikinci kez girmeyin.
        </Uyari>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Ameliyat Tarihi">
          <input
            type="date"
            required={!f.gecmis}
            disabled={f.gecmis}
            max={bugunIso()}
            value={f.gecmis ? '' : f.tarih}
            onChange={(e) => set({ tarih: e.target.value })}
            className={`${INPUT} disabled:bg-slate-100 disabled:text-slate-400`}
          />
          <label className="mt-1.5 inline-flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={f.gecmis}
              onChange={(e) => set({ gecmis: e.target.checked })}
              className="w-4 h-4 accent-indigo-600"
            />
            Geçmişte yapıldı, tarihi bilinmiyor
          </label>
        </Field>
        <DoctorSelect
          id="ameliyatDoktor"
          label={f.gecmis ? 'Yapan Hekim (biliniyorsa)' : 'Ameliyatı Yapan'}
          value={f.doktorId}
          onChange={(doktorId) => set({ doktorId })}
          doctors={doctors}
        />
      </div>
      {f.gecmis && (
        <Uyari>
          Geçmiş kayıt olarak girilir: dikiş, kontrol ve üst yapı hatırlatması oluşturmaz, prim yazılmaz.
        </Uyari>
      )}
      {mevcut.length > 0 && (
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-600">
            Hastadaki implantlar (bilgileri kayıtlı, yeniden girmeyin). Söküldüyse işaretleyin.
          </span>
          <div className="rounded-xl border border-slate-200 divide-y divide-slate-100">
            {mevcut.map((i) => {
              const secili = sokulenler.includes(i.dis);
              return (
                <div key={`${i.kayitId}${i.dis}`} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    <b className="text-slate-900">Diş {i.dis}</b>
                    <span className="ml-2 text-slate-700">{implantOzeti(i)}</span>
                    {PROTEZ_DURUMU[i.protez] && <span className="ml-2 text-slate-500">({PROTEZ_DURUMU[i.protez]})</span>}
                  </span>
                  <button
                    type="button"
                    aria-pressed={secili}
                    onClick={() => sokumToggle(i.dis)}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                      secili
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-rose-400'
                    }`}
                  >
                    {secili ? 'Söküldü ✓' : 'Söküldü'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-600">
          {mevcut.length
            ? 'Dişlere dokunun: boş diş yeni implant ekler; turuncu (implantı olan) diş seçilirse aşağıdaki işlemler o implanta girilir'
            : 'İmplant yapılan dişlere dokunun'}
        </span>
        <DisSecici
          secili={implantDisleri}
          onToggle={disToggle}
          kilitli={kilitli}
          seciliMevcut={f.seciliMevcut}
          onMevcutToggle={mevcutToggle}
        />
        {islemsizSecim && (
          <p className="text-sm font-semibold text-amber-700">
            {disSirala(f.seciliMevcut).join(', ')} seçildi: yapılan işlemi aşağıdan seçin (ör. Kapalı Sinüs Lifting).
          </p>
        )}
        <ImplantSatirlari
          satirlar={f.implantlar}
          onChange={(implantlar) => set({ implantlar })}
          onSil={disToggle}
          immediatSecimi
          baslikSecimi={!f.gecmis}
          kullanilan={kullanilan}
          katalog={katalog}
        />
      </div>
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-600">Yapılan diğer işlemler</span>
        <div className="flex flex-wrap gap-1.5">
          {/* Hastada kayıtlı implant varsa söküm yukarıdaki listeden seçilir */}
          {EK_ISLEM_SECENEKLERI.filter((islem) => !(mevcut.length && islem === CERRAHI_ISLEM.sokum && !sokum)).map((islem) => {
            const aktif = f.ekIslemler.some((e) => e.islem === islem);
            return (
              <button
                key={islem}
                type="button"
                aria-pressed={aktif}
                onClick={() => ekToggle(islem)}
                className={`px-2.5 py-1.5 rounded-lg border text-sm font-semibold transition ${
                  aktif ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400'
                }`}
              >
                {islem}
              </button>
            );
          })}
        </div>
        {f.ekIslemler.map((e) => {
          const ekDisler = parseRecordTeeth(e.disNo).map(String);
          const ekYaz = (patch) =>
            set({ ekIslemler: f.ekIslemler.map((x) => (x.islem === e.islem ? { ...x, ...patch } : x)) });
          const disYaz = (disNo) => ekYaz({ disNo });
          // Söküm hastadaki implant listesinden seçilir; diğer işlemlerde implant dişleri tıklanarak seçilir
          const secenekler = e.islem === CERRAHI_ISLEM.sokum ? [] : ekDisAdaylari;
          const disTikla = (dis) =>
            disYaz(
              (ekDisler.includes(dis) ? ekDisler.filter((d) => d !== dis) : [...ekDisler, dis])
                .sort((a, b) => Number(a) - Number(b))
                .join(', ')
            );
          return (
            <div key={e.islem} className="rounded-xl border border-slate-200 p-2.5 space-y-2 text-sm text-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{e.islem}</span>
                {secenekler.length > 0 && (
                  <div role="group" aria-label={`${e.islem} dişleri`} className="flex flex-wrap gap-1">
                    {secenekler.map((dis) => {
                      const secili = ekDisler.includes(dis);
                      return (
                        <button
                          key={dis}
                          type="button"
                          aria-pressed={secili}
                          onClick={() => disTikla(dis)}
                          className={`min-w-[2.75rem] px-2 py-1 rounded-lg border text-sm font-bold tabular-nums transition ${
                            secili
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-slate-300 bg-white text-slate-700 hover:border-indigo-400'
                          }`}
                        >
                          {dis}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <input
                type="text"
                aria-label={`${e.islem} diş numaraları`}
                value={e.disNo}
                onChange={(ev) => disYaz(ev.target.value)}
                placeholder={secenekler.length ? 'Başka diş varsa yazın, örn: 14' : 'Diş no, örn: 36, 37'}
                className={INPUT}
              />
              {!f.gecmis && (
                <EkIslemMiktari ek={e} implantSayisi={f.implantlar.length} birimUcret={birimUcret} onChange={ekYaz} />
              )}
            </div>
          );
        })}
      </div>
      <Field label="Not">
        <input type="text" value={f.not} onChange={(e) => set({ not: e.target.value })} placeholder="Örn: 35 Ncm tork, kapama vidası takıldı" className={INPUT} />
      </Field>
      {!f.gecmis && f.implantlar.some((i) => i.immediat) && (
        <CekimChoice
          id="ameliyatCekimDoktor"
          value={f.cekimDoktorId}
          onChange={(cekimDoktorId) => set({ cekimDoktorId })}
          doctors={doctors}
          compact
        />
      )}
      {!f.gecmis && (
        <DikisChoice
          id="ameliyatDikisDoktor"
          value={f.dikis}
          onChange={(dikis) => set({ dikis })}
          doctors={doctors}
          varsayilanDoktorId={f.doktorId}
          compact
        />
      )}
      {!f.gecmis && f.implantlar.length + f.ekIslemler.length > 0 && (
        <div aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 space-y-1 text-sm text-emerald-950">
          <div>
            <b>Cerrah Primi:</b>{' '}
            {primsizRandevu ? 'Randevu primsiz işaretli, ' : donemPrimsiz ? 'Hekim primsiz dönemde, ' : ozet.prim.length > 0 && `${ozet.prim.map((p) => p.etiket).join(' + ')} = `}
            <b className="tabular-nums">{formatTL(ozet.toplamPrim)}</b>
          </div>
          {ozet.malzeme.length > 0 && (
            <div>
              <b>Malzeme Hasta Bedeli:</b> {ozet.malzeme.map((m) => `${m.etiket}: ${formatTL(m.tutar)}`).join(' · ')}
              {ozet.malzeme.length > 1 && <b className="tabular-nums"> = {formatTL(ozet.toplamMalzeme)}</b>}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function OlcuModal({ item, items, katalog, onClose, onSaved, showToast }) {
  const [ilk] = useState(item.implantlar);
  const [satirlar, setSatirlar] = useState(ilk);
  const kullanilan = useMemo(() => kullanilanOlculer(items), [items]);
  const { saving, error, kaydet } = useKaydet({ showToast, onSaved, onClose });

  const submit = (e) => {
    e.preventDefault();
    // Marka kayıt notuna da yazıldığı için değişen kaydın bütün dişleri birlikte gönderilir
    const degisen = new Set(satirlar.filter((s, i) => s !== ilk[i]).map((s) => s.kayitId));
    if (degisen.size === 0) return onClose();
    return kaydet(() => saveImplantOlculeri(satirlar.filter((s) => degisen.has(s.kayitId))));
  };

  return (
    <Modal
      title={`${item.hasta} — İmplant Ölçüleri`}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={onClose} className={KAPAT}>Vazgeç</button>
          <button type="submit" disabled={saving} className={KAYDET}>{saving ? 'Kaydediliyor...' : 'Kaydet'}</button>
        </>
      }
    >
      <Hata>{error}</Hata>
      <ImplantSatirlari satirlar={satirlar} onChange={setSatirlar} kullanilan={kullanilan} katalog={katalog} />
    </Modal>
  );
}

/**
 * Önceden yapılmış (anamnez) implantlara tarih verme. Seçilen implantlar kayıttan ayrılıp tarihli kayda
 * taşınır (ölçüleriyle); anamnez kalır, takip / görev oluşmaz.
 */
function EskiTarihModal({ item, onClose, onSaved, showToast }) {
  const adaylar = useMemo(() => item.implantlar.filter((i) => i.eski && i.tarihBelirsiz && !i.sokuldu && i.dis), [item]);
  const anahtar = (i) => `${i.kayitId}|${i.dis}`;
  // Ölçüsü girilmiş implantlar başta işaretli gelir
  const [secili, setSecili] = useState(() => new Set(adaylar.filter((i) => i.cap || i.boy || i.lot).map(anahtar)));
  const [tarih, setTarih] = useState('');
  const { saving, error, kaydet } = useKaydet({ showToast, onSaved, onClose });
  const toggle = (k) =>
    setSecili((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const submit = (e) => {
    e.preventDefault();
    const secilenler = adaylar.filter((i) => secili.has(anahtar(i)));
    if (secilenler.length === 0) return showToast?.('En az bir implant seçiniz.', 'error');
    if (!tarih) return showToast?.('Tarih seçiniz.', 'error');
    const kayitlar = new Map();
    secilenler.forEach((i) => kayitlar.set(i.kayitId, [...(kayitlar.get(i.kayitId) || []), i.dis]));
    return kaydet(async () => {
      let res;
      for (const [kayitId, disler] of kayitlar) res = await setEskiImplantTarihi({ kayitId, disler, tarih });
      return kayitlar.size === 1 ? res : { success: true, message: `${secilenler.length} implantın tarihi kaydedildi.` };
    });
  };

  return (
    <Modal
      title={`${item.hasta} — Önceki İmplantlara Tarih`}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={onClose} className={KAPAT}>Vazgeç</button>
          <button type="submit" disabled={saving} className={KAYDET}>{saving ? 'Kaydediliyor...' : 'Kaydet'}</button>
        </>
      }
    >
      <Hata>{error}</Hata>
      <p className="text-sm text-slate-600">
        Tarihini bildiğiniz implantları seçin. Kayıt anamnez olarak kalır; takip, hatırlatma ve prim oluşmaz.
        Seçilmeyenler tarihsiz kalır.
      </p>
      <div className="space-y-1.5">
        {adaylar.map((i) => {
          const k = anahtar(i);
          return (
            <label
              key={k}
              className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2 cursor-pointer ${
                secili.has(k) ? 'border-indigo-300 bg-indigo-50/50' : 'border-slate-200 bg-white'
              }`}
            >
              <input type="checkbox" checked={secili.has(k)} onChange={() => toggle(k)} className="w-4 h-4 accent-indigo-600" />
              <b className="text-slate-900 tabular-nums">{i.dis}</b>
              <span className="text-sm text-slate-600">
                {[i.marka, implantOlcuMetni(i), i.lot && `LOT ${i.lot}`].filter(Boolean).join(' · ') || 'ölçü girilmedi'}
              </span>
            </label>
          );
        })}
      </div>
      <Field label="Tarih">
        <input type="date" value={tarih} max={bugunIso()} onChange={(e) => setTarih(e.target.value)} className={INPUT} required />
      </Field>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Dikiş alımı / kontrol
// ---------------------------------------------------------------------------

function KontrolModal({ item, gorev, doctors, onClose, onSaved, showToast }) {
  const [f, setF] = useState(() => ({
    islem: gorev?.tur === 'dikis' ? CERRAHI_ISLEM.dikisAlma : CERRAHI_ISLEM.kontrol,
    tarih: bugunIso(),
    doktorId: '',
    sonrakiKontrol: '',
    not: '',
  }));
  const { saving, error, kaydet } = useKaydet({ showToast, onSaved, onClose });
  const set = (patch) => setF((s) => ({ ...s, ...patch }));
  const dikis = f.islem === CERRAHI_ISLEM.dikisAlma;
  const iyilesen = item.gorevler.some((g) => g.tur === 'ust_yapi' || g.tur === 'implant');
  // Dikiş alımı kontrol gününü ertelemez; kontrol kaydından sonraki gün bir ay sonradır
  const otomatikGun = dikis ? item.kontrolFilmleri?.siradaki : aralikEkle(f.tarih, '1a');
  const erken = dikis && gorev?.tur === 'dikis' && f.tarih < gunEkle(gorev.kaynak, PANSUMAN_GUN);

  return (
    <Modal
      title={`${item.hasta} — ${dikis ? 'Dikiş Alındı' : 'Kontrol Yapıldı'}`}
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        kaydet(() => saveCerrahiKontrol({ item, ...f, disNo: gorev?.dis || '', not: f.not.trim() }));
      }}
      footer={
        <>
          <button type="button" onClick={onClose} className={KAPAT}>Vazgeç</button>
          <button type="submit" disabled={saving} className={KAYDET}>{saving ? 'Kaydediliyor...' : 'Kaydet'}</button>
        </>
      }
    >
      <Hata>{error}</Hata>
      <ChipGroup
        label="Yapılan İşlem"
        options={[
          { id: CERRAHI_ISLEM.dikisAlma, label: 'Dikiş Alındı' },
          { id: CERRAHI_ISLEM.kontrol, label: 'Kontrol Yapıldı' },
        ]}
        value={f.islem}
        onChange={(islem) => set({ islem })}
      />
      {erken && (
        <Uyari>
          Ameliyatın üstünden {PANSUMAN_GUN} gün geçmediği için bu kayıt pansuman sayılır; dikiş alımı listede kalmaya devam eder.
        </Uyari>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
        <Field label="Tarih">
          <input type="date" required max={bugunIso()} value={f.tarih} onChange={(e) => set({ tarih: e.target.value })} className={INPUT} />
        </Field>
        <DoctorSelect id="cerrahiKontrolDoktor" label="Yapan Hekim" value={f.doktorId} onChange={(doktorId) => set({ doktorId })} doctors={doctors} />
        {iyilesen && (
          <Field
            label="Sonraki Kontrol"
            hint={otomatikGun ? `Boş bırakırsanız: ${formatDateTR(otomatikGun)}` : ''}
          >
            <input type="date" min={f.tarih} value={f.sonrakiKontrol} onChange={(e) => set({ sonrakiKontrol: e.target.value })} className={INPUT} />
          </Field>
        )}
        <Field label="Not">
          <input type="text" value={f.not} onChange={(e) => set({ not: e.target.value })} placeholder="Örn: iyileşme normal" className={INPUT} />
        </Field>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Kayıtlı hastalardan toplu aktarma
// ---------------------------------------------------------------------------

const GOSTER = 100;

function TopluModal({ doctors, cerrahId, onClose, onSaved, showToast }) {
  const [adaylar, setAdaylar] = useState(null);
  const [secili, setSecili] = useState(() => new Set());
  const [arama, setArama] = useState('');
  const [asama, setAsama] = useState('hazir');
  const [doktorId, setDoktorId] = useState(cerrahId);
  const { saving, error, setError, kaydet } = useKaydet({ showToast, onSaved, onClose });

  useEffect(() => {
    let iptal = false;
    getCerrahiAdaylari()
      .then((list) => !iptal && setAdaylar(list))
      .catch((err) => !iptal && setError(err.message || 'Hastalar yüklenemedi.'));
    return () => {
      iptal = true;
    };
  }, [setError]);

  const liste = useMemo(() => {
    const q = key(arama);
    return (adaylar || []).filter((a) => !q || key(a.hasta).includes(q));
  }, [adaylar, arama]);
  const planli = (adaylar || []).filter((a) => a.planlanan);
  const toggle = (id) =>
    setSecili((s) => {
      const yeni = new Set(s);
      if (!yeni.delete(id)) yeni.add(id);
      return yeni;
    });

  return (
    <Modal
      title="Kayıtlı Hastalardan Aktar"
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        kaydet(() => topluCerrahiKartiAc((adaylar || []).filter((a) => secili.has(a.id)), { asama, doktorId }));
      }}
      footer={
        <>
          <button type="button" onClick={onClose} className={KAPAT}>Vazgeç</button>
          <button type="submit" disabled={saving || secili.size === 0} className={KAYDET}>
            {saving ? 'Aktarılıyor...' : `Seçilenleri Aktar (${secili.size})`}
          </button>
        </>
      }
    >
      <Hata>{error}</Hata>
      <ChipGroup
        label="Seçilen hastaların aşaması"
        options={CERRAHI_ASAMALAR.filter((a) => AMELIYAT_ONCESI.includes(a.id))}
        value={asama}
        onChange={setAsama}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <DoctorSelect id="topluDoktor" label="Cerrah" value={doktorId} onChange={setDoktorId} doctors={doctors} />
        <Field label="Hasta Ara">
          <input
            type="text"
            value={arama}
            onChange={(e) => setArama(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            className={INPUT}
          />
        </Field>
      </div>
      {planli.length > 0 && (
        <button
          type="button"
          onClick={() => setSecili((s) => new Set([...s, ...planli.map((a) => a.id)]))}
          className="text-sm font-semibold text-indigo-700 hover:underline"
        >
          Tedavi planında cerrahi olan {planli.length} hastayı seç
        </button>
      )}
      <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-80 overflow-y-auto">
        {!adaylar && !error && <div className="p-4 text-sm text-slate-400">Hastalar yükleniyor...</div>}
        {adaylar && liste.length === 0 && <div className="p-4 text-sm text-slate-400">Hasta bulunamadı.</div>}
        {liste.slice(0, GOSTER).map((a) => (
          <label key={a.id} className="flex items-start gap-2.5 px-3 py-2 cursor-pointer hover:bg-slate-50">
            <input type="checkbox" checked={secili.has(a.id)} onChange={() => toggle(a.id)} className="mt-0.5 w-4 h-4 accent-indigo-600" />
            <span className="min-w-0 text-sm">
              <b className="text-slate-900">{a.hasta}</b>
              {a.telefon && <span className="ml-2 text-slate-500 tabular-nums">{a.telefon}</span>}
              {a.planlanan && <span className="block text-slate-600">Planı: {a.planlanan}</span>}
            </span>
          </label>
        ))}
        {liste.length > GOSTER && (
          <div className="px-3 py-2 text-sm text-slate-500">{liste.length - GOSTER} hasta daha var, arayarak bulun.</div>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Hasta bilgilendirme metni
// ---------------------------------------------------------------------------

const TESLIM_BTN =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-semibold transition disabled:opacity-50';

/** Formun teslim durumu ve teslim düğmeleri. Köprüyle gönderilen form, köprü gönderince kendiliğinden "teslim edildi" olur. */
function TeslimBolumu({ item, ameliyat, metin, tel, kopruBagli, waAcildi = false, onListeYenile, showToast }) {
  const [onay, setOnay] = useState(false);
  const [busy, setBusy] = useState(false);
  const bilgi = ameliyat?.bilgi;
  const sirada = bilgi?.durum === 'sirada';

  // Sıradaki form gönderilince durum kendiliğinden güncellensin
  useEffect(() => {
    if (!sirada) return undefined;
    const t = setInterval(onListeYenile, 15000);
    return () => clearInterval(t);
  }, [sirada, onListeYenile]);

  if (!bilgi) return null;
  const g = bilgiDurumGorunumu(bilgi);
  const teslim = bilgi.durum === 'teslim';
  const yap = async (is) => {
    setBusy(true);
    try {
      const res = await is();
      showToast(res.message, 'success');
      setOnay(false);
      await onListeYenile();
    } catch (err) {
      showToast(err.message || 'İşlem yapılamadı.', 'error');
    } finally {
      setBusy(false);
    }
  };
  const hedef = { item, ameliyatTarihi: ameliyat.tarih };

  return (
    <div className={`rounded-xl border px-3.5 py-2.5 space-y-2 ${g.cls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold">
          {teslim ? '✓ Hastaya teslim edildi: ' : 'Bilgilendirme formu: '}
          {g.metin}
        </span>
        {teslim && bilgi.yontem !== 'otomatik' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => yap(() => cerrahiBilgiTeslimGeriAl(hedef))}
            className="text-xs font-semibold underline disabled:opacity-50"
          >
            Yanlışlıkla işaretlendiyse geri al
          </button>
        )}
        {sirada && !bilgi.gonderiliyor && (
          <button
            type="button"
            disabled={busy}
            onClick={() => yap(() => cancelQueuedWaReminder(bilgi.logId))}
            className="text-xs font-semibold underline disabled:opacity-50"
          >
            Sıradan çıkar
          </button>
        )}
      </div>
      {sirada && (
        <p className="text-xs">
          Köprü mesajı gönderince &quot;teslim edildi&quot; kendiliğinden işaretlenir.
          {!kopruBagli && ' WhatsApp köprüsü şu an çevrimdışı; köprü açılınca gönderilir.'}
        </p>
      )}
      {bilgi.durum === 'hata' && bilgi.hata && <p className="text-xs">{bilgi.hata}</p>}
      {!teslim && !sirada && (
        <div className="flex flex-wrap items-center gap-1.5">
          {tel.valid &&
            (onay ? (
              <>
                <span className="text-sm">
                  Form <b className="tabular-nums">{tel.display || tel.normalized}</b> numarasına WhatsApp ile gönderilsin mi?
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => yap(() => cerrahiBilgiOtomatikGonder({ ...hedef, metin }))}
                  className={`${TESLIM_BTN} border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white`}
                >
                  Evet, gönder
                </button>
                <button type="button" onClick={() => setOnay(false)} className={`${TESLIM_BTN} border-slate-300 bg-white text-slate-700`}>
                  Vazgeç
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setOnay(true)}
                className={`${TESLIM_BTN} border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white`}
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp ile Otomatik Gönder
              </button>
            ))}
          {!onay && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => yap(() => cerrahiBilgiTeslimEt({ ...hedef, yontem: 'elden' }))}
                className={`${TESLIM_BTN} border-slate-300 bg-white hover:bg-slate-50 text-slate-800`}
              >
                <Check className="w-4 h-4" />
                Elden Verildi
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => yap(() => cerrahiBilgiTeslimEt({ ...hedef, yontem: 'whatsapp' }))}
                className={`${TESLIM_BTN} border-slate-300 bg-white hover:bg-slate-50 text-slate-800`}
              >
                <Check className="w-4 h-4" />
                WhatsApp&apos;tan Elle Gönderdim
              </button>
            </>
          )}
        </div>
      )}
      {waAcildi && !teslim && !sirada && (
        <p role="status" className="rounded-lg bg-amber-100 border border-amber-300 px-2.5 py-1.5 text-sm font-semibold text-amber-900">
          WhatsApp açıldı. Mesajı gönderdiyseniz &quot;WhatsApp&apos;tan Elle Gönderdim&quot; butonuna basın; basılmazsa form
          verilmemiş sayılır.
        </p>
      )}
      {!teslim && !sirada && tel.valid && !kopruBagli && !onay && (
        <p className="text-xs">WhatsApp köprüsü şu an çevrimdışı; otomatik gönderim köprü açılınca yapılır.</p>
      )}
    </div>
  );
}

function BilgiModal({ item: acilanItem, tarih: ilkTarih = '', items, klinikAdi, kopruBagli, onClose, onListeYenile, showToast }) {
  // Teslim durumu değişince güncel hali listeden okunur
  const item = items.find((i) => key(i.hasta) === key(acilanItem.hasta)) || acilanItem;
  const metinUret = (t) => cerrahiBilgiMetni({ item, ameliyatTarihi: t, klinik: klinikAdi });
  const [tarih, setTarih] = useState(ilkTarih || item.ameliyatlar[0].tarih);
  const [metin, setMetin] = useState(() => metinUret(ilkTarih || item.ameliyatlar[0].tarih));
  const tel = normalizeTurkishPhoneToE164(item.telefon);
  const ameliyat = item.ameliyatlar.find((a) => a.tarih === tarih);
  const kapali = ['teslim', 'sirada'].includes(ameliyat?.bilgi?.durum);
  // wa.me yalnızca WhatsApp'ı açar; gönderilip gönderilmediği bilinemez, elle işaretlenmesi hatırlatılır
  const [waAcildi, setWaAcildi] = useState('');

  return (
    <Modal
      title={`${item.hasta} — Ameliyat Sonrası Bilgilendirme`}
      onClose={onClose}
      onSubmit={(e) => e.preventDefault()}
      footer={
        <>
          <button type="button" onClick={onClose} className={KAPAT}>Kapat</button>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(metin);
                showToast('Metin kopyalandı.', 'success');
              } catch {
                showToast('Kopyalanamadı; metni seçip elle kopyalayın.', 'error');
              }
            }}
            className={IKINCIL}
          >
            <Copy className="w-4 h-4" />
            Kopyala
          </button>
          {kapali ? null : tel.valid ? (
            <a
              href={buildWaMeUrl(tel.normalized, metin)}
              onClick={() => setWaAcildi(tarih)}
              target="_blank"
              rel="noopener noreferrer"
              title="WhatsApp'ı hazır metinle açar; gönder tuşuna siz basarsınız"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp
            </a>
          ) : (
            <span title={tel.reason} className="self-center text-sm text-slate-500">Telefon yok</span>
          )}
          <button
            type="button"
            onClick={() => {
              if (!printCerrahiBilgi({ metin, hasta: item.hasta, klinik: klinikAdi, tarihLabel: formatDateTR(tarih) })) {
                showToast('Yazdırma penceresi açılamadı. Açılır pencere iznini kontrol edin.', 'error');
              }
            }}
            className={`${KAYDET} inline-flex items-center gap-1.5`}
          >
            <Printer className="w-4 h-4" />
            Yazdır
          </button>
        </>
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-slate-600">Metin bu hastanın ameliyatına göre hazırlandı. Vermeden önce okuyun, gerekirse düzeltin.</p>
        {item.ameliyatlar.length > 1 && (
          <Field label="Ameliyat">
            <select
              value={tarih}
              onChange={(e) => {
                setTarih(e.target.value);
                setMetin(metinUret(e.target.value));
              }}
              className={INPUT}
            >
              {item.ameliyatlar.map((a) => (
                <option key={a.tarih} value={a.tarih}>{formatDateTR(a.tarih)}</option>
              ))}
            </select>
          </Field>
        )}
      </div>
      <TeslimBolumu
        key={tarih}
        waAcildi={waAcildi === tarih}
        item={item}
        ameliyat={ameliyat}
        metin={metin}
        tel={tel}
        kopruBagli={kopruBagli}
        onListeYenile={onListeYenile}
        showToast={showToast}
      />
      <textarea
        aria-label="Bilgilendirme metni"
        value={metin}
        onChange={(e) => setMetin(e.target.value)}
        rows={18}
        className={`${INPUT} leading-relaxed`}
      />
    </Modal>
  );
}

const PENCERELER = {
  kart: KartModal,
  ameliyat: AmeliyatModal,
  olcu: OlcuModal,
  eskiTarih: EskiTarihModal,
  kontrol: KontrolModal,
  toplu: TopluModal,
  bilgi: BilgiModal,
};

/** acik: { tur, item, gorev, randevu, hasta, tarih } · Pencere her açılışta yeniden kurulur, arka plan yenilemesi yazılanları silmez. */
export default function CerrahiModals({ acik, cerrahiData, ...props }) {
  const Pencere = PENCERELER[acik?.tur];
  if (!Pencere) return null;
  const { tur, ...hedef } = acik;
  return (
    <TarifeContext.Provider value={props.tarife || null}>
    <Pencere
      key={`${tur}${hedef.item?.hasta || ''}`}
      {...hedef}
      items={cerrahiData?.items || []}
      katalog={cerrahiData?.implantKatalog || SABIT_KATALOG_LISTESI}
      cerrahId={cerrahiData?.cerrahId || ''}
      klinikAdi={cerrahiData?.klinikAdi}
      kopruBagli={Boolean(cerrahiData?.kopruBagli)}
      {...props}
    />
    </TarifeContext.Provider>
  );
}
