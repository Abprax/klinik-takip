import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  LAB_GROUPS,
  LAB_KARARI_ITEM,
  LAB_TARIH_BELIRSIZ,
  LABS,
  REVIZYON_STEP_NAME,
  VITA_SHADES,
  isAbutmentAyirmaItem,
  isLabTarihBelirsiz,
  getDefaultExpectsForStep,
  getDefaultLab,
  getLabType,
  getStepExpects,
  parseLabNoteMetadata,
  resolvePendingExpectsForLabItem,
} from '../lib/labFlows';
import { ARCH_AND_QUADRANT_LABELS } from '../lib/constants';
import { getPatientDetail } from '../lib/api';
import { computePatientOdontogram, parseRecordTeeth, toIsoDateLocal } from '../lib/utils';
import AutocompleteInput from './AutocompleteInput';
import DoctorSelect from './DoctorSelect';
import Odontogram from './Odontogram';

function parseDisSelection(val) {
  const trimmed = String(val || '').trim();
  if (ARCH_AND_QUADRANT_LABELS.includes(trimmed)) return { arch: trimmed, teeth: [] };
  return { arch: '', teeth: parseRecordTeeth(trimmed) };
}

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none';

function chipCls(active, tone = 'teal') {
  const on =
    tone === 'slate'
      ? 'border-slate-700 bg-slate-700 text-white shadow-sm'
      : 'border-teal-600 bg-teal-600 text-white shadow-sm';
  return `py-2 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition text-center ${
    active ? on : 'border-slate-300 bg-white text-slate-700 hover:border-teal-400'
  }`;
}

function SectionLabel({ children }) {
  return <span className="block text-sm font-semibold text-slate-600 mb-1">{children}</span>;
}

