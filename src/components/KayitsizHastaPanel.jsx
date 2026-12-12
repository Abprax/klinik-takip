import { useMemo, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { transferKayitsizToPatient } from '../lib/api';
import {
  formatDisNoFdi,
  formatDateTR,
  formatTL,
  isKayitsizDisHasta,
  parseKayitsizKisi,
  parseKayitsizPaymentKisi,
} from '../lib/utils';
import AutocompleteInput from './AutocompleteInput';

// "Dış Hasta (Kayıtsız)" kartında, nota yazılan kişi bilgisine göre gruplanmış işlemleri
// kayıtlı bir hastaya (veya yeni açılan hasta kartına) aktarma paneli.
export default function KayitsizHastaPanel({
  records = [],
  payments = [],
  patientNames = [],
  onTransferred,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [active, setActive] = useState(null);
  const [targetName, setTargetName] = useState('');
  const [telefon, setTelefon] = useState('');
  const [selRecords, setSelRecords] = useState({});
  const [selPayments, setSelPayments] = useState({});

  const groups = useMemo(() => {
    const map = new Map();
    const getGroup = (key, ad, tel) => {
      const k = key || '__isimsiz__';
      if (!map.has(k)) map.set(k, { key: k, ad, tel, records: [], payments: [] });
      return map.get(k);
    };
    records.forEach((r) => {
      const kisi = parseKayitsizKisi(r.not);
      getGroup(kisi.key, kisi.ad, kisi.tel).records.push({ ...r, kisiInfo: kisi.info });
    });
    payments.forEach((p) => {
      const kisi = parseKayitsizPaymentKisi(p.aciklama);
      getGroup(kisi.key, kisi.ad, kisi.tel).payments.push({ ...p, kisiSuffix: kisi.suffix });
    });
    return [...map.values()].sort((a, b) => {
      if (a.key === '__isimsiz__') return 1;
      if (b.key === '__isimsiz__') return -1;
      return (a.ad || a.tel).localeCompare(b.ad || b.tel, 'tr-TR');
    });
  }, [records, payments]);

  const targetOptions = useMemo(
    () => patientNames.filter((n) => !isKayitsizDisHasta(n)),
    [patientNames]
  );

  const openGroup = (g) => {
    setActive(g);
    setTargetName(g.ad || '');
    setTelefon(g.tel || '');
    // İsimsiz grupta hangi kaydın kime ait olduğu bilinmediğinden hiçbiri önceden seçilmez
    const preselect = g.key !== '__isimsiz__';
    setSelRecords(Object.fromEntries(g.records.map((r) => [r.id, preselect])));
    setSelPayments(Object.fromEntries(g.payments.map((p) => [p.id, preselect])));
  };

  const handleTransfer = async () => {
    if (!active) return;
    const recs = active.records.filter((r) => selRecords[r.id]);
    const pays = active.payments.filter((p) => selPayments[p.id]);
    const name = targetName.trim();
    if (!name) {
      showToast('Aktarılacak hastanın adını giriniz.', 'error');
      return;
    }
    if (recs.length === 0 && pays.length === 0) {
      showToast('En az bir işlem veya ödeme seçiniz.', 'error');
      return;
    }
    const exists = targetOptions.some(
      (n) => n.toLocaleLowerCase('tr-TR') === name.toLocaleLowerCase('tr-TR')
    );
    const ok = window.confirm(
      exists
        ? `Seçilen kayıtlar mevcut "${name}" hastasına aktarılacak. Onaylıyor musunuz?`
        : `"${name}" adıyla yeni hasta kartı açılacak ve seçilen kayıtlar oraya aktarılacak. Onaylıyor musunuz?`
    );
    if (!ok) return;
    showLoading('Kayıtlar aktarılıyor...');
    try {
      const res = await transferKayitsizToPatient({
        targetHasta: name,
        telefon,
        records: recs,
        payments: pays,
      });
      showToast(res.message, 'success');
      setActive(null);
      await onTransferred?.(name);
    } catch (err) {
      showToast(err.message || 'Aktarım yapılamadı.', 'error');
    } finally {
      hideLoading();
    }
  };

  if (groups.length === 0) return null;

  return (
    <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
      <div>
        <h3 className="text-base font-bold text-amber-950">Kayıtsız Dış Hastalar</h3>
        <p className="text-sm text-amber-900/80">
          Kişi bilgisine göre gruplanmıştır. Bir kişi sonradan hastanız olursa işlemlerini ve ödemelerini
          kayıtlı hasta kartına aktarabilirsiniz.
        </p>
      </div>
      <div className="divide-y divide-amber-200/70 rounded-xl border border-amber-200 bg-white">
        {groups.map((g) => {
          const total = g.records.reduce((s, r) => s + (Number(r.toplamUcret) || 0), 0);
          const paid = g.payments.reduce((s, p) => s + (Number(p.tutar) || 0), 0);
          const isimsiz = g.key === '__isimsiz__';
          return (
            <div key={g.key} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">
                  {isimsiz ? 'İsimsiz kayıtlar' : g.ad || 'Adı yazılmamış'}
                  {!isimsiz && g.tel && <span className="ml-2 text-sm font-normal text-slate-500">{g.tel}</span>}
                </div>
                <div className="text-xs text-slate-500">
                  {g.records.length} işlem · {g.payments.length} ödeme
                  {total > 0 && ` · Ücret ${formatTL(total)}`}
                  {paid > 0 && ` · Ödenen ${formatTL(paid)}`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => openGroup(g)}
                className="px-3 py-1.5 text-sm font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-xl transition inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" />
                Kayıtlı Hastaya Çevir
              </button>
            </div>
          );
        })}
      </div>

      {active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Kayıtlı Hastaya Çevir</h3>
                <p className="text-sm text-slate-500">
                  Mevcut bir hastayı seçin ya da yeni hastanın adını yazın; yeni ad için hasta kartı açılır.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActive(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                title="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="kayitsizTarget" className="block text-sm font-semibold text-slate-700 mb-1">
                  Hasta Adı *
                </label>
                <AutocompleteInput
                  id="kayitsizTarget"
                  value={targetName}
                  onChange={setTargetName}
                  options={targetOptions}
                  placeholder="Örn: Ahmet Yılmaz"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-teal-500 outline-none"
                />
              </div>
              <div>
                <label htmlFor="kayitsizTargetTel" className="block text-sm font-semibold text-slate-700 mb-1">
                  Telefon
                </label>
                <input
                  id="kayitsizTargetTel"
                  value={telefon}
                  onChange={(e) => setTelefon(e.target.value)}
                  inputMode="tel"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-teal-500 outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-sm font-semibold text-slate-700">Aktarılacaklar</div>
              {active.records.map((r) => (
                <label
                  key={`r-${r.id}`}
                  className="flex items-start gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(selRecords[r.id])}
                    onChange={(e) => setSelRecords((s) => ({ ...s, [r.id]: e.target.checked }))}
                    className="mt-0.5 w-4 h-4 rounded text-teal-600 border-slate-300"
                  />
                  <span className="min-w-0">
                    <span className="font-semibold text-slate-900">{r.islem}</span>
                    {r.disNo && <span className="text-slate-500"> · Diş {formatDisNoFdi(r.disNo)}</span>}
                    <span className="block text-xs text-slate-500">
                      {r.tarih === 'Belirsiz' ? 'Tarih belirsiz' : formatDateTR(r.tarih)}
                      {r.toplamUcret > 0 && ` · ${formatTL(r.toplamUcret)}`}
                      {r.not && ` · ${r.not}`}
                    </span>
                  </span>
                </label>
              ))}
              {active.payments.map((p) => (
                <label
                  key={`p-${p.id}`}
                  className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/40 px-3 py-2 text-sm cursor-pointer hover:bg-emerald-50"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(selPayments[p.id])}
                    onChange={(e) => setSelPayments((s) => ({ ...s, [p.id]: e.target.checked }))}
                    className="mt-0.5 w-4 h-4 rounded text-teal-600 border-slate-300"
                  />
                  <span className="min-w-0">
                    <span className="font-semibold text-slate-900">
                      Ödeme kartı satırı
                      {p.toplamTutar ? ` · Tutar ${formatTL(p.toplamTutar)}` : ''}
                      {p.tutar ? ` · Ödenen ${formatTL(p.tutar)}` : ''}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {formatDateTR(p.tarih)}
                      {p.aciklama && ` · ${p.aciklama}`}
                    </span>
                  </span>
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActive(null)}
                className="px-4 py-2 text-sm font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleTransfer}
                className="px-4 py-2 text-sm font-semibold rounded-xl bg-amber-600 hover:bg-amber-700 text-white"
              >
                Aktar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
