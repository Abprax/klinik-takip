import { useEffect, useState } from 'react';
import { saveOrtoSeans } from '../lib/api';
import { PAYMENT_METHODS } from '../lib/constants';
import {
  aralikEkle,
  ORTO_ARALIKLAR,
  ORTO_CENELER,
  ORTO_ISLEM,
  ORTO_PEKISTIRME_ISLEMDEN,
  ORTO_TAKILI,
  ortoCeneLabel,
  ortoCevapDonemleri,
  ortoEksikYama,
  ortoPekistirmeLabel,
  ortoVarsayilanIslem,
  ortoTurLabel,
  varsayilanAralik,
} from '../lib/orto';
import { acikCene, CENELER, donemTurLabel, pekistirmeDonemi, seansNotuBirlestir, telDonemi } from '../lib/ortoDonem';
import { formatDateTR, formatTL, toIsoDateLocal } from '../lib/utils';
import { ChipGroup, Field, ORTO_INPUT, OrtoModal } from './OrtoShared';
import { IslemSaglikUyarisi } from './SaglikUyari';

const ISLEMLER = [
  { id: ORTO_ISLEM.kontrol, label: 'Kontrol' },
  { id: ORTO_ISLEM.metal, label: 'Metal Tel Takıldı' },
  { id: ORTO_ISLEM.estetik, label: 'Estetik Tel Takıldı' },
  { id: ORTO_ISLEM.plakOlcu, label: 'Şeffaf Plak — Ölçü' },
  { id: ORTO_ISLEM.plak, label: 'Şeffaf Plak — Teslim' },
  { id: ORTO_ISLEM.tamir, label: 'Braket / Tel Tamiri' },
  { id: ORTO_ISLEM.sokum, label: 'Tel Söküldü' },
  { id: ORTO_ISLEM.pekistirme, label: 'Diğer Pekiştirme Apareyi', pek: true },
  { id: ORTO_ISLEM.essixOlcu, label: 'Essix Plak — Ölçü', pek: true },
  { id: ORTO_ISLEM.essixTeslim, label: 'Essix Plak — Teslim', pek: true },
  { id: ORTO_ISLEM.sabitTel, label: 'Lingual Retainer', pek: true },
  { id: ORTO_ISLEM.muayene, label: 'Muayene' },
];

function varsayilanIslem(item, randevu) {
  if (randevu && ISLEMLER.some((i) => i.id === randevu.islem)) return randevu.islem;
  return ortoVarsayilanIslem(item);
}

const DONUS_TURU = { [ORTO_ISLEM.metal]: 'metal', [ORTO_ISLEM.estetik]: 'estetik', [ORTO_ISLEM.plak]: 'plak' };
const tekCene = (cene) => cene === 'ust' || cene === 'alt';
// Pekiştirme işleminde çene tedavi çenesinden doldurulmaz (çoğu hastada "Üst + Alt"); tek çeneli
// tedavide o çene, aksi halde boş gelir ve seçilmesi istenir.
const varsayilanCene = (item, islem) => {
  if (ORTO_PEKISTIRME_ISLEMDEN[islem]) return tekCene(item.cene) ? item.cene : '';
  if (islem === ORTO_ISLEM.plakOlcu || islem === ORTO_ISLEM.plak) {
    const bekleyen = (item.plakBekleyenler || []).filter((b) => b.tur === 'plak').map((b) => b.cene);
    if (bekleyen.length) return bekleyen.length === 2 ? 'cift' : bekleyen[0];
    return acikCene(item, (d) => d.tur === 'plak') || (tekCene(item.cene) ? item.cene : '');
  }
  // Söküm yalnızca telli çeneye; kontrol süren tedavinin çenesine yazılır (bir çene tel, diğeri plak olabilir)
  if (islem === ORTO_ISLEM.sokum) return acikCene(item, (d) => telDonemi(d.tur)) || item.cene || '';
  if (islem === ORTO_ISLEM.kontrol) return acikCene(item) || item.cene || '';
  return item.cene || '';
};

