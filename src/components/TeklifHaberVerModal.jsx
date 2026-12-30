import { useEffect, useMemo, useState } from 'react';
import { MessageCircle, Pencil, PhoneCall, Send, X } from 'lucide-react';
import {
  getWaReminderSettings,
  markTeklifHaberVerildi,
  queueTeklifWpMessage,
  queueTeklifWpMessagesBulk,
} from '../lib/api';
import {
  buildWaMeUrl,
  DEFAULT_TEKLIF_WP_TEMPLATE,
  renderTeklifWpMessage,
  secenekEtiketi,
  sonHaberMetni,
} from '../lib/teklifTakip';
import { SECENEK_RENK } from './PlanSecenek';
import { normalizeTurkishPhoneToE164, pickReminderPhoneRaw } from '../lib/whatsappReminderUtils';
import { formatTL, toIsoDateLocal } from '../lib/utils';

/** Hasta nesnesinden hatırlatma için doğru telefonu seçer. */
export function teklifTelefonu(p) {
  const pick = pickReminderPhoneRaw({
    telefon: p?.telefon,
    telefon2: p?.telefon2,
    hatirlatma_iletisim: p?.hatirlatmaIletisim === true,
  });
  const info = normalizeTurkishPhoneToE164(pick.raw);
  return {
    raw: pick.raw,
    iletisim: pick.iletisim,
    valid: info.valid,
    normalized: info.normalized,
    display: info.display || pick.raw,
  };
}

/**
 * Teklif takip haber verme modalı.
 * mode='tekil': tek hasta (WP otomatik / wa.me / arandı). mode='toplu': seçilen hastalara otomatik WP.
 */
