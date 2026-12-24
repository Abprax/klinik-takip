import DoctorSelect from './DoctorSelect';

// Cerrahi işlemin sonunda sorulur: "Dikiş atıldı mı?" Evet → atan hekim (ayrı "Sütür Atma" kaydı olur), Hayır → nota yazılır
export const EMPTY_DIKIS = { answer: '', doktorId: '' };

export function getDikisError(value) {
  if (value?.answer !== 'Evet' && value?.answer !== 'Hayır') return 'Lütfen "Dikiş atıldı mı?" sorusunu yanıtlayınız.';
  if (value.answer === 'Evet' && !value.doktorId) return 'Lütfen dikişi atan hekimi seçiniz.';
  return '';
}

/** varsayilanDoktorId: işlemi yapan hekim; "Evet" denince seçili gelir, değiştirilebilir */
export default function DikisChoice({ value, onChange, doctors = [], varsayilanDoktorId = '', id = 'dikisDoktor', compact = false }) {
  const v = value || EMPTY_DIKIS;
  return (
    <div className={`rounded-xl border border-indigo-200 bg-indigo-50/50 ${compact ? 'p-3' : 'p-4'} space-y-2.5`}>
      <span className="block text-sm font-bold text-indigo-950">Dikiş atıldı mı? *</span>
      <div className="grid grid-cols-2 gap-2.5">
        {['Evet', 'Hayır'].map((ans) => (
          <button
            key={ans}
            type="button"
            aria-pressed={v.answer === ans}
            onClick={() =>
              onChange(ans === 'Evet' ? { answer: ans, doktorId: v.doktorId || varsayilanDoktorId } : { ...EMPTY_DIKIS, answer: ans })
            }
            className={`py-2.5 px-3.5 rounded-xl border text-sm font-semibold transition ${
              v.answer === ans
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-indigo-200 bg-white text-slate-700 hover:border-indigo-400'
            }`}
          >
            {ans}
          </button>
        ))}
      </div>
      {v.answer === 'Evet' && (
        <DoctorSelect
          id={id}
          label="Dikişi Atan Hekim"
          value={v.doktorId}
          onChange={(doktorId) => onChange({ ...v, doktorId })}
          doctors={doctors}
        />
      )}
    </div>
  );
}
