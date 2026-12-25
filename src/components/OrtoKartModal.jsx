import { useEffect, useMemo, useState } from 'react';
import { saveOrtoKart } from '../lib/api';
import {
  isOrtoKategori,
  ORTO_ARALIKLAR,
  ORTO_ASAMALAR,
  ORTO_PEKISTIRME_TURLERI,
  ORTO_TURLER,
  ORTO_VARSAYILAN_PRIM,
  ortoTurLabel,
  varsayilanAralik,
} from '../lib/orto';
import { formatTL, toIsoDateLocal } from '../lib/utils';
import { acikCene } from '../lib/ortoDonem';
import AutocompleteInput from './AutocompleteInput';
import DoctorSelect from './DoctorSelect';
import { ChipGroup, Field, ORTO_INPUT, OrtoModal } from './OrtoShared';
import PhoneInput from './PhoneInput';

/** Karttaki tek tür + çene alanından ya da planlanan dönemlerden çene başına tür */
function ceneTurleri(item) {
  // Braket kaydında çene yazmıyorsa hangi çene olduğu seçilmelidir; ikisi birden dolu gelmez
  if (item?.eksikler?.includes('cene')) return { turUst: '', turAlt: '' };
  const plan = item?.planliDonemler || [];
  const tur = (c) =>
    plan.length
      ? plan.find((d) => d.cene === c)?.tur || ''
      : item?.tedaviTuru && (item.cene === c || item.cene === 'cift' || !item.cene)
      ? item.tedaviTuru
      : '';
  return { turUst: tur('ust'), turAlt: tur('alt') };
}

function formFromItem(item, hasta, doctors, defaultPrimYuzde = ORTO_VARSAYILAN_PRIM) {
  const ortodontist = doctors.find((d) => d.aktif !== false && isOrtoKategori(d.uzmanlik))?.id || '';
  return {
    id: item?.otomatik ? '' : item?.id || '',
    hasta: item?.hasta || hasta || '',
    telefon: '',
    doktorId: item ? item.doktorId : ortodontist,
    asama: item?.asamaBelirsiz ? '' : item?.asama || 'aktif',
    ...ceneTurleri(item),
    // Geçerli (kayıtlardan türetilmiş) durum gösterilir; değiştirilirse bugünün tarihiyle elle düzeltme olur.
    pekistirmeUst: item?.pekistirmeUst || '',
    pekistirmeAlt: item?.pekistirmeAlt || '',
    pekistirmeBaslangic: item?.pekistirmeBaslangic || '',
    baslangicTarihi: item?.baslangicTarihi || '',
    sonKontrol: item ? item.kartSonKontrol ?? '' : '',
    sonrakiKontrol: item?.elleSonraki ? item.sonrakiKontrol : '',
    kontrolAraligi: item?.kontrolAraligi || '1a',
    primYuzde: item?.primYuzde ?? defaultPrimYuzde,
    anlasilan: item?.anlasilan ? String(item.anlasilan) : '',
    oncekiOdenen: '',
    not: item?.not || '',
  };
}

