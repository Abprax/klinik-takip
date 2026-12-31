import { tutarAyikla, tutarGoster, tutarImleci } from '../lib/money';

/**
 * Tutar alanı: yazarken binlik nokta koyar (150.000), böylece 15 bin ile 150 bin karışmaz.
 * value / onChange noktasız sayı metnidir ("150000", "150000.5", ""), Number() ile okunur.
 *  vurgulu: ödeme alanlarının büyük ve kalın yazısı (yüksekliği yanındaki text-sm alanlarla aynı kalır);
 *  kendi yazı boyutu olan alanlar false verir
 */
export default function TutarInput({ value, onChange, className = '', vurgulu = true, ...rest }) {
  const degistir = (e) => {
    const el = e.target;
    const onundeki = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/[^\d,]/g, '').length;
    const sayi = tutarAyikla(el.value);
    // Metin burada yazılır: React aynı metni yeniden yazmaz, imleç de sona atlamaz
    el.value = tutarGoster(sayi);
    const yer = tutarImleci(el.value, onundeki);
    el.setSelectionRange(yer, yer);
    onChange(sayi);
  };
  // "150000.50" yapıştırılırsa nokta kuruş ayracıdır
  const yapistir = (e) => {
    const metin = e.clipboardData.getData('text').replace(/[\s₺]/g, '');
    if (!/^\d+\.\d{1,2}$/.test(metin)) return;
    e.preventDefault();
    onChange(tutarAyikla(metin.replace('.', ',')));
  };
  return (
    <input
      autoComplete="off"
      {...rest}
      type="text"
      inputMode="decimal"
      value={tutarGoster(value)}
      onChange={degistir}
      onPaste={yapistir}
      className={vurgulu ? `${className} !text-base !leading-5 font-bold tabular-nums tracking-wide` : className}
    />
  );
}