export default function LabFormModal({
  open,
  mode,
  initial,
  patients = [],
  doctors = [],
  onClose,
  onSubmit,
}) {
  const [tarih, setTarih] = useState('');
  const [tarihBelirsiz, setTarihBelirsiz] = useState(false);
  const [hasta, setHasta] = useState('');
  const [doktorId, setDoktorId] = useState('');
  const [protezTuru, setProtezTuru] = useState('');
  const [lab, setLab] = useState(LABS[0]);
  const [isAdi, setIsAdi] = useState('');
  const [variantIdx, setVariantIdx] = useState(0);
  const [disNo, setDisNo] = useState('');
  const [selectedTeeth, setSelectedTeeth] = useState([]);
  const [selectedArch, setSelectedArch] = useState('');
  const [showPrimaryTeeth, setShowPrimaryTeeth] = useState(false);
  const [patientRecords, setPatientRecords] = useState([]);
  const [recordsStatus, setRecordsStatus] = useState('idle');
  const [renk, setRenk] = useState('');
  const [customRenk, setCustomRenk] = useState('');
  const [beklenenler, setBeklenenler] = useState([]);
  const [not, setNot] = useState('');
  const [gelenDurum, setGelenDurum] = useState('geldi');
  const [sendTiming, setSendTiming] = useState('waiting');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const init = initial || {};
    const tur = init.protezTuru || '';
    const belirsiz = isLabTarihBelirsiz(init.tarih);
    setTarihBelirsiz(belirsiz);
    setTarih(!belirsiz && init.tarih ? init.tarih : toIsoDateLocal(new Date()));
    setHasta(init.hasta || '');
    setDoktorId(init.doktorId || doctors.find((d) => d.aktif !== false)?.id || '');
    setProtezTuru(tur);
    setLab(init.lab || (tur ? getDefaultLab(tur) : LABS[0]));
    setIsAdi(init.isAdi || '');
    setVariantIdx(0);
    setDisNo(init.disNo || '');
    const sel = parseDisSelection(init.disNo);
    setSelectedArch(sel.arch);
    setSelectedTeeth(sel.teeth);
    setShowPrimaryTeeth(sel.teeth.some((n) => n >= 51));
    const r = init.renk || '';
    if (r && !VITA_SHADES.includes(r)) {
      setRenk('Diğer');
      setCustomRenk(r);
    } else {
      setRenk(r);
      setCustomRenk('');
    }
    setBeklenenler(
      mode === 'edit' && init.yon === 'giden' && init.durum === 'bekleniyor'
        ? resolvePendingExpectsForLabItem(init)
        : (mode === 'send' || mode === 'advance') && tur && init.isAdi
        ? Array.isArray(init.beklenenler)
          ? init.beklenenler
          : getDefaultExpectsForStep(tur, init.isAdi, 0)
        : []
    );
    setNot(parseLabNoteMetadata(init.not || '').cleanNote);
    setGelenDurum(init.durum === 'bekleniyor' ? 'bekleniyor' : 'geldi');
    setSendTiming(init.sendTiming === 'now' ? 'now' : 'waiting');
    setError('');
  }, [open, initial, mode, doctors]);

  const patientCount = patients.length;
  const patientKnown = useMemo(() => {
    const key = hasta.trim().toLocaleLowerCase('tr-TR');
    return Boolean(key) && patients.some((p) => String(p || '').trim().toLocaleLowerCase('tr-TR') === key);
  }, [patients, hasta]);

  useEffect(() => {
    const name = hasta.trim();
    if (!open || !name) {
      setPatientRecords([]);
      setRecordsStatus('idle');
      return undefined;
    }
    if (!patientKnown && patientCount > 0) {
      setPatientRecords([]);
      setRecordsStatus('idle');
      return undefined;
    }
    let cancelled = false;
    setRecordsStatus('loading');
    const timer = setTimeout(async () => {
      try {
        const res = await getPatientDetail(name);
        if (!cancelled) {
          const recs = res?.records || [];
          setPatientRecords(recs);
          setRecordsStatus(recs.length > 0 ? 'loaded' : 'empty');
          if (!initial?.doktorId && res?.profile?.doktorId) {
            setDoktorId(res.profile.doktorId);
          }
        }
      } catch {
        if (!cancelled) {
          setPatientRecords([]);
          setRecordsStatus('error');
        }
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, hasta, initial, patientKnown, patientCount]);

  const odontogramMap = useMemo(() => computePatientOdontogram(patientRecords), [patientRecords]);

  const typeDef = getLabType(protezTuru);
  const flow = typeDef?.flow || null;
  const isOutgoingMode = mode === 'send' || mode === 'advance';
  const isEditingGidecek =
    mode === 'edit' && initial?.yon === 'giden' && initial?.durum === 'bekleniyor';
  const canEditExpects = isOutgoingMode || isEditingGidecek;
  const isGidenRow = isOutgoingMode || (mode === 'edit' && initial?.yon === 'giden');
  const steps = flow?.steps || [];
  const step = isGidenRow ? steps.find((s) => s.name === isAdi) || null : null;
  const isRevision = isGidenRow && isAdi === REVIZYON_STEP_NAME;

  const isOptions = useMemo(() => {
    const base = isGidenRow ? steps.map((s) => s.name) : flow?.gelenItems || [];
    if (mode === 'edit' && initial?.isAdi && !base.includes(initial.isAdi)) {
      return [...base, initial.isAdi];
    }
    return base;
  }, [isGidenRow, steps, flow, mode, initial]);

  if (!open) return null;

  const title =
    mode === 'advance' && isRevision
      ? 'Revizyon (RPT) — Tekrar Gönderim'
      : mode === 'advance'
      ? 'Sonraki Aşamaya Geç'
      : mode === 'send'
      ? 'Yeni Lab İşi Oluştur'
      : mode === 'gelen'
      ? 'Labdan Gelen / Beklenen İş Ekle'
      : initial?.yon === 'giden' && initial?.durum === 'bekleniyor'
      ? 'Gönderim Bekleyen İşi Düzenle'
      : initial?.yon === 'giden'
      ? 'Giden İşi Düzenle'
      : initial?.durum === 'bekleniyor'
      ? 'Beklenen İşi Düzenle'
      : 'Gelen İşi Düzenle';

  const showTarih =
    isOutgoingMode ||
    (mode === 'gelen' && gelenDurum === 'geldi') ||
    (mode === 'edit' && (initial?.yon === 'giden' || initial?.durum !== 'bekleniyor'));
  const canBeBelirsiz = showTarih && !isGidenRow;
  const tarihLabel = isOutgoingMode
    ? sendTiming === 'waiting'
      ? 'Alınma / Hazırlık Tarihi *'
      : 'Laba Veriliş Tarihi *'
    : isEditingGidecek
    ? 'Alınma / Hazırlık Tarihi *'
    : isGidenRow
    ? 'Laba Veriliş Tarihi *'
    : 'Geliş Tarihi *';

  const handleTypeChange = (name) => {
    setError('');
    setProtezTuru(name);
    setLab(getDefaultLab(name));
    setIsAdi('');
    setVariantIdx(0);
    setBeklenenler([]);
  };

  const handleStepChange = (name) => {
    setError('');
    setIsAdi(name);
    setVariantIdx(0);
    if (canEditExpects) {
      const s = steps.find((x) => x.name === name);
      setBeklenenler(getStepExpects(s, 0));
    }
  };

  const handleVariantChange = (idx) => {
    setVariantIdx(idx);
    setBeklenenler(getStepExpects(step, idx));
  };

  const toggleBeklenen = (item) => {
    setBeklenenler((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleToggleTooth = (num) => {
    setSelectedArch('');
    const next = selectedTeeth.includes(num)
      ? selectedTeeth.filter((t) => t !== num)
      : [...selectedTeeth, num];
    setSelectedTeeth(next);
    setDisNo(next.join(', '));
  };

  const handleSelectArch = (label) => {
    setSelectedTeeth([]);
    setSelectedArch(label);
    setDisNo(label);
  };

  const handleClearTeeth = () => {
    setSelectedTeeth([]);
    setSelectedArch('');
    setDisNo('');
  };

  const finalRenk = renk === 'Diğer' ? customRenk.trim() : renk;

  const handleSubmit = () => {
    if (!hasta.trim()) return setError('Lütfen hasta adını yazınız.');
    if (!protezTuru) return setError('Lütfen protez türünü seçiniz.');
    if (!isAdi) return setError(isGidenRow ? 'Lütfen gönderilen işi seçiniz.' : 'Lütfen işi seçiniz.');
    const useBelirsiz = canBeBelirsiz && tarihBelirsiz;
    if (showTarih && !useBelirsiz && !tarih) return setError('Lütfen tarihi seçiniz.');
    if (isOutgoingMode && sendTiming === 'now' && step?.renk && !finalRenk) {
      return setError('Laba teslim ederken renk seçimi gerekli.');
    }
    if (renk === 'Diğer' && !finalRenk) return setError('Lütfen rengi yazınız.');
    if (canEditExpects && isRevision && (flow?.gelenItems || []).length > 0 && beklenenler.length === 0) {
      return setError('RPT için hangi aşamanın tekrar geleceğini seçiniz.');
    }
    setError('');

    const fields = {
      hasta: hasta.trim(),
      doktorId,
      protezTuru,
      lab,
      isAdi,
      disNo: disNo.trim(),
      renk: finalRenk,
      not: not.trim(),
    };
    if (showTarih) fields.tarih = useBelirsiz ? LAB_TARIH_BELIRSIZ : tarih;

    if (isOutgoingMode) onSubmit({ ...fields, beklenenler, sendTiming });
    else if (mode === 'gelen') onSubmit({ ...fields, durum: gelenDurum });
    else if (isEditingGidecek) onSubmit({ ...fields, beklenenler });
    else onSubmit(fields);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5">
      <div className="bg-white w-[98vw] max-w-[2200px] h-[95vh] flex flex-col overflow-hidden rounded-2xl shadow-2xl border border-slate-200">
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200 bg-gradient-to-r from-teal-50/80 via-white to-white">
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            title="Kapat"
            className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-3 sm:py-4 space-y-4">
          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">
              {error}
            </p>
          )}

          {mode === 'advance' && initial?.previousGelenLabel && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-sm text-teal-800">
              <strong>{initial.previousGelenLabel}</strong> aşaması sonrası yeni iş oluşturuluyor. Kaydettiğinizde önceki gelen kayıt tamamlanmış olarak kapatılır.
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] gap-4 xl:gap-6 items-start">
            <div className="space-y-3.5 min-w-0">
              {isOutgoingMode && (
                <div>
                  <SectionLabel>Gönderim Durumu</SectionLabel>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSendTiming('waiting')}
                      className={chipCls(sendTiming === 'waiting')}
                    >
                      Gönderim Bekliyor (Lab Alacak)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSendTiming('now')}
                      className={chipCls(sendTiming === 'now', 'slate')}
                    >
                      Hemen Laba Verildi (Gitti)
                    </button>
                  </div>
                </div>
              )}

              {mode === 'gelen' && (
                <div>
                  <SectionLabel>Durum</SectionLabel>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGelenDurum('geldi')}
                      className={chipCls(gelenDurum === 'geldi')}
                    >
                      Geldi
                    </button>
                    <button
                      type="button"
                      onClick={() => setGelenDurum('bekleniyor')}
                      className={chipCls(gelenDurum === 'bekleniyor', 'slate')}
                    >
                      Henüz gelmedi (bekleniyor)
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                {showTarih && (
                  <div>
                    <label className="block text-sm font-semibold text-slate-600 mb-1">
                      {tarihLabel}
                    </label>
                    <input
                      type="date"
                      value={tarih}
                      disabled={canBeBelirsiz && tarihBelirsiz}
                      onChange={(e) => setTarih(e.target.value)}
                      className={`${inputCls} disabled:opacity-50`}
                    />
                    {canBeBelirsiz && (
                      <label className="mt-1.5 inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={tarihBelirsiz}
                          onChange={(e) => setTarihBelirsiz(e.target.checked)}
                          className="w-4 h-4 rounded text-teal-600 border-slate-300"
                        />
                        <span className="text-xs sm:text-sm font-medium text-slate-700">
                          Geliş tarihi belirsiz
                        </span>
                      </label>
                    )}
                  </div>
                )}
                <div>
                  <label className="block text-sm font-semibold text-slate-600 mb-1">Hasta *</label>
                  <AutocompleteInput
                    value={hasta}
                    onChange={setHasta}
                    options={patients}
                    placeholder="Hasta adı..."
                    className={inputCls}
                  />
                </div>
                <DoctorSelect
                  id="labDoctor"
                  label="İlgili Hekim"
                  value={doktorId}
                  onChange={setDoktorId}
                  doctors={doctors}
                  size="lg"
                />
              </div>

              <div className="space-y-2.5">
                <SectionLabel>Protez Türü *</SectionLabel>
                {LAB_GROUPS.map((g) => (
                  <div key={g.title}>
                    <span className="block text-xs font-semibold text-slate-500 mb-1">{g.title}</span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {g.types.map((t) => (
                        <button
                          key={t.name}
                          type="button"
                          onClick={() => handleTypeChange(t.name)}
                          className={chipCls(protezTuru === t.name)}
                        >
                          {t.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <SectionLabel>Laboratuvar</SectionLabel>
                <div className="grid grid-cols-3 gap-2">
                  {LABS.map((l) => (
                    <button key={l} type="button" onClick={() => setLab(l)} className={chipCls(lab === l)}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              {protezTuru && (
                <div>
                  <SectionLabel>{isGidenRow ? 'Laba Gönderilen İş *' : 'Labdan Gelen İş *'}</SectionLabel>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {isOptions.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => (isGidenRow ? handleStepChange(name) : setIsAdi(name))}
                        className={chipCls(isAdi === name)}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {canEditExpects && isRevision && (flow?.gelenItems || []).length > 0 && (
                <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-3 space-y-2">
                  <div>
                    <SectionLabel>RPT — Hangi Aşama Tekrar Gelecek? *</SectionLabel>
                    <p className="text-xs text-violet-800">
                      Revizyon sonrası labdan geri beklenecek aşamayı seçin. Seçilen aşama &quot;Labdan Beklenen&quot;
                      listesine RPT etiketiyle düşer.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {flow.gelenItems.filter((g) => !isAbutmentAyirmaItem(g)).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          setError('');
                          setBeklenenler([g]);
                        }}
                        className={chipCls(beklenenler.length === 1 && beklenenler[0] === g)}
                      >
                        {g}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setBeklenenler([LAB_KARARI_ITEM]);
                      }}
                      className={`${chipCls(beklenenler.length === 1 && beklenenler[0] === LAB_KARARI_ITEM)} sm:col-span-2 border-dashed`}
                    >
                      Lab karar verecek (aşama iş gelince seçilir)
                    </button>
                  </div>
                </div>
              )}

              {canEditExpects && step?.variants?.length > 0 && (
                <div>
                  <SectionLabel>Dentin Nasıl Gelsin?</SectionLabel>
                  <div className="grid grid-cols-2 gap-2">
                    {step.variants.map((v, idx) => (
                      <button
                        key={v.label}
                        type="button"
                        onClick={() => handleVariantChange(idx)}
                        className={chipCls(variantIdx === idx)}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <SectionLabel>
                  Renk{' '}
                  {isOutgoingMode && sendTiming === 'now' && step?.renk
                    ? '*'
                    : step?.renk
                    ? '(önerilen)'
                    : '(opsiyonel)'}
                </SectionLabel>
                <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
                  {[...VITA_SHADES, 'Diğer'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRenk(renk === s ? '' : s)}
                      className={`py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                        renk === s
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-teal-400'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                {renk === 'Diğer' && (
                  <input
                    type="text"
                    value={customRenk}
                    onChange={(e) => setCustomRenk(e.target.value)}
                    placeholder="Rengi yazınız..."
                    className={`${inputCls} mt-2`}
                  />
                )}
              </div>
            </div>

            <div className="space-y-3.5 min-w-0">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
                {recordsStatus !== 'idle' && (
                  <p
                    className={`rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold border ${
                      recordsStatus === 'loaded'
                        ? 'bg-teal-50 border-teal-200 text-teal-800'
                        : recordsStatus === 'loading'
                        ? 'bg-slate-50 border-slate-200 text-slate-600'
                        : recordsStatus === 'error'
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {recordsStatus === 'loaded'
                      ? `${hasta.trim()} — mevcut ağız durumu şemaya işlendi (${patientRecords.length} kayıt). Dişleri bunun üzerinden seçebilirsiniz.`
                      : recordsStatus === 'loading'
                      ? 'Hastanın mevcut ağız durumu yükleniyor...'
                      : recordsStatus === 'error'
                      ? 'Hastanın kayıtları yüklenemedi.'
                      : 'Bu hastanın henüz işlenmiş bir kaydı yok.'}
                  </p>
                )}
                <Odontogram
                  mode="interactive"
                  size="lg"
                  showQuadrants
                  odontogramMap={odontogramMap}
                  selectedTeeth={selectedTeeth}
                  selectedArch={selectedArch}
                  showPrimaryTeeth={showPrimaryTeeth}
                  onTogglePrimary={() => setShowPrimaryTeeth((v) => !v)}
                  onToggleTooth={handleToggleTooth}
                  onSelectArch={handleSelectArch}
                  onClearTeeth={handleClearTeeth}
                />
                <input
                  type="text"
                  value={disNo}
                  onChange={(e) => {
                    setDisNo(e.target.value);
                    const sel = parseDisSelection(e.target.value);
                    setSelectedArch(sel.arch);
                    setSelectedTeeth(sel.teeth);
                  }}
                  placeholder="Diş No (FDI) — Örn: 24, 25, 26"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-500 outline-none"
                />
              </div>

              {canEditExpects && isAdi && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2.5">
                  <div>
                    <SectionLabel>Labdan Beklenecek İşler</SectionLabel>
                    <p className="text-xs text-amber-800">
                      Laba teslim edildiğinde otomatik olarak &quot;Labdan Beklenen&quot; listesine işlenecek aşamalar:
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {[
                      ...(flow?.gelenItems || []),
                      ...(beklenenler.includes(LAB_KARARI_ITEM) ? [LAB_KARARI_ITEM] : []),
                    ].map((item) => (
                      <label
                        key={item}
                        className="flex items-center gap-2 cursor-pointer select-none rounded-lg bg-white border border-amber-200 px-3 py-2"
                      >
                        <input
                          type="checkbox"
                          checked={beklenenler.includes(item)}
                          onChange={() => toggleBeklenen(item)}
                          className="w-4 h-4 rounded text-teal-600"
                        />
                        <span className="text-xs sm:text-sm font-medium text-slate-700">{item}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">Not (Ekler vb.)</label>
                <textarea
                  rows={3}
                  value={not}
                  onChange={(e) => setNot(e.target.value)}
                  placeholder="Örn: Ölçü + kapanış kaydı gönderildi"
                  className={`${inputCls} resize-y`}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="shrink-0 px-3 sm:px-6 py-3 border-t border-slate-200 bg-slate-50/80 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-5 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition"
          >
            {isOutgoingMode
              ? sendTiming === 'waiting'
                ? 'Gönderim Bekleyenlere Ekle'
                : 'Laba Verildi Olarak Kaydet'
              : 'Kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
}
