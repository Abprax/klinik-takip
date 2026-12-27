import { useState } from 'react';
import { AlertTriangle, Check, FlaskConical } from 'lucide-react';
import { useRole } from '../lib/role';
import { formatDateTR } from '../lib/utils';
import { useMedya } from '../lib/useMedya';
import { BAGLANTI, Cip, DUGME_IKON, DUGME_SADE, DUGME_YESIL, Kart, KartBasligi } from './BugunOrtak';

const NOT_SATIR = 6;
const SATIR = 'px-4 sm:px-5 py-1.5 flex items-center gap-3 text-sm';

function LabListesi({ baslik, isler, ilk, dugme }) {
  const [acik, setAcik] = useState(false);
  if (isler.length === 0) return null;
  return (
    <div>
      <h4 className="px-4 sm:px-5 py-1.5 bg-slate-50 text-xs font-semibold text-slate-600 tabular-nums">
        {baslik} ({isler.length})
      </h4>
      <div className="divide-y divide-slate-100">
        {(acik ? isler : isler.slice(0, ilk)).map((lab) => (
          <div key={lab.id} className={SATIR}>
            <div className="flex-1 min-w-0 truncate text-slate-500" title={[lab.hasta, lab.isAdi, lab.lab].filter(Boolean).join(' · ')}>
              <span className="font-semibold text-slate-900">{lab.hasta}</span>{' '}
              {lab.isDelayed && (
                <Cip renk="kirmizi">
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  Gecikti
                </Cip>
              )}{' '}
              {[lab.isAdi, lab.lab].filter(Boolean).map((m) => `· ${m}`).join(' ')}
            </div>
            {dugme(lab)}
          </div>
        ))}
        {isler.length > ilk && (
          <div className="px-4 sm:px-5 py-0 sm:py-1.5">
            <button type="button" aria-expanded={acik} onClick={() => setAcik((v) => !v)} className={BAGLANTI}>
              {acik ? 'Listeyi kısalt' : `+${isler.length - ilk} iş daha`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Hatırlatılan notlar (tarihsizler ve günü gelenler), laba gidecek ve labdan beklenen işler */
export default function LabNotlarKarti({ notlar, todayIso, gidecek, beklenen, hazirSayisi, onCompleteNote, onMarkLabSent, onMarkLabArrived, onSwitchTab }) {
  const { isDoctor, canWrite } = useRole();
  const genis = useMedya('(min-width: 1536px)');
  const bos = notlar.length + gidecek.length + beklenen.length + hazirSayisi === 0;
  return (
    <Kart>
      <KartBasligi Icon={FlaskConical} baslik="Laboratuvar &amp; Notlar">
        <button type="button" onClick={() => onSwitchTab('lab')} className={BAGLANTI}>
          Lab →
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" onClick={() => onSwitchTab('notlar')} className={BAGLANTI}>
          Notlar →
        </button>
      </KartBasligi>
      <div className="divide-y divide-slate-100">
        {notlar.slice(0, NOT_SATIR).map((n) => {
          const gecikti = Boolean(n.tarih) && n.tarih < todayIso;
          return (
            <div key={n.id} className={`${SATIR} border-l-[3px] ${gecikti ? 'border-l-rose-500' : n.tarih ? 'border-l-amber-400' : 'border-l-slate-300'}`}>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  {n.tarih && (
                    <Cip renk={gecikti ? 'kirmizi' : 'sari'}>
                      {gecikti && <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />}
                      {gecikti ? `Gecikti ${formatDateTR(n.tarih).slice(0, 5)}` : 'Bugün'}
                    </Cip>
                  )}
                  <span className="truncate font-semibold text-slate-900">{n.baslik || 'Not'}</span>
                  {isDoctor && !n.doktorId && <Cip>Genel not</Cip>}
                </div>
                {n.icerik && <div className="truncate text-slate-500" title={n.icerik}>{n.icerik}</div>}
              </div>
              {canWrite(n.doktorId) && (
                <button type="button" onClick={() => onCompleteNote?.(n)} aria-label="Notu tamamla" title="Notu tamamla" className={`${DUGME_SADE} ${DUGME_IKON} shrink-0`}>
                  <Check className="w-4 h-4" />
                </button>
              )}
            </div>
          );
        })}
        {notlar.length > NOT_SATIR && (
          <div className="px-4 sm:px-5 py-0 sm:py-1.5">
            <button type="button" onClick={() => onSwitchTab('notlar')} className={BAGLANTI}>
              +{notlar.length - NOT_SATIR} not daha →
            </button>
          </div>
        )}
        <LabListesi
          baslik="Gönderilecek"
          isler={gidecek}
          ilk={genis ? 4 : 3}
          dugme={(lab) => (
            <button type="button" onClick={() => onMarkLabSent?.(lab)} className={`${DUGME_SADE} shrink-0`}>
              Laba Verildi
            </button>
          )}
        />
        <LabListesi
          baslik="Labdan Beklenen"
          isler={beklenen}
          ilk={genis ? 5 : 3}
          dugme={(lab) => (
            <button type="button" onClick={() => onMarkLabArrived?.(lab)} className={`${DUGME_YESIL} shrink-0`}>
              Geldi
            </button>
          )}
        />
        {hazirSayisi > 0 && (
          <button
            type="button"
            onClick={() => onSwitchTab('lab')}
            title="Hastaya haber verilecek ya da sonraki aşamayı bekleyen işler"
            className="w-full min-h-11 px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 bg-teal-50 hover:bg-teal-100 text-sm font-semibold text-teal-800 transition"
          >
            <span>Klinikte hazır: {hazirSayisi} iş</span>
            <span>Lab →</span>
          </button>
        )}
        {bos && <p className="px-4 sm:px-5 py-4 text-sm text-slate-500">Bekleyen lab işi ya da not yok.</p>}
      </div>
    </Kart>
  );
}
