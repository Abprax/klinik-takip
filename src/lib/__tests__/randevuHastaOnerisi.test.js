import { describe, expect, it } from 'vitest';
import { randevuHastaOnerileri } from '../patientNameMatcher';

const hastalar = ['Hüseyin Örnek', 'Deniz Arslan', 'Ümit Deneme', 'Ayşe Kaya', 'Ayşe Kaya (2)', 'Ceren Örnek'];

describe('kayıtlı hastaya bağlanmamış randevu adı', () => {
  it('kayıtlı ad için öneri çıkmaz (Türkçe büyük / küçük harf farkı dahil)', () => {
    expect(randevuHastaOnerileri('HÜSEYİN ÖRNEK', hastalar)).toEqual([]);
    expect(randevuHastaOnerileri(' Ayşe Kaya ', hastalar)).toEqual([]);
  });

  it('yazım farkında ve ada eklenmiş işlem notunda hastayı önerir', () => {
    expect(randevuHastaOnerileri('Hüsein Örnek', hastalar)).toEqual(['Hüseyin Örnek']);
    expect(randevuHastaOnerileri('Deniz Aslan', hastalar)).toEqual(['Deniz Arslan']);
    expect(randevuHastaOnerileri('Ümit Deneme İlk Ölçü', hastalar)).toEqual(['Ümit Deneme']);
  });

  it('aynı adlı hastaların ikisini de gösterir', () => {
    expect(randevuHastaOnerileri('Ayse Kaya', hastalar)).toEqual(['Ayşe Kaya', 'Ayşe Kaya (2)']);
  });

  it('benzemeyen ad ve ad olmayan başlık için öneri çıkmaz', () => {
    expect(randevuHastaOnerileri('Mehmet Yılmaz', hastalar)).toEqual([]);
    expect(randevuHastaOnerileri('Simantasyon', hastalar)).toEqual([]);
    expect(randevuHastaOnerileri(':))', hastalar)).toEqual([]);
  });
});
