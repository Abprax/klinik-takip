import { useEffect, useRef, useState } from 'react';
import { Bell, Check, X } from 'lucide-react';
import { useRole } from '../lib/role';
import { formatDateTR } from '../lib/utils';
import { Cip, DUGME_YESIL } from './BugunOrtak';
import { DoctorBadge } from './DoctorSelect';

/** Program açılınca hatırlatılan notlar. Kapatılan pencere bir sonraki açılışta yeniden gelir. */
export default function NotHatirlatmaModal({ notlar, todayIso, doctors, onComplete, onOpenNotes, onClose }) {
  const { isDoctor, canWrite } = useRole();
  const [mesgulId, setMesgulId] = useState('');
  const pencereRef = useRef(null);

  // Klavye: pencere açılınca odak içeri girer, Tab içeride döner, kapanınca önceki yere döner
  useEffect(() => {
    const onceki = document.activeElement;
    pencereRef.current?.focus();
    return () => onceki?.focus?.();
  }, []);
  const tuslar = (e) => {
    if (e.key === 'Escape') onClose();
    if (e.key !== 'Tab') return;
    const liste = [...pencereRef.current.querySelectorAll('button:not(:disabled)')];
    const ilk = liste[0];
    const son = liste[liste.length - 1];
    if (e.shiftKey && (document.activeElement === ilk || document.activeElement === pencereRef.current)) {
      e.preventDefault();
      son.focus();
    } else if (!e.shiftKey && document.activeElement === son) {
      e.preventDefault();
      ilk.focus();
    }
  };

  const tamamla = async (n) => {
    if (mesgulId) return;
    setMesgulId(n.id);
    try {
      await onComplete(n);
    } finally {
      setMesgulId('');
      // Basılan düğme listeden kalkar; odak pencerede kalsın ki Esc ve Tab çalışsın
      pencereRef.current?.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6">
      <div
        ref={pencereRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="not-hatirlatma-baslik"
        tabIndex={-1}
        onKeyDown={tuslar}
        className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-full flex flex-col border border-slate-100 outline-none"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
          <h3 id="not-hatirlatma-baslik" className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Bell className="w-5 h-5 text-teal-600 shrink-0" aria-hidden="true" />
            Hatırlatmalar
            <span className="font-medium text-slate-500 tabular-nums">{notlar.length}</span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Kapat" className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <ul className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
          {notlar.map((n) => (
            <li key={n.id} className="px-5 py-3 flex items-start gap-3">
              <div className="flex-1 min-w-0 space-y-1">
                {(n.baslik || n.tarih || isDoctor !== Boolean(n.doktorId)) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {n.baslik && <span className="font-semibold text-slate-900 break-words">{n.baslik}</span>}
                    {n.tarih && (
                      <Cip renk={n.tarih < todayIso ? 'kirmizi' : 'sari'}>{n.tarih === todayIso ? 'Bugün' : formatDateTR(n.tarih)}</Cip>
                    )}
                    {!isDoctor && n.doktorId && <DoctorBadge doktorId={n.doktorId} doctors={doctors} />}
                    {isDoctor && !n.doktorId && <Cip>Genel not</Cip>}
                  </div>
                )}
                <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">{n.icerik}</p>
              </div>
              {/* Genel klinik notunu yalnızca yönetici tamamlayabilir */}
              {canWrite(n.doktorId) && (
                <button type="button" disabled={Boolean(mesgulId)} onClick={() => tamamla(n)} className={`${DUGME_YESIL} shrink-0 disabled:opacity-50`}>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Tamamlandı
                </button>
              )}
            </li>
          ))}
        </ul>

        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <button type="button" onClick={onOpenNotes} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition">
            Notlara Git
          </button>
          <button type="button" onClick={onClose} className="px-5 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition">
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
}
