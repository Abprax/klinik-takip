import { BASKA_HEKIM } from '../lib/cerrahi';
import { useRole } from '../lib/role';
import DoctorSelect from './DoctorSelect';

// İmmediat implantta sorulur: "Çekimi kim yaptı?" Seçilen hekime ayrı "Çekim" kaydı ve primi işlenir
export const getCekimError = (value) => (value ? '' : 'Lütfen "Çekimi kim yaptı?" sorusunu yanıtlayınız.');

/** value: çekimi yapan hekimin id'si; doktor hesabında "Başka hekim" için BASKA_HEKIM */
export default function CekimChoice({ value, onChange, doctors = [], id = 'cekimDoktor', compact = false }) {
  const { isDoctor, doktorId } = useRole();
  return (
    <div className={`rounded-xl border border-rose-200 bg-rose-50/50 ${compact ? 'p-3' : 'p-4'} space-y-2.5`}>
      <span className="block text-sm font-bold text-rose-950">Çekimi kim yaptı? *</span>
      {isDoctor ? (
        // Doktor hesabı başka hekim adına kayıt açamaz
        <div className="grid grid-cols-2 gap-2.5">
          {[
            [doktorId, 'Ben çektim'],
            [BASKA_HEKIM, 'Başka hekim çekti'],
          ].map(([v, etiket]) => (
            <button
              key={etiket}
              type="button"
              aria-pressed={value === v}
              onClick={() => onChange(v)}
              className={`py-2.5 px-3.5 rounded-xl border text-sm font-semibold transition ${
                value === v
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-rose-200 bg-white text-slate-700 hover:border-rose-400'
              }`}
            >
              {etiket}
            </button>
          ))}
        </div>
      ) : (
        <DoctorSelect id={id} label="Çekimi Yapan Hekim" value={value} onChange={onChange} doctors={doctors} />
      )}
      <p className="text-xs text-slate-600">
        {value === BASKA_HEKIM
          ? 'Çekim kaydını ve primini, dişi çeken hekim kendi hesabından ya da yönetici girmeli.'
          : 'Çekim kaydı ve primi bu hekime işlenir. Dişin çekimi zaten kayıtlıysa yenisi açılmaz.'}
      </p>
    </div>
  );
}
