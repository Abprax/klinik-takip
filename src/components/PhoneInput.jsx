import { useMemo } from 'react';
import { formatTurkishPhoneInput, normalizeTurkishPhoneToE164 } from '../lib/whatsappReminderUtils';

const DEFAULT_INPUT_CLS =
  'w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500';

export default function PhoneInput({
  value,
  onChange,
  placeholder = '05XX XXX XX XX',
  className = '',
  showValidation = true,
  disabled = false,
  ...rest
}) {
  const text = value ?? '';
  const info = useMemo(
    () => (showValidation && String(text).trim() ? normalizeTurkishPhoneToE164(text) : null),
    [showValidation, text],
  );
  const invalid = Boolean(info && !info.valid);
  const baseCls = className || DEFAULT_INPUT_CLS;
  const borderCls = invalid ? ' !border-amber-400' : '';

  return (
    <div className="w-full">
      <input
        {...rest}
        type="tel"
        inputMode="tel"
        value={text}
        disabled={disabled}
        onChange={(e) => onChange?.(formatTurkishPhoneInput(e.target.value))}
        placeholder={placeholder}
        className={`${baseCls}${borderCls}`}
      />
      {invalid && (
        <p className="mt-1 text-[11px] leading-tight text-amber-700">{info.reason}</p>
      )}
    </div>
  );
}
