import { describe, expect, it } from 'vitest';
import { CERRAHI_ISLEM, hesaplaCerrahiDurum } from '../cerrahi';
import { cerrahiBilgiMetni } from '../cerrahiTalimat';

const kayit = (id, islem) => ({ id, hasta: 'Deneme', tarih: '2026-09-01', islem, disNo: '36', doktorId: 'k', not: '' });
const metin = (...islemler) =>
  cerrahiBilgiMetni({
    item: hesaplaCerrahiDurum({ hasta: 'Deneme', records: islemler.map((i) => kayit(i, i)), todayIso: '2026-09-01' }),
  });

describe('ameliyat sonrası bilgilendirme metni', () => {
  it('kemik grefti yapıldıysa süre 6 ay yazar', () => {
    const m = metin(CERRAHI_ISLEM.implant, CERRAHI_ISLEM.greft);
    expect(m).toContain('Kemik grefti yapıldığı için bu süre en az 6 aydır.');
    expect(m).toContain('aşaması: yaklaşık 01.03.2027');
    expect(m).not.toContain('4,5');
  });

  it('süresi farklı implantlarda en geç biten süreyi yazar', () => {
    const records = [kayit('i', CERRAHI_ISLEM.implant), kayit('g', CERRAHI_ISLEM.greft)];
    records[0].disNo = '36, 46';
    records[1].disNo = '46';
    const m = cerrahiBilgiMetni({ item: hesaplaCerrahiDurum({ hasta: 'Deneme', records, todayIso: '2026-09-01' }) });
    expect(m).toContain('aşaması: yaklaşık 01.03.2027');
  });

  it('dikişli ameliyatta ilk kontrol ameliyattan 1 ay sonradır', () => {
    const m = metin(CERRAHI_ISLEM.implant);
    expect(m).toContain('Dikiş alımı: 08.09.2026 - 11.09.2026 arasında');
    expect(m).toContain('Aylık kontrol: ayda bir, ilki 01.10.2026 civarında');
  });
});