const yarinIso = (iso) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return toIsoDateLocal(d);
};

/** Orto günü için tek pencere: yapılan işlem + alınan taksit + sonraki kontrol. */
export default function OrtoSeansModal({ item, randevu = null, donemHazir = false, onClose, onSaved, showToast }) {
  const [f, setF] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    if (!item) {
      setF(null);
      return;
    }
    const bugunIso = toIsoDateLocal(new Date());
    const islem = varsayilanIslem(item, randevu);
    setF({
      tarih: randevu?.tarih && randevu.tarih < bugunIso ? randevu.tarih : bugunIso,
      islem,
      cene: varsayilanCene(item, islem),
      sonraki: null, // null = aralığa göre otomatik
      pekistirmeyeAl: null, // null = çeneye göre otomatik
      odeme: '',
      odemeYontemi: 'Nakit',
      odemeTarihi: bugunIso,
      not: '',
      sonrakiNot: '',
      eksik: { ust: '', alt: '', baslangic: '' }, // kartta bilinmeyip şimdi öğrenilenler
      donem: {}, // çene → { plakNo } (yalnızca değiştirilenler)
    });
    // Yalnızca pencere açılırken doldurulur; arka plan yenilemesi yazılanları silmemeli.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, randevu?.id]);

  if (!item || !f) return null;

  const sonrakiPlan = (item.kontroller || []).find((k) => k.durum === 'geldi')?.sonraki || '';
  const set = (patch) => setF((s) => ({ ...s, ...patch }));
  const islemSec = (islem) => set({ islem, pekistirmeyeAl: null, cene: varsayilanCene(item, islem) });
  const bugun = toIsoDateLocal(new Date());
  // Muayene ve tamir kontrol takvimini değiştirmez
  const kontrolSayilir = f.islem !== ORTO_ISLEM.muayene && f.islem !== ORTO_ISLEM.tamir;
  const sokum = f.islem === ORTO_ISLEM.sokum;
  // Tek çene sökülüp diğer çenede tel duruyorsa hasta aktif kalır; o çene ayrıca pekiştirmeye girer.
  const seciliCeneler = tekCene(f.cene) ? [f.cene] : ['ust', 'alt'];
  // Kartta bilinmeyenler sorulur. Takma işleminde tedavi ve çene işlemin kendisinden gelir; muayenede sorulmaz.
  const eksikler = item.eksikler || [];
  const eksikSorulur = eksikler.length > 0 && !DONUS_TURU[f.islem] && f.islem !== ORTO_ISLEM.muayene;
  const takiliSorulur = eksikler.includes('tedavi') || eksikler.includes('cene');
  const eksikBilgi = eksikSorulur ? f.eksik : {};
  const kartYamasi = ortoEksikYama(item, eksikBilgi, { islem: f.islem, tarih: f.tarih });
  const eksikSet = (patch) => {
    const eksik = { ...f.eksik, ...patch };
    // Kontrol ve söküm, takılı tedavinin çenesine yazılır
    const yama = ortoEksikYama(item, eksik, { islem: f.islem, tarih: f.tarih });
    const ceneye = f.islem === ORTO_ISLEM.kontrol || f.islem === ORTO_ISLEM.sokum;
    set({ eksik, ...(ceneye && yama.cene ? { cene: yama.cene } : {}) });
  };
  const ogrenilen = ortoCevapDonemleri(eksikBilgi);
  const suren = ogrenilen.length ? ogrenilen : (item.donemler || []).filter((d) => d.acik && !pekistirmeDonemi(d.tur));
  // Bu işlemle biten tedaviler: söküm teli, Essix teslimi çenedeki tedaviyi, sabit tel plak tedavisini bitirir
  const biten = suren.filter(
    (d) =>
      seciliCeneler.includes(d.cene) &&
      (sokum
        ? telDonemi(d.tur)
        : f.cene && (f.islem === ORTO_ISLEM.essixTeslim || (f.islem === ORTO_ISLEM.sabitTel && d.tur === 'plak')))
  );
  const kalanlar = suren.filter((d) => !biten.includes(d));
  const digerleriBitti = kalanlar.length === 0;
  const bitirebilir = sokum || ((kartYamasi.asama || item.asama) === 'aktif' && biten.length > 0);
  const pekistirmeyeGec = bitirebilir && (f.pekistirmeyeAl ?? digerleriBitti);
  // Kontrolde plak numarası ilerletilebilen dönemler
  const ilerleyen =
    donemHazir && f.islem === ORTO_ISLEM.kontrol && !takiliSorulur
      ? suren.filter((d) => seciliCeneler.includes(d.cene) && d.tur === 'plak')
      : [];
  const donemSet = (d, patch) => set({ donem: { ...f.donem, [d.key]: { ...f.donem[d.key], ...patch } } });
  // Pekiştirmedeki çeneye yeniden tel / plak takılıyorsa hasta aktif tedaviye döner
  const donusTuru =
    DONUS_TURU[f.islem] && ['pekistirme', 'bitti'].includes(item.asama) && !suren.some((d) => seciliCeneler.includes(d.cene))
      ? DONUS_TURU[f.islem]
      : '';
  const plakOlcu = f.islem === ORTO_ISLEM.plakOlcu;
  const pekistirmeDurumu = ORTO_PEKISTIRME_ISLEMDEN[f.islem] || '';
  // Plak ölçüsünden sonra teslim ertesi hafta; teslimde pekiştirmedeki hasta 3 aya geçer.
  // Lingual retainer kartın aralığını korur (ör. diğer çenede aktif tel varken 1 ay).
  const kartAraligi = kartYamasi.kontrolAraligi || item.kontrolAraligi;
  let aralik = kartAraligi;
  if (pekistirmeyeGec) aralik = '3a';
  else if (f.islem === ORTO_ISLEM.essixOlcu || plakOlcu) aralik = '1h';
  else if (donusTuru) aralik = varsayilanAralik(donusTuru);
  else if (f.islem === ORTO_ISLEM.essixTeslim && item.asama === 'pekistirme') aralik = '3a';
  const sonraki = f.sonraki ?? aralikEkle(f.tarih, aralik);
  // Kartın aralığından farklı otomatik tarih açıkça gönderilir; aksi halde kart aralığına göre hesaplanırdı
  const gonderilecekSonraki =
    f.sonraki || (!pekistirmeyeGec && aralik !== kartAraligi ? sonraki : '');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if ((pekistirmeDurumu || plakOlcu || donusTuru) && !f.cene) {
      setError('İşlemin hangi çeneye yapıldığını seçin.');
      return;
    }
    const odeme = Number(f.odeme) || 0;
    if (odeme > 0 && !(item.anlasilan > 0)) {
      const ok = window.confirm(
        'Bu hasta için anlaşılan orto ücreti girilmemiş. Ödeme borçtan düşülemez ve hekim payı toplamı 0 görünür.\n\nYine de kaydedilsin mi?'
      );
      if (!ok) return;
    } else if (odeme > 0 && odeme > item.kalan) {
      const ok = window.confirm(
        `Ödeme (${formatTL(odeme)}) kalan orto borcundan (${formatTL(item.kalan)}) fazla.\n\nYine de kaydedilsin mi?`
      );
      if (!ok) return;
    }
    setSaving(true);
    try {
      const res = await saveOrtoSeans({
        item,
        eksikBilgi,
        randevu,
        tarih: f.tarih,
        islem: f.islem,
        cene: f.cene,
        not: seansNotuBirlestir(f.not, f.sonrakiNot),
        // Tür ve tarih kayıttan geldiği gibi kalır, yalnızca plak numarası ilerler
        donemler: ilerleyen.filter((d) => f.donem[d.key]).map((d) => ({ ...d, ...f.donem[d.key], bitis: d.bitisElle || '' })),
        kontrolSayilir,
        sonrakiKontrol: gonderilecekSonraki,
        pekistirmeyeAl: pekistirmeyeGec,
        aktifeDonTuru: donemHazir ? donusTuru : '',
        odeme: f.odeme,
        odemeYontemi: f.odemeYontemi,
        odemeTarihi: f.odemeTarihi,
      });
      showToast(res.message, 'success');
      onSaved();
      onClose();
    } catch (err) {
      const mesaj = err.message || 'Seans kaydedilemedi.';
      if (err.kismi) {
        // İşlem kaydı oluştu: pencere açık kalırsa ikinci "Kaydet" mükerrer kayıt yaratır
        showToast(mesaj, 'error');
        onSaved();
        onClose();
      } else {
        setError(mesaj);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <OrtoModal
      title={`${item.hasta} — Orto Seansı`}
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-xl transition disabled:opacity-50"
          >
            {saving ? 'Kaydediliyor...' : 'Seansı Kaydet'}
          </button>
        </>
      }
    >
      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}
      {sonrakiPlan && (
        <p className="rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-sm text-violet-900">
          <b>Geçen seanstan not:</b> {sonrakiPlan}
        </p>
      )}
      <IslemSaglikUyarisi hasta={item.hasta} islem="Ortodonti" />
      <ChipGroup label="Yapılan İşlem · Kontrol ve Aktif Tedavi" options={ISLEMLER.filter((i) => !i.pek)} value={f.islem} onChange={islemSec} />
      <ChipGroup label="Yapılan İşlem · Pekiştirme (Retainer)" options={ISLEMLER.filter((i) => i.pek)} value={f.islem} onChange={islemSec} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Tarih">
          <input type="date" required max={bugun} value={f.tarih} onChange={(e) => set({ tarih: e.target.value })} className={ORTO_INPUT} />
        </Field>
        <ChipGroup
          label={pekistirmeDurumu || plakOlcu || donusTuru ? 'Çene *' : 'Çene'}
          options={ORTO_CENELER}
          value={f.cene}
          allowEmpty
          onChange={(cene) => set({ cene, pekistirmeyeAl: null })}
        />
      </div>

      {eksikSorulur && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2.5">
          <p className="text-sm text-amber-900">
            <b>Kartta eksik bilgi var.</b> Bildiğinizi işaretleyin, bilmediğinizi boş bırakın; bir sonraki seansta yine sorulur.
            {eksikler.includes('cene') && ` Kayıtta ${ortoTurLabel(item.tedaviTuru)} yazıyor ama çenesi yazmıyor.`}
          </p>
          {takiliSorulur && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ChipGroup label="Üst çenede takılı olan" options={ORTO_TAKILI} value={f.eksik.ust} allowEmpty onChange={(ust) => eksikSet({ ust })} />
              <ChipGroup label="Alt çenede takılı olan" options={ORTO_TAKILI} value={f.eksik.alt} allowEmpty onChange={(alt) => eksikSet({ alt })} />
            </div>
          )}
          {eksikler.includes('baslangic') && (
            <div className="sm:w-1/2">
              <Field label="Tedavi ne zaman başladı?" hint="Yaklaşık olabilir">
                <input type="date" max={f.tarih} value={f.eksik.baslangic} onChange={(e) => eksikSet({ baslangic: e.target.value })} className={ORTO_INPUT} />
              </Field>
            </div>
          )}
        </div>
      )}

      {plakOlcu && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
          Kaydedince hasta &quot;Plak Teslimi Bekliyor&quot; olur; &quot;Şeffaf Plak — Teslim&quot; işlenince listeden çıkar.
        </p>
      )}
      {donusTuru && donemHazir && (
        <p className="rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-900">
          Kaydedince hasta pekiştirmeden aktif tedaviye döner.
        </p>
      )}
      {pekistirmeDurumu &&
        (f.cene ? (
          <p className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-900">
            Kaydedince {f.cene === 'cift' ? 'üst ve alt çenenin' : `${ortoCeneLabel(f.cene).toLocaleLowerCase('tr-TR')}nin`}{' '}
            pekiştirme durumu &quot;{ortoPekistirmeLabel(pekistirmeDurumu)}&quot; olur.
          </p>
        ) : (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
            İşlemin hangi çeneye yapıldığını seçin (zorunlu).
          </p>
        ))}

      {bitirebilir && (
        <div className="space-y-1">
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={pekistirmeyeGec}
              onChange={(e) => set({ pekistirmeyeAl: e.target.checked })}
              className="w-4 h-4 accent-violet-600"
            />
            Tedavi bitti, hastayı Pekiştirme aşamasına al (3 ayda bir kontrol)
          </label>
          {!digerleriBitti && (
            <p className="text-xs text-slate-500">
              {kalanlar.map((d) => `${ortoCeneLabel(d.cene)} (${donemTurLabel(d.tur)})`).join(', ')} tedavisi sürüyor; hasta
              aktif kalır, biten çene pekiştirmeye geçer.
            </p>
          )}
        </div>
      )}

      {ilerleyen.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ilerleyen.map((d) => {
            const v = { ...d, ...f.donem[d.key] };
            const baslik = `${CENELER.find((c) => c.id === d.cene).label} Çene · ${donemTurLabel(d.tur)}`;
            return (
              <Field key={d.key} label={`${baslik}: kaçıncı plak`} hint={d.plakToplam ? `Toplam ${d.plakToplam} plak` : ''}>
                <input type="number" min={1} max={d.plakToplam || 200} value={v.plakNo ?? ''} onChange={(e) => donemSet(d, { plakNo: e.target.value })} className={ORTO_INPUT} />
              </Field>
            );
          })}
        </div>
      )}

      {kontrolSayilir && (
        <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3 space-y-2">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-44">
              <Field label="Sonraki Kontrol">
                <input type="date" required min={f.tarih ? yarinIso(f.tarih) : undefined} value={sonraki} onChange={(e) => set({ sonraki: e.target.value || null })} className={ORTO_INPUT} />
              </Field>
            </div>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {ORTO_ARALIKLAR.slice(0, 8).map((a) => {
                const hedef = aralikEkle(f.tarih, a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => set({ sonraki: a.id === aralik ? null : hedef })}
                    className={`px-2 py-1 rounded-lg border text-xs font-semibold transition ${
                      hedef === sonraki
                        ? 'border-violet-600 bg-violet-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-violet-400'
                    }`}
                  >
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-start">
        <Field
          label="Alınan Orto Ödemesi (₺)"
          hint={item.anlasilan > 0 ? `Kalan orto borcu: ${formatTL(item.kalan)}` : 'Anlaşılan ücret girilmemiş'}
        >
          <input type="number" min={0} step="any" value={f.odeme} onChange={(e) => set({ odeme: e.target.value })} placeholder="Ödeme yoksa boş bırakın" className={ORTO_INPUT} />
        </Field>
        <Field label="Ödeme Yöntemi">
          <select value={f.odemeYontemi} onChange={(e) => set({ odemeYontemi: e.target.value })} className={ORTO_INPUT}>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </Field>
        <Field label="Ödeme Tarihi" hint="Paranın alındığı gün">
          <input type="date" max={bugun} value={f.odemeTarihi} onChange={(e) => set({ odemeTarihi: e.target.value })} className={ORTO_INPUT} />
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Bu Seansta Yapılan">
          <input type="text" value={f.not} onChange={(e) => set({ not: e.target.value })} placeholder="Örn: 16 NiTi tel takıldı, lastik verildi" className={ORTO_INPUT} />
        </Field>
        <Field label="Sonraki Seansta Yapılacak">
          <input type="text" value={f.sonrakiNot} onChange={(e) => set({ sonrakiNot: e.target.value })} placeholder="Örn: Alt tel değişecek" className={ORTO_INPUT} />
        </Field>
      </div>

      {item.sonKontrol && (
        <p className="text-xs text-slate-500">Önceki kontrol: {formatDateTR(item.sonKontrol)}</p>
      )}
    </OrtoModal>
  );
}
