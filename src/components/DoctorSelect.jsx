import { useEffect } from 'react';
import { Lock, Stethoscope } from 'lucide-react';
import { useDefter } from '../lib/gorunum';
import { useRole } from '../lib/role';
import { formatDoctorName, getDoctorColorStyles, isUzmanHekim } from '../lib/utils';

export function DoctorBadge({ doktorId, doctors = [], size = 'sm' }) {
  const doc = (doctors || []).find((d) => d.id === doktorId);
  const defter = useDefter();
  if (defter) return <span className="text-sm df-mut">{doc ? formatDoctorName(doc) : 'Hekim atanmamış'}</span>;
  if (!doc) {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium bg-slate-100 text-slate-500 border border-slate-200 ${
          size === 'md' ? 'text-xs' : 'text-[11px]'
        }`}
      >
        Hekim Atanmadı
      </span>
    );
  }
  const st = getDoctorColorStyles(doc.renk);
  const pad =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[10px]'
      : size === 'md'
      ? 'px-2 py-0.5 text-xs'
      : 'px-2 py-0.5 text-[11px]';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md font-semibold border ${pad} ${st.bg} ${st.text} ${st.border}`}>
      <span className={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} />
      <span className="truncate">{formatDoctorName(doc)}</span>
    </span>
  );
}

export default function DoctorSelect({
  id = 'doktorSelect',
  label = 'Hekim',
  value = '',
  onChange,
  doctors = [],
  includeAllOption = false,
  allLabel = 'Tüm Hekimler',
  includeEmptyOption = true,
  emptyLabel = 'Hekim Seçiniz...',
  onlyActive = true,
  className = '',
  disabled = false,
  size = 'md',
}) {
  const role = useRole();
  // Doktor hesabında form seçicisi kendi adına kilitlidir (liste filtreleri serbest kalır).
  const lockedToSelf = role.isDoctor && !includeAllOption && Boolean(role.doktorId);
  useEffect(() => {
    if (lockedToSelf && value !== role.doktorId) onChange?.(role.doktorId);
  }, [lockedToSelf, value, role.doktorId, onChange]);
  const baseList = onlyActive
    ? (doctors || []).filter((d) => d.aktif !== false || d.id === value)
    : doctors || [];
  const list = lockedToSelf ? (doctors || []).filter((d) => d.id === role.doktorId) : baseList;
  const isLg = size === 'lg';
  const uzmanlar = list.filter(isUzmanHekim);
  const genel = list.filter((d) => !isUzmanHekim(d));
  const secenek = (d) => (
    <option key={d.id} value={d.id}>
      {formatDoctorName(d)} {d.uzmanlik ? `— ${d.uzmanlik}` : ''}
      {d.aktif === false ? ' (Pasif)' : ''}
    </option>
  );

  return (
    <div>
      {label && (
        <label
          htmlFor={id}
          className={
            isLg
              ? 'block text-sm font-semibold text-slate-700 mb-1.5'
              : 'block text-xs font-semibold text-slate-600 mb-1'
          }
        >
          <span className={`inline-flex items-center ${isLg ? 'gap-1.5' : 'gap-1'}`}>
            <Stethoscope className={isLg ? 'w-4 h-4 text-teal-600' : 'w-3.5 h-3.5 text-teal-600'} />
            {label}
            {lockedToSelf && <Lock className="w-3 h-3 text-slate-400" aria-label="Kendi adınıza kilitli" />}
          </span>
        </label>
      )}
      <select
        id={id}
        value={lockedToSelf ? role.doktorId : value}
        disabled={disabled || lockedToSelf}
        onChange={(e) => onChange?.(e.target.value)}
        className={
          className ||
          (isLg
            ? 'w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-base text-slate-900 focus:bg-white focus:border-teal-500 outline-none'
            : 'w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none')
        }
      >
        {includeAllOption && <option value="ALL">{allLabel}</option>}
        {includeEmptyOption && !includeAllOption && !lockedToSelf && <option value="">{emptyLabel}</option>}
        {genel.map(secenek)}
        {uzmanlar.length > 0 && genel.length > 0 ? (
          <optgroup label="Uzman Hekimler">{uzmanlar.map(secenek)}</optgroup>
        ) : (
          uzmanlar.map(secenek)
        )}
      </select>
    </div>
  );
}