/** Orto kartı açma / düzenleme. Yeni kartta "Kaydet ve Sıradaki" ile dosyalar peş peşe girilir. */
export default function OrtoKartModal({
  open,
  item = null,
  hasta = '',
  ortoItems = [],
  patients = [],
  doctors = [],
  defaultPrimYuzde = ORTO_VARSAYILAN_PRIM,
  onClose,
  onSaved,
  showToast,
}) {
  const [f, setF] = useState(() => formFromItem(null, '', []));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [girilen, setGirilen] = useState(0);

  useEffect(() => {
    if (!open) return;
    setF(formFromItem(item, hasta, doctors, defaultPrimYuzde));
    setError('');
    setGirilen(0);
    // Yalnızca pencere açılırken doldurulur; arka plan yenilemesi yazılanları silmemeli.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const kayitliHasta = useMemo(() => {
    const key = f.hasta.trim().toLocaleLowerCase('tr-TR');
    return Boolean(key) && patients.some((p) => p.toLocaleLowerCase('tr-TR') === key);
  }, [f.hasta, patients]);
  const zatenKartli = useMemo(() => {
    const key = f.hasta.trim().toLocaleLowerCase('tr-TR');
    return !f.id && Boolean(key) && ortoItems.some((i) => i.hasta.toLocaleLowerCase('tr-TR') === key);
  }, [f.hasta, f.id, ortoItems]);

  if (!open) return null;

  const isNew = !f.id;
  const bugun = toIsoDateLocal(new Date());
  const set = (patch) => setF((s) => ({ ...s, ...patch }));
  // Tedavi başladıysa dönemler hasta panelindeki çene kartlarından düzenlenir; burada ikinci bir kaynak olmasın.
  const ceneEksik = Boolean(item?.eksikler?.includes('cene'));
  const donemVar = (item?.donemler || []).length > 0 && !ceneEksik;
  const tedaviTuru = donemVar ? item.tedaviTuru : f.turUst || f.turAlt;
  const secilenCene = f.turUst && f.turAlt ? 'cift' : f.turUst ? 'ust' : f.turAlt ? 'alt' : '';
  const cene = donemVar ? item.cene || acikCene(item) : secilenCene;
  const turSec = (patch) => {
    const y = { ...f, ...patch };
    set({ ...patch, kontrolAraligi: varsayilanAralik(y.turUst || y.turAlt, f.asama) });
  };
  const ortodontistVar = doctors.some((d) => isOrtoKategori(d.uzmanlik));
  const kalan = (Number(f.anlasilan) || 0) - ((item?.odenen || 0) + (isNew ? Number(f.oncekiOdenen) || 0 : 0));

  const submit = async (siradaki) => {
    setError('');
    if (!f.hasta.trim()) return setError('Hasta adını yazınız.');
    if (zatenKartli) return setError('Bu hastanın zaten bir orto kartı var.');
    if (!f.asama) return setError('Hastanın aşamasını seçin.');
    if (Number(f.oncekiOdenen) > 0 && !f.baslangicTarihi) {
      return setError('Önceden ödenen tutar için tedavinin başlangıç tarihini girin (yaklaşık olabilir).');
    }
    const sonrakiDegisti = f.sonrakiKontrol !== (item?.elleSonraki ? item.sonrakiKontrol : '');
    if (sonrakiDegisti && f.sonrakiKontrol) {
      if (f.sonrakiKontrol < bugun) return setError('Sonraki kontrol geçmiş bir tarih olamaz.');
      const sonGelis = [f.sonKontrol, item?.sonKontrol || ''].sort().pop();
      if (sonGelis && f.sonrakiKontrol <= sonGelis) return setError('Sonraki kontrol, son kontrolden sonra olmalıdır.');
    }
    // Pekiştirme durumu elle değiştirildiyse bugünün tarihi yazılır: işlem kayıtlarından daha yeni olduğu sürece geçerlidir.
    const pekistirmeTarihi = (alan, tarihAlani) =>
      f[alan] !== (item?.[alan] || '') ? bugun : item?.[tarihAlani] || '';
    setSaving(true);
    try {
      const res = await saveOrtoKart({
        ...f,
        hastaId: item?.hastaId || '',
        tedaviTuru,
        cene,
        ceneTurleri: donemVar ? null : { ust: f.turUst, alt: f.turAlt },
        hasta: f.hasta.trim(),
        sonrakiKontrolBaz: sonrakiDegisti ? item?.sonKontrol || '' : item?.sonrakiKontrolBaz || '',
        pekistirmeUstTarih: pekistirmeTarihi('pekistirmeUst', 'pekistirmeUstTarih'),
        pekistirmeAltTarih: pekistirmeTarihi('pekistirmeAlt', 'pekistirmeAltTarih'),
        pekistirmeBaslangic: f.asama === 'pekistirme' ? f.pekistirmeBaslangic || bugun : '',
        anlasilan: !isNew && f.anlasilan === '' && item.anlasilan ? 0 : f.anlasilan,
      });
      showToast(res.message, 'success');
      if (siradaki) {
        // Sıradaki dosya: önceki hastanın tedavi bilgisi yanlışlıkla taşınmasın, yalnızca hekim kalır
        setGirilen((n) => n + 1);
        setF({ ...formFromItem(null, '', doctors, defaultPrimYuzde), doktorId: f.doktorId });
        onSaved({ keepOpen: true });
      } else {
        onSaved({ keepOpen: false });
      }
    } catch (err) {
      if (err.kismi) {
        // Kart oluştu, ücret / telefon yazılamadı: pencere açık kalırsa tekrar kayıt "zaten kart var" olur
        showToast(err.message, 'error');
        onSaved({ keepOpen: false });
      } else {
        setError(err.message || 'Orto kartı kaydedilemedi.');
        onSaved({ keepOpen: true });
      }
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  return (
    <OrtoModal
      title={isNew ? `Orto Kartı Aç${girilen ? ` (${girilen} hasta girildi)` : ''}` : `${f.hasta} — Orto Kartı`}
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            {girilen ? 'Kapat' : 'Vazgeç'}
          </button>
          {isNew && !hasta && (
            <button
              type="button"
              disabled={saving}
              onClick={() => submit(true)}
              className="px-4 py-2 text-sm font-semibold text-violet-800 bg-violet-50 hover:bg-violet-100 border border-violet-300 rounded-xl transition disabled:opacity-50"
            >
              Kaydet ve Sıradaki
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-xl transition disabled:opacity-50"
          >
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </>
      }
    >
      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}
      {!ortodontistVar && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-sm text-amber-900">
          Doktor listesinde uzmanlığı &quot;Ortodonti&quot; olan hekim yok. Önce Doktor Takip ekranından ortodontisti
          ekleyin; sonra burada kendiliğinden seçili gelir.
        </div>
      )}

      {isNew && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Hasta Adı Soyadı *">
            <AutocompleteInput
              value={f.hasta}
              onChange={(v) => set({ hasta: v })}
              options={patients}
              disabled={Boolean(hasta)}
              placeholder="Listede yoksa yeni hasta olarak açılır"
              className={ORTO_INPUT}
            />
          </Field>
          <Field
            label="Telefon"
            hint={kayitliHasta ? 'Kayıtlı hasta. Boş bırakırsanız mevcut telefonu korunur.' : ''}
          >
            <PhoneInput value={f.telefon} onChange={(v) => set({ telefon: v })} className={ORTO_INPUT} />
          </Field>
        </div>
      )}

      {item?.asamaBelirsiz && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
          Hastanın aşaması kayıtlardan anlaşılamadı; aşağıdan seçin.
        </p>
      )}
      <ChipGroup
        label="Aşama"
        options={ORTO_ASAMALAR}
        value={f.asama}
        onChange={(asama) =>
          set({
            asama,
            ...(asama === 'pekistirme' || f.asama === 'pekistirme'
              ? { kontrolAraligi: varsayilanAralik(tedaviTuru, asama) }
              : {}),
          })
        }
      />

      {donemVar ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
          <b>{item.tedaviOzet || 'Tedavi dönemleri'}</b> · Tür ve tarih hasta kartındaki ortodonti panelinden düzenlenir.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ceneEksik && (
            <p className="sm:col-span-2 text-sm text-amber-900">
              Kayıtta {ortoTurLabel(item.tedaviTuru)} takıldığı yazıyor ama çenesi yazmıyor. Takılı olan çeneyi seçin.
            </p>
          )}
          <ChipGroup label="Üst Çene Tedavisi" options={ORTO_TURLER} value={f.turUst} allowEmpty onChange={(turUst) => turSec({ turUst })} />
          <ChipGroup label="Alt Çene Tedavisi" options={ORTO_TURLER} value={f.turAlt} allowEmpty onChange={(turAlt) => turSec({ turAlt })} />
        </div>
      )}

      {/* Her aşamada açık: bir çene aktif tedavideyken diğeri pekiştirmede olabilir */}
      <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
        <span className="block text-xs font-bold text-slate-700">Pekiştirme (Üst / Alt — isteğe bağlı)</span>
        <ChipGroup
          label="Üst Çene"
          options={ORTO_PEKISTIRME_TURLERI}
          value={f.pekistirmeUst}
          allowEmpty
          onChange={(pekistirmeUst) => set({ pekistirmeUst })}
        />
        <ChipGroup
          label="Alt Çene"
          options={ORTO_PEKISTIRME_TURLERI}
          value={f.pekistirmeAlt}
          allowEmpty
          onChange={(pekistirmeAlt) => set({ pekistirmeAlt })}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-start">
        <Field label="Tedavi Başlangıcı">
          <input type="date" max={bugun} value={f.baslangicTarihi} onChange={(e) => set({ baslangicTarihi: e.target.value })} className={ORTO_INPUT} />
        </Field>
        <Field label="Son Kontrol" hint={isNew ? 'Dosyadaki son geliş' : 'Elle girilen; işlenen seanslar ayrıca sayılır'}>
          <input type="date" max={bugun} value={f.sonKontrol} onChange={(e) => set({ sonKontrol: e.target.value })} className={ORTO_INPUT} />
        </Field>
        <Field label="Kontrol Aralığı">
          <select value={f.kontrolAraligi} onChange={(e) => set({ kontrolAraligi: e.target.value })} className={ORTO_INPUT}>
            {ORTO_ARALIKLAR.map((a) => (
              <option key={a.id} value={a.id}>{a.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Sonraki Kontrol" hint="Boşsa aralığa göre hesaplanır">
          <input type="date" value={f.sonrakiKontrol} onChange={(e) => set({ sonrakiKontrol: e.target.value })} className={ORTO_INPUT} />
        </Field>
      </div>

      <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-start">
          <Field label="Anlaşılan Ücret (₺)">
            <input type="number" min={0} step="any" value={f.anlasilan} onChange={(e) => set({ anlasilan: e.target.value })} placeholder="Örn: 100000" className={ORTO_INPUT} />
          </Field>
          {isNew && (
            <Field label="Bugüne Kadar Ödenen (₺)" hint="Borçtan düşer, hekim payı yazmaz">
              <input type="number" min={0} step="any" value={f.oncekiOdenen} onChange={(e) => set({ oncekiOdenen: e.target.value })} placeholder="Örn: 40000" className={ORTO_INPUT} />
            </Field>
          )}
          <Field label="Hekim Payı (%)">
            <input type="number" min={0} max={100} step="any" value={f.primYuzde} onChange={(e) => set({ primYuzde: e.target.value })} className={ORTO_INPUT} />
          </Field>
          <div className="min-w-0">
            <span className="block text-xs font-semibold text-slate-600 mb-1">Kalan Borç</span>
            <div className="py-2 text-base font-extrabold text-slate-900 tabular-nums">{formatTL(kalan)}</div>
          </div>
        </div>
        {isNew && kayitliHasta && (
          <p className="text-xs text-slate-600">
            Bu hastanın orto ücretini veya ödemelerini daha önce ödeme kartına yazdıysanız burada tekrar girmeyin; o
            satırları ödeme kartından düzenleyip &quot;Orto&quot; olarak işaretleyin.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <DoctorSelect id="ortoDoktor" label="Ortodontist" value={f.doktorId} onChange={(doktorId) => set({ doktorId })} doctors={doctors} />
        <Field label="Not">
          <input type="text" value={f.not} onChange={(e) => set({ not: e.target.value })} placeholder="Örn: 14-24 çekimli, dolguları tamamlanacak" className={ORTO_INPUT} />
        </Field>
      </div>
    </OrtoModal>
  );
}
