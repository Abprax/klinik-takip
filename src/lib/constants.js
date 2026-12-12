export {
  DEFAULT_TARIFE,
  ENDO_STEPS,
  EXTRA_CERRAHI_PROCEDURES,
  IMPLANT_PLACEMENT_PROCEDURES,
  PROCEDURE_CATEGORIES,
  PROTEZ_3LEVEL,
  PROTEZ_TYPES,
  SESSION_ONLY_STANDARD,
  TARIFF_CATEGORIES,
} from './procedureCatalog';

export const MONTHS_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

export const DAYS_TR = [
  'Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi',
];

export const ARCH_AND_QUADRANT_LABELS = [
  'Tüm Çene (Alt + Üst)',
  'Üst Çene',
  'Alt Çene',
  'Sağ Üst (1. Bölge)',
  'Sol Üst (2. Bölge)',
  'Sol Alt (3. Bölge)',
  'Sağ Alt (4. Bölge)',
];

export const FDI_UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
export const FDI_LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
export const FDI_PRIMARY_UPPER = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
export const FDI_PRIMARY_LOWER = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];

export const SIMAN_OPTIONS = {
  Geçici: ['Cavex', 'Dycal', 'TempBond', 'Diğer'],
  Daimi: ['Polikarboksilat Siman', 'Meron Plus', 'Rezin Siman (RelyX / Panavia)', 'Diğer'],
};

export const FULL_15MIN_SLOTS = (() => {
  const arr = [];
  for (let m = 8 * 60 + 30; m <= 21 * 60 + 30; m += 15) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    arr.push(`${hh}:${mm}`);
  }
  return arr;
})();

export const SCHEDULE_TIME_SLOTS = (() => {
  const arr = [];
  for (let h = 9; h <= 20; h++) {
    const hh = String(h).padStart(2, '0');
    ['00', '15', '30', '45'].forEach((m) => arr.push(`${hh}:${m}`));
  }
  return arr;
})();

export const HOUR_SLOTS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

// Bu türle yüklenen görsel, hastanın konsültasyon kaydına otomatik bağlanır.
export const KONSULTASYON_KAGIDI = 'Konsültasyon Kağıdı';

export const FILM_TYPES = ['Panoramik', 'Periapikal', 'Bitewing', 'CBCT', 'Fotoğraf', KONSULTASYON_KAGIDI];

// Film türüne göre cihaz ölçeği. Panoramik: Carestream CS 8100 / CS Imaging 8.
// DICOM PixelSpacing (0028,0030) = 0.0795660040 mm (sensör 0,1 mm / büyütme 553/440 = 1,2568),
// 2021-2026 tüm PX dosyalarında aynı. Orijinal film ~2800 x 1316 piksel.
// Yüklenen filmler küçültüldüğü için ölçek YÜKSEKLİKTEN hesaplanır (yarım kalan çekimlerde
// genişlik azalır, yükseklik değişmez): mm/piksel = mmPikselDogal * dogalYukseklik / görüntü yüksekliği.
// Ortalama değerdir; panoramikte büyütme bölgeye/duruşa göre değişir (özellikle yatay) → "yaklaşık".
export const FILM_CIHAZ_OLCEKLERI = {
  Panoramik: { mmPikselDogal: 0.079566004, dogalYukseklik: 1316, dogalGenislik: 2800 },
};

export const IMPLANT_BRANDS = ['OMNIcon', 'Venüs', 'Medigma', 'Straumann', 'Osstem', 'Nobel', 'Diğer'];

// Markaların çap / boy listesi (mm). Liste girilen markada ölçü listeden seçilir; girilmeyende elle yazılır.
// Örn: { Osstem: { cap: [3.5, 4, 4.5], boy: [8.5, 10, 11.5] } }
export const IMPLANT_OLCULERI = {};

export const PAYMENT_METHODS = ['Nakit', 'Kredi Kartı', 'Havale / EFT', 'Diğer'];

export const SHIFT_TYPES = ['Sabahçı', 'Akşamcı', 'Tam Gün', 'İzinli'];

export const DOCTOR_TITLES = ['Dt.', 'Uzm. Dt.', 'Dr. Dt.', 'Dr. Öğr. Üyesi', 'Doç. Dr.', 'Prof. Dr.'];

export const DOCTOR_SPECIALTIES = [
  'Genel Diş Hekimi',
  'Ağız, Diş ve Çene Cerrahisi',
  'Endodonti',
  'Protez (Protetik Diş Tedavisi)',
  'Periodontoloji',
  'Ortodonti',
  'Pedodonti',
  'Restoratif Diş Tedavisi',
];

export const DOCTOR_COLORS = [
  { id: 'teal', label: 'Turkuaz', dot: 'bg-teal-500', bg: 'bg-teal-50', text: 'text-teal-800', border: 'border-teal-200', ring: 'ring-teal-500' },
  { id: 'indigo', label: 'İndigo', dot: 'bg-indigo-500', bg: 'bg-indigo-50', text: 'text-indigo-800', border: 'border-indigo-200', ring: 'ring-indigo-500' },
  { id: 'rose', label: 'Gül', dot: 'bg-rose-500', bg: 'bg-rose-50', text: 'text-rose-800', border: 'border-rose-200', ring: 'ring-rose-500' },
  { id: 'amber', label: 'Kehribar', dot: 'bg-amber-500', bg: 'bg-amber-50', text: 'text-amber-900', border: 'border-amber-200', ring: 'ring-amber-500' },
  { id: 'emerald', label: 'Zümrüt', dot: 'bg-emerald-500', bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', ring: 'ring-emerald-500' },
  { id: 'violet', label: 'Mor', dot: 'bg-violet-500', bg: 'bg-violet-50', text: 'text-violet-800', border: 'border-violet-200', ring: 'ring-violet-500' },
  { id: 'sky', label: 'Mavi', dot: 'bg-sky-500', bg: 'bg-sky-50', text: 'text-sky-800', border: 'border-sky-200', ring: 'ring-sky-500' },
  { id: 'orange', label: 'Turuncu', dot: 'bg-orange-500', bg: 'bg-orange-50', text: 'text-orange-800', border: 'border-orange-200', ring: 'ring-orange-500' },
];