export default function TeklifHaberVerModal({ open, mode = 'tekil', patients = [], onClose, onDone, showToast }) {
  const [klinik, setKlinik] = useState('');
  const [template, setTemplate] = useState(DEFAULT_TEKLIF_WP_TEMPLATE);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [aramaAcik, setAramaAcik] = useState(false);
  const [aramaTarih, setAramaTarih] = useState('');
  const [aramaNot, setAramaNot] = useState('');

  const first = patients[0] || null;
  const isToplu = mode === 'toplu';

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setTemplate(DEFAULT_TEKLIF_WP_TEMPLATE);
    setAramaAcik(false);
    setAramaTarih(toIsoDateLocal(new Date()));
    setAramaNot('');
    getWaReminderSettings()
      .then((s) => {
        if (!cancelled) setKlinik(String(s?.klinikAdi || '').trim());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open]);

  // Tekil mesaj, hasta / klinik adı değişince şablondan yeniden doldurulur; elle düzenleme sonrasında korunur.
  useEffect(() => {
    if (!open || isToplu) return;
    setMessage(renderTeklifWpMessage(DEFAULT_TEKLIF_WP_TEMPLATE, { hasta: first?.hastaAdi, klinik }));
  }, [open, isToplu, first?.hastaAdi, klinik]);

  const phones = useMemo(() => patients.map((p) => ({ p, phone: teklifTelefonu(p) })), [patients]);

  if (!open) return null;

  const gecerli = phones.filter((x) => x.phone.valid);
  const gecersiz = phones.filter((x) => !x.phone.valid);
  const tekPhone = phones[0]?.phone;

  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fn();
      if (res?.message) showToast?.(res.message, res.success === false ? 'error' : 'success');
      onClose?.();
      await onDone?.();
    } catch (err) {
      showToast?.(err?.message || 'İşlem başarısız oldu.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOto = () =>
    run(() => queueTeklifWpMessage({ hasta: first.hastaAdi, telefon: tekPhone?.raw, mesajMetni: message }));

  const handleManuel = () => {
    const url = buildWaMeUrl(tekPhone?.normalized, message);
    if (!url) {
      showToast?.('Geçerli telefon numarası yok.', 'error');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    run(() => markTeklifHaberVerildi({ hasta: first.hastaAdi, tip: 'wp_manuel' }));
  };

  const handleArama = () =>
    run(() => markTeklifHaberVerildi({ hasta: first.hastaAdi, tip: 'arama', tarih: aramaTarih, not: aramaNot }));

  const handleToplu = () =>
    run(() =>
      queueTeklifWpMessagesBulk(
        gecerli.map(({ p, phone }) => ({
          hasta: p.hastaAdi,
          telefon: phone.raw,
          mesajMetni: renderTeklifWpMessage(template, { hasta: p.hastaAdi, klinik }),
        }))
      )
    );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 border border-slate-100 space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <MessageCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            <h3 className="text-base font-bold text-slate-900 truncate">
              {isToplu ? `Toplu Haber Ver (${patients.length} hasta)` : `Haber Ver · ${first?.hastaAdi || ''}`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isToplu && first && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <span className="text-slate-500">Telefon: </span>
                {tekPhone?.valid ? (
                  <span className="font-semibold text-slate-800">
                    {tekPhone.display}
                    {tekPhone.iletisim ? ' (iletişim kişisi)' : ''}
                  </span>
                ) : (
                  <span className="font-semibold text-rose-600">Geçerli numara yok — WP gönderilemez</span>
                )}
              </div>
              <span className="text-xs text-slate-500">Son haber: {sonHaberMetni(first.teklifTakip)}</span>
            </div>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                disabled={busy || !tekPhone?.valid || !message.trim()}
                onClick={handleOto}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold"
              >
                <Send className="w-4 h-4" />
                WP Otomatik Gönder
              </button>
              <button
                type="button"
                disabled={busy || !tekPhone?.valid || !message.trim()}
                onClick={handleManuel}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-sm font-semibold"
              >
                <MessageCircle className="w-4 h-4" />
                WP Manuel Aç
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setAramaAcik((v) => !v)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
              >
                <PhoneCall className="w-4 h-4" />
                Arandı / Elden
              </button>
            </div>
            {aramaAcik && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={aramaTarih}
                    onChange={(e) => setAramaTarih(e.target.value)}
                    className="px-2 py-1.5 rounded-lg border border-slate-200 text-sm"
                  />
                  <input
                    type="text"
                    value={aramaNot}
                    onChange={(e) => setAramaNot(e.target.value)}
                    placeholder="Kısa not (isteğe bağlı)"
                    maxLength={200}
                    className="flex-1 min-w-[10rem] px-2 py-1.5 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleArama}
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-sm font-semibold"
                >
                  Haber Verildi Olarak Kaydet
                </button>
              </div>
            )}
          </div>
        )}

        {isToplu && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              <span className="font-semibold text-emerald-700">{gecerli.length} geçerli telefonlu</span>
              {gecersiz.length > 0 && (
                <>
                  {' · '}
                  <span className="font-semibold text-rose-600">{gecersiz.length} telefonsuz / geçersiz (atlanır)</span>
                </>
              )}
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Mesaj şablonu ({'{hasta}'} ve {'{klinik}'} otomatik doldurulur)
              </label>
              <textarea
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
                rows={5}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
            {gecerli[0] && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm text-slate-700">
                <div className="text-xs font-semibold text-emerald-700 mb-0.5">Önizleme · {gecerli[0].p.hastaAdi}</div>
                {renderTeklifWpMessage(template, { hasta: gecerli[0].p.hastaAdi, klinik })}
              </div>
            )}
            {gecersiz.length > 0 && (
              <p className="text-xs text-slate-500">Atlanacak: {gecersiz.map((x) => x.p.hastaAdi).join(', ')}</p>
            )}
            <button
              type="button"
              disabled={busy || gecerli.length === 0 || !template.trim()}
              onClick={handleToplu}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold"
            >
              <Send className="w-4 h-4" />
              Seçilenlere Otomatik WP Gönder ({gecerli.length})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const KARAR_SECENEKLERI = [
  { value: 'bekliyor', label: 'Karar Bekliyor', tarihEtiketi: 'Teklif tarihi' },
  { value: 'kabul', label: 'Kabul etti', tarihEtiketi: 'Kabul tarihi' },
  { value: 'red', label: 'Reddetti', tarihEtiketi: 'Red tarihi' },
];

const KARAR_RENK = {
  bekliyor: {
    text: 'text-amber-800',
    btn: 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700',
  },
  kabul: {
    text: 'text-emerald-700',
    btn: 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700',
  },
  red: {
    text: 'text-rose-700',
    btn: 'bg-rose-600 border-rose-600 text-white hover:bg-rose-700',
  },
};

/**
 * Karar butonları + küçük satır içi düzenleme formu.
 * bekliyor: Haber Ver · Kabul etti · Reddetti · Düzenle   |   kabul / red: Düzenle
 * Düzenle: durum seçici (Karar Bekliyor / Kabul etti / Reddetti), tarih, red nedeni, plan onayı, Kaydet · Vazgeç · Kaldır.
 * secenekler ([{ kod, fiyat }]) doluysa kabulde hangisinin seçildiği sorulur; ilkSecenek formu o seçenekle açar.
 * onKarar({ durum, tarih, teklifTarihi?, redNedeni, planlariOnayla, secenek }) → Promise; durum null = takibi kaldır.
 */
export function TeklifKararButonlari({
  teklif,
  onKarar,
  onHaberVer,
  planOnaySecenegi = false,
  align = 'end',
  showEdit = true,
  secenekler = [],
  ilkSecenek = '',
  kabulDugmesi = true,
}) {
  const [form, setForm] = useState(ilkSecenek ? { edit: false } : null); // { edit: boolean } | null
  const [durumSec, setDurumSec] = useState('kabul');
  const [secenekSec, setSecenekSec] = useState(ilkSecenek);
  const [tarih, setTarih] = useState(ilkSecenek ? toIsoDateLocal(new Date()) : '');
  const [neden, setNeden] = useState('');
  const [planOnay, setPlanOnay] = useState(false);
  const [busy, setBusy] = useState(false);

  const durum = teklif?.durum;

  const varsayilanTarih = (tip, edit) => {
    const bugun = toIsoDateLocal(new Date());
    if (!edit) return bugun;
    if (tip === 'bekliyor') return teklif?.teklifTarihi || bugun;
    return (durum === tip && teklif?.kararTarihi) || bugun;
  };
  const varsayilanNeden = (tip) => (tip === 'red' && durum === 'red' ? teklif?.redNedeni || '' : '');

  const ac = (tip, edit = false) => {
    if (form && form.edit === edit && (edit || durumSec === tip)) {
      setForm(null);
      return;
    }
    setForm({ edit });
    setDurumSec(tip);
    setTarih(varsayilanTarih(tip, edit));
    setNeden(varsayilanNeden(tip));
    setPlanOnay(false);
  };

  const durumDegistir = (tip) => {
    setDurumSec(tip);
    setTarih(varsayilanTarih(tip, true));
    setNeden(varsayilanNeden(tip));
    setPlanOnay(false);
  };

  const gonder = async (payload) => {
    if (busy) return;
    setBusy(true);
    try {
      await onKarar?.(payload);
      setForm(null);
    } finally {
      setBusy(false);
    }
  };

  const secimSorulur = durumSec === 'kabul' && secenekler.length > 0;
  const secimEksik = secimSorulur && !secenekler.some((s) => s.kod === secenekSec && s.fiyat > 0);

  const kaydet = () =>
    gonder({
      durum: durumSec,
      tarih,
      ...(durumSec === 'bekliyor' ? { teklifTarihi: tarih } : {}),
      redNedeni: durumSec === 'red' ? neden : '',
      planlariOnayla: durumSec === 'kabul' && planOnaySecenegi && planOnay,
      secenek: secimSorulur ? secenekSec : '',
    });

  const kaldir = () => {
    if (!window.confirm('Teklif takibi kaldırılsın mı?')) return;
    gonder({ durum: null });
  };

  const btn = 'px-2.5 py-1 rounded-lg text-xs font-semibold border transition disabled:opacity-50';
  const bilinenDurum = durum === 'bekliyor' || durum === 'kabul' || durum === 'red';
  const secenek = KARAR_SECENEKLERI.find((o) => o.value === durumSec) || KARAR_SECENEKLERI[1];
  const renk = KARAR_RENK[durumSec] || KARAR_RENK.kabul;

  return (
    <div
      className={`flex flex-col gap-1.5 ${
        align === 'end' ? 'items-end' : align === 'responsive' ? 'items-start sm:items-end' : 'items-start'
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {durum === 'bekliyor' && (
          <>
            {onHaberVer && (
              <button
                type="button"
                onClick={onHaberVer}
                className={`${btn} bg-white hover:bg-teal-50 border-teal-300 text-teal-700`}
              >
                Haber Ver
              </button>
            )}
            {kabulDugmesi && (
              <button
                type="button"
                onClick={() => ac('kabul')}
                className={`${btn} bg-white hover:bg-emerald-50 border-emerald-300 text-emerald-700`}
              >
                Kabul etti
              </button>
            )}
            <button
              type="button"
              onClick={() => ac('red')}
              className={`${btn} bg-white hover:bg-rose-50 border-rose-300 text-rose-700`}
            >
              Reddetti
            </button>
          </>
        )}
        {showEdit && bilinenDurum && (
          <button
            type="button"
            onClick={() => ac(durum, true)}
            title="Durum ve tarihi düzenle"
            className={`${btn} inline-flex items-center gap-1 bg-white hover:bg-slate-50 border-slate-300 text-slate-700`}
          >
            <Pencil className="w-3 h-3" />
            Düzenle
          </button>
        )}
      </div>
      {form && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 shadow-sm">
          {form.edit && (
            <select
              value={durumSec}
              onChange={(e) => durumDegistir(e.target.value)}
              className="px-1.5 py-0.5 rounded border border-slate-200 text-xs font-semibold"
            >
              {KARAR_SECENEKLERI.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
          {secimSorulur && (
            <div role="group" aria-label="Kabul edilen seçenek" className="basis-full flex flex-wrap items-center gap-1.5">
              <span className="basis-full text-xs font-semibold text-slate-800">Hangi seçenek kabul edildi?</span>
              {secenekler.map((s) => (
                <button
                  key={s.kod}
                  type="button"
                  aria-pressed={secenekSec === s.kod}
                  disabled={!s.fiyat}
                  onClick={() => setSecenekSec(s.kod)}
                  className={`min-h-10 sm:min-h-0 px-2.5 py-1.5 rounded-lg border text-xs font-semibold tabular-nums disabled:opacity-60 ${
                    secenekSec === s.kod ? SECENEK_RENK[s.kod].aktif : SECENEK_RENK[s.kod].sade
                  }`}
                >
                  {secenekEtiketi(s.kod)} · {s.fiyat ? formatTL(s.fiyat) : 'Fiyat girilmedi'}
                </button>
              ))}
            </div>
          )}
          <span className={`text-xs font-bold ${renk.text}`}>{secenek.tarihEtiketi}</span>
          <input
            type="date"
            value={tarih}
            onChange={(e) => setTarih(e.target.value)}
            className="px-1.5 py-0.5 rounded border border-slate-200 text-xs"
          />
          {durumSec === 'red' && <span className="basis-full" />}
          {durumSec === 'red' && (
            <input
              type="text"
              value={neden}
              onChange={(e) => setNeden(e.target.value)}
              placeholder="Red nedeni"
              aria-label="Red nedeni (isteğe bağlı)"
              maxLength={200}
              className="flex-1 min-w-36 px-1.5 py-0.5 rounded border border-slate-200 text-xs"
            />
          )}
          {durumSec === 'kabul' && planOnaySecenegi && (
            <label className="inline-flex items-center gap-1 text-xs text-slate-600">
              <input type="checkbox" checked={planOnay} onChange={(e) => setPlanOnay(e.target.checked)} />
              Planları onayla
            </label>
          )}
          <button type="button" disabled={busy || secimEksik} onClick={kaydet} className={`${btn} ${renk.btn}`}>
            Kaydet
          </button>
          <button type="button" onClick={() => setForm(null)} className="text-xs text-slate-400 hover:text-slate-600">
            Vazgeç
          </button>
          {form.edit && (
            <button
              type="button"
              disabled={busy}
              onClick={kaldir}
              title="Teklif takibini tamamen kaldır"
              className="text-xs text-rose-500 hover:text-rose-700 hover:underline disabled:opacity-50"
            >
              Kaldır
            </button>
          )}
        </div>
      )}
    </div>
  );
}
