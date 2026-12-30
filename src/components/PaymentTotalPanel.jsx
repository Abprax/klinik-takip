import { useMemo, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { addPayment, updatePayment } from '../lib/api';
import { computePaymentCardLedger, formatPlanItems, roundCurrency } from '../lib/paymentCard';
import { isHiddenFromPicker } from '../lib/procedureCatalog';
import { formatTL, getProcedureDefaultFee, toIsoDateLocal } from '../lib/utils';
import AutocompleteInput from './AutocompleteInput';

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500';
const LABEL_CLASS = 'block text-sm font-semibold text-slate-600 mb-1';

/**
 * Ödeme kartının toplam tutarını yöneten tek panel:
 * toplam yoksa "Anlaşılan Tutarı Belirle", varsa "Tedavi / Tutar Ekle" ve "Vazgeçilen / İndirim".
 * Orto ücreti ayrı izlendiği için orto kartı olan hastada önce satırın türü seçilir.
 */
export default function PaymentTotalPanel({
  hastaAdi,
  accountMembers,
  isShared,
  ortoKartiVar,
  payments,
  recordsTotalUcret,
  ledger,
  recommendedTotal,
  planGroups,
  kararBekliyor = false,
  tarife,
  initial = {},
  onClose,
  onSaved,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [rowHasta, setRowHasta] = useState(hastaAdi);
  // null = henüz seçilmedi, '' = genel tedavi, 'orto' = ortodonti
  const [scopeSecim, setScopeSecim] = useState(initial.scope ?? null);
  const [tab, setTab] = useState('add');
  const [tarih, setTarih] = useState(() => toIsoDateLocal(new Date()));
  const [islem, setIslem] = useState('');
  const [adet, setAdet] = useState(1);
  // Vazgeçilen plan kalemleri: { grupAnahtarı: adet }
  const [dropped, setDropped] = useState({});
  // null = öneri kullanılıyor; kullanıcı yazınca kendi değeri geçerli olur
  const [amountInput, setAmountInput] = useState(initial.amount ? String(initial.amount) : null);
  const [aciklamaInput, setAciklamaInput] = useState(initial.aciklama ?? null);

  const ortoVar = ortoKartiVar(isShared ? rowHasta : hastaAdi);
  const scope = ortoVar ? scopeSecim : '';
  const scopeTotal = scope ? ledger.ortoToplam : ledger.cardTotal;
  const hasTotal = scope ? ledger.ortoToplam !== 0 : ledger.hasCardTotal;
  const mode = hasTotal ? tab : 'set';

  const procedureNames = useMemo(
    () => tarife.map((t) => t.islemAdi).filter((n) => n && !isHiddenFromPicker(n)),
    [tarife]
  );

  const islemAdet = Math.max(1, Number(adet) || 1);
  const droppedGroups = planGroups.filter((g) => dropped[g.key]).map((g) => ({ ...g, adet: dropped[g.key] }));
  const suggestedAmount =
    mode === 'add'
      ? roundCurrency(getProcedureDefaultFee(islem, tarife) * islemAdet)
      : mode === 'reduce'
      ? roundCurrency(droppedGroups.reduce((sum, g) => sum + g.birimFiyat * g.adet, 0))
      : 0;
  let suggestedAciklama = '';
  if (mode === 'add' && islem.trim()) suggestedAciklama = `Ek tedavi: ${islemAdet} ${islem.trim()}`;
  if (mode === 'reduce' && droppedGroups.length) suggestedAciklama = `Vazgeçilen: ${formatPlanItems(droppedGroups)}`;
  const amountText = amountInput ?? (suggestedAmount > 0 ? String(suggestedAmount) : '');
  const aciklama = aciklamaInput ?? suggestedAciklama;
  const amount = roundCurrency(Math.max(0, Number(amountText) || 0));

  const changeTab = (next) => {
    setTab(next);
    setAmountInput(null);
    setAciklamaInput(null);
  };
  const changeScope = (next) => {
    setScopeSecim(next);
    changeTab('add');
  };
  // Seçim değişince tarifede fiyat varsa öneri yeniden devreye girer; yoksa elle yazılan tutar kalır.
  const changeIslem = (name) => {
    setIslem(name);
    if (getProcedureDefaultFee(name, tarife) > 0) setAmountInput(null);
    setAciklamaInput(null);
  };
  const changeAdet = (val) => {
    setAdet(val);
    if (getProcedureDefaultFee(islem, tarife) > 0) setAmountInput(null);
  };
  const changeDropped = (group, next) => {
    setDropped((prev) => ({ ...prev, [group.key]: Math.min(group.adet, Math.max(0, next)) }));
    setAmountInput(null);
    setAciklamaInput(null);
  };

  // Kartta toplam yokken anlaşılan tutar ilk genel satıra işlenir; satır yoksa yeni toplam satırı açılır.
  const firstRow = mode === 'set' && !scope ? ledger.rows.find((r) => !r.ortoTur) : null;
  const defaultAciklama = {
    add: 'Ek tedavi',
    reduce: 'Vazgeçilen tedavi',
    set: scope ? 'Ortodonti anlaşılan tutar' : 'Toplam tedavi tutarı',
  }[mode];
  const newRow = {
    hasta: isShared ? rowHasta : hastaAdi,
    tarih,
    toplamTutar: mode === 'reduce' ? -amount : amount,
    tutar: 0,
    odemeYontemi: 'Nakit',
    ortoTur: scope || '',
    aciklama: aciklama.trim() || defaultAciklama,
  };
  const preview =
    amount > 0
      ? computePaymentCardLedger({
          payments: firstRow
            ? payments.map((p) => (p.id === firstRow.id ? { ...p, toplamTutar: amount } : p))
            : [...payments, { ...newRow, id: '__preview__', createdAt: '9999-12-31T23:59:59Z' }],
          recordsTotalUcret,
        })
      : ledger;
  const discount =
    mode === 'set' && !scope && amount > 0 && recommendedTotal > 0 ? roundCurrency(recommendedTotal - amount) : 0;

  const handleSave = async (e) => {
    e.preventDefault();
    if (scope === null) {
      showToast('Genel tedavi mi, ortodonti mi? Lütfen seçiniz.', 'error');
      return;
    }
    if (amount <= 0) {
      showToast('Lütfen geçerli bir tutar giriniz.', 'error');
      return;
    }
    if (mode === 'reduce' && amount > scopeTotal) {
      showToast(`Düşülecek tutar mevcut toplamdan (${formatTL(scopeTotal)}) fazla olamaz.`, 'error');
      return;
    }
    showLoading('Kart toplamı kaydediliyor...');
    try {
      if (firstRow) {
        await updatePayment(firstRow.id, {
          tarih: firstRow.tarih,
          tarihBitis: firstRow.tarihBitis || '',
          toplamTutar: amount,
          tutar: firstRow.tutar,
          odemeYontemi: firstRow.odemeYontemi || 'Nakit',
          aciklama: firstRow.aciklama || '',
        });
      } else {
        await addPayment(newRow);
      }
      showToast(`Yeni kart toplamı: ${formatTL(preview.effectiveTotal)}`, 'success');
      onClose();
      await onSaved?.();
    } catch (err) {
      showToast(err.message || 'Kart toplamı kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  return (
    <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-base font-bold text-slate-900">
          {mode === 'set' ? 'Anlaşılan Tutarı Belirle' : 'Toplam Tutarı Düzenle'}
        </h4>
        <button
          type="button"
          onClick={onClose}
          aria-label="Paneli kapat"
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {kararBekliyor && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Hasta karar bekliyor: buraya yazılan tutar hemen borç olur. Kabul etmediyse fiyatı Tedavi Planı'ndaki "Fiyat Ver"
          ile yazın.
        </p>
      )}

      {isShared && !firstRow && (
        <label className="block sm:max-w-xs">
          <span className={LABEL_CLASS}>Kimin adına</span>
          <select value={rowHasta} onChange={(e) => setRowHasta(e.target.value)} className={INPUT_CLASS}>
            {accountMembers.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}

      {ortoVar && (
        <div role="group" aria-label="Toplam türü" className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-600">Hangi toplam?</span>
          {[
            ['', 'Genel Tedavi', ledger.cardTotal],
            ['orto', 'Ortodonti', ledger.ortoToplam],
          ].map(([val, lbl, total]) => (
            <button
              key={val}
              type="button"
              aria-pressed={scope === val}
              onClick={() => changeScope(val)}
              className={`px-3 py-1.5 rounded-lg border text-sm font-semibold transition ${
                scope === val
                  ? 'border-slate-800 bg-slate-800 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-slate-500'
              }`}
            >
              {lbl}
              {total > 0 ? ` (${formatTL(total)})` : ''}
            </button>
          ))}
        </div>
      )}

      {scope !== null && (
        <>
          {mode !== 'set' && (
            <div role="group" aria-label="İşlem" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1">
              {[
                ['add', 'Tedavi / Tutar Ekle (+)'],
                ['reduce', 'Vazgeçilen / İndirim (−)'],
              ].map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={mode === val}
                  onClick={() => changeTab(val)}
                  className={`rounded-lg px-2 py-2 text-sm font-semibold transition ${
                    mode === val ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          {mode === 'set' && !scope && (recommendedTotal > 0 || recordsTotalUcret > 0) && (
            <div className="flex flex-wrap gap-2">
              {recommendedTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setAmountInput(String(recommendedTotal))}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700 transition"
                >
                  Liste / plan önerisini kullan: {formatTL(recommendedTotal)}
                </button>
              )}
              {recordsTotalUcret > 0 && recordsTotalUcret !== recommendedTotal && (
                <button
                  type="button"
                  onClick={() => setAmountInput(String(recordsTotalUcret))}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700 transition"
                >
                  Yapılan işlemlerin tavsiye edilen tutarını kullan: {formatTL(recordsTotalUcret)}
                </button>
              )}
            </div>
          )}

          {mode === 'add' && (
            <div className="grid grid-cols-[1fr_5.5rem] gap-3">
              <div>
                <label htmlFor="toplam-islem" className={LABEL_CLASS}>
                  İşlem <span className="font-normal text-slate-500">(seçin veya yazın)</span>
                </label>
                <AutocompleteInput
                  id="toplam-islem"
                  value={islem}
                  onChange={changeIslem}
                  options={procedureNames}
                  placeholder="Örn: Dolgu"
                  className={INPUT_CLASS}
                />
              </div>
              <label>
                <span className={LABEL_CLASS}>Adet</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={adet}
                  onChange={(e) => changeAdet(e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          )}

          {mode === 'reduce' && (
            <div className="space-y-2">
              <div className="text-sm font-semibold text-slate-600">Hangi tedaviden vazgeçildi?</div>
              <div className="flex flex-wrap gap-2">
                {planGroups.map((g) => {
                  const count = dropped[g.key] || 0;
                  return count === 0 ? (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => changeDropped(g, 1)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-slate-500 text-sm font-semibold text-slate-700 text-left transition"
                    >
                      {g.islem} ({g.adet})
                      {g.tamamlanan > 0 && <span className="font-normal text-slate-500"> · {g.tamamlanan} yapıldı</span>}
                    </button>
                  ) : (
                    <div
                      key={g.key}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-white pl-3 pr-1 py-0.5 text-sm font-semibold text-slate-900"
                    >
                      <span>{g.islem}</span>
                      <button
                        type="button"
                        onClick={() => changeDropped(g, count - 1)}
                        aria-label={`${g.islem} adedini azalt`}
                        className="p-1.5 rounded-md hover:bg-slate-100"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="tabular-nums">
                        {count} / {g.adet}
                      </span>
                      <button
                        type="button"
                        disabled={count >= g.adet}
                        onClick={() => changeDropped(g, count + 1)}
                        aria-label={`${g.islem} adedini artır`}
                        className="p-1.5 rounded-md hover:bg-slate-100 disabled:opacity-30"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setDropped({});
                    setAmountInput(null);
                    setAciklamaInput('İndirim');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-dashed border-slate-300 bg-white hover:border-slate-500 text-sm font-semibold text-slate-600 transition"
                >
                  Yalnızca indirim
                </button>
              </div>
              {droppedGroups.length > 0 && (
                <p className="text-xs text-slate-500">
                  Tutar liste fiyatından önerilir; değiştirebilirsiniz. Tedavi planındaki kalemi ayrıca plandan iptal edin.
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <label className="w-full sm:w-44">
              <span className={LABEL_CLASS}>
                {mode === 'set' ? 'Anlaşılan tutar (₺)' : mode === 'add' ? 'Eklenecek tutar (₺)' : 'Düşülecek tutar (₺)'}
              </span>
              <input
                type="number"
                min={0}
                step="any"
                required
                autoFocus={mode === 'set'}
                value={amountText}
                onChange={(e) => setAmountInput(e.target.value)}
                className={`${INPUT_CLASS} font-bold tabular-nums`}
              />
            </label>
            {!firstRow && (
              <label className="w-full sm:w-44">
                <span className={LABEL_CLASS}>Tarih</span>
                <input
                  type="date"
                  required
                  value={tarih}
                  onChange={(e) => setTarih(e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            )}
            {mode !== 'set' && (
              <label className="w-full sm:flex-1 sm:min-w-52">
                <span className={LABEL_CLASS}>Açıklama</span>
                <input
                  type="text"
                  value={aciklama}
                  onChange={(e) => setAciklamaInput(e.target.value)}
                  placeholder={mode === 'add' ? 'Örn: Ek tedavi: 1 Dolgu' : 'Örn: Vazgeçilen: 1 Dolgu'}
                  className={INPUT_CLASS}
                />
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
            <div aria-live="polite" className="text-sm text-slate-600 tabular-nums">
              <div>
                Toplam: {formatTL(ledger.effectiveTotal)} →{' '}
                <b className="text-slate-900">{formatTL(preview.effectiveTotal)}</b>
                {discount >= 1 && <span> · listeye göre {formatTL(discount)} indirim</span>}
              </div>
              <div>
                Yeni kalan:{' '}
                <b className="text-slate-900">
                  {formatTL(Math.abs(preview.bakiye))}
                  {preview.bakiye < 0 ? ' (İade / Avans)' : ''}
                </b>
              </div>
            </div>
            <button
              type="submit"
              className="w-full sm:w-auto px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold transition"
            >
              {mode === 'set' ? 'Tutarı Kaydet' : mode === 'add' ? 'Toplama Ekle' : 'Toplamdan Düş'}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
