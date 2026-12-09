// Kliniğin tüm ekranlarında (Hızlı İşlem, Kayıt Düzenleme, Revize, Randevu, Tedavi Planı, Tarife)
// tek tip olarak kullanılan detaylı ve kategorilendirilmiş diş hekimliği işlem kataloğu.

export const TOMOGRAFI_REFERRAL_NOTE = 'Hasta tomografiye yönlendirildi.';

export const KANAL_USTU_DOLGU_ISLEM = 'Kanal Üstü Dolgu';

export function isKanalUstuDolguProcedure(islemName) {
  return String(islemName || '').trim().toLocaleLowerCase('tr-TR') === 'kanal üstü dolgu';
}

export const PROCEDURE_CATEGORIES = [
  { id: 'Muayene & Teşhis', label: 'Muayene & Teşhis', color: 'sky', order: 1 },
  { id: 'Koruyucu & Pedodonti', label: 'Koruyucu & Pedodonti', color: 'emerald', order: 2 },
  { id: 'Restoratif / Tedavi', label: 'Restoratif / Tedavi', color: 'teal', order: 3 },
  { id: 'Endodonti', label: 'Endodonti', color: 'rose', order: 4 },
  { id: 'Periodontoloji', label: 'Periodontoloji', color: 'lime', order: 5 },
  { id: 'Cerrahi & İmplantoloji', label: 'Cerrahi & İmplantoloji', color: 'indigo', order: 6 },
  { id: 'Protez', label: 'Protez', color: 'amber', order: 7 },
  { id: 'Ortodonti', label: 'Ortodonti', color: 'violet', order: 8 },
  { id: 'Dış Hasta & Diğer', label: 'Dış Hasta & Diğer', color: 'slate', order: 9 },
];

export const TARIFF_CATEGORIES = PROCEDURE_CATEGORIES.map((c) => c.id);

export const EXTRA_CERRAHI_PROCEDURES = [
  'Kapalı Sinüs Lifting',
  'Açık Sinüs Lifting',
  'Kemik Grefti',
  'Kemik Grefti ve Membran',
  'Gömülü Diş Çekimi (Mukoza Retansiyonlu)',
  'Gömülü Diş Çekimi (Kemik Retansiyonlu)',
  'Kök Artığı / Komplike Çekim',
  'Apikal Rezeksiyon',
  'Kist Enükleasyonu',
  'Frenektomi',
  'Alveoloplasti / Kemik Düzeltme',
];

export const IMPLANT_PLACEMENT_PROCEDURES = [
  'İmplant Yerleştirme',
  'İmmediat İmplant Yerleştirme',
];

export const ENDO_STEPS = [
  { name: 'Kanal Başlangıcı (Ekstirpasyon & Pulpa Açımı)', label: '1. Kanal Başlangıcı (Ekstirpasyon & Pulpa Açımı)', paid: false, seansBazli: false },
  { name: 'Kanal Ara Seansı (Biyomekanik Preparasyon)', label: '2. Kanal Ara Seansı (Biyomekanik Preparasyon)', paid: false, seansBazli: false },
  { name: 'Kanal İçi Pansuman / İlaç Değişimi', label: '3. Kanal İçi Pansuman / İlaç Değişimi', paid: false, seansBazli: false },
  { name: 'Kanal Dolumu (Obturasyon)', label: '4. Kanal Dolumu (Obturasyon)', paid: true, seansBazli: false },
  { name: 'Kanal Dolumu — Tek Kanallı (Obturasyon)', label: '4a. Kanal Dolumu — Tek Kanallı (Obturasyon)', paid: true, seansBazli: false },
  { name: 'Kanal Dolumu — Çok Kanallı (Obturasyon)', label: '4b. Kanal Dolumu — Çok Kanallı (Obturasyon)', paid: true, seansBazli: false },
  { name: 'Kanal Tedavisi Yenileme (Retreatment)', label: '5. Kanal Tedavisi Yenileme (Retreatment)', paid: true, seansBazli: false },
  { name: 'Apeksifikasyon / MTA Tıkaç', label: '6. Apeksifikasyon / MTA Tıkaç', paid: true, seansBazli: false },
  { name: 'Kırık Alet Çıkarımı', label: '7. Kırık Alet Çıkarımı', paid: true, seansBazli: false },
  { name: 'Fiber Post / Vidalı Post Uygulaması', label: '8. Fiber Post / Vidalı Post Uygulaması', paid: true, seansBazli: false },
  { name: 'İnternal Beyazlatma (Devital)', label: '9. İnternal Beyazlatma (Devital)', paid: true, seansBazli: false },
];

export const PROTEZ_TYPES = {
  sabit: [
    'Porselen Kron / Köprü',
    'Zirkon Kron / Köprü',
    'Monolitik Zirkon Kron / Köprü',
    'E-max / Tam Seramik Kron',
    'Porselen Lamine Veneer',
  ],
  implant: [
    'İmplant Üstü Porselen',
    'İmplant Üstü Zirkon',
    'İmplant Üstü Monolitik Zirkon',
    'İmplant Üstü Hibrit / All-on-4',
  ],
  hareketli: [
    'Total Protez',
    'Vakumlu Total Protez',
    'Parsiyel Protez',
    'Hassas Tutuculu (Çıtçıtlı) Protez',
    'Gece Plağı / Bruksizm Splinti',
    'Geçici / İmmediat Protez',
  ],
};

export const PROTEZ_3LEVEL = [
  {
    title: '1. Diş Destekli Sabit Protez (Kron / Köprü)',
    sub: 'sabit',
    materials: [
      {
        name: 'Porselen Kron / Köprü',
        displayLabel: 'a) Porselen (Kron / Köprü)',
        stages: [
          '1. Preparasyon (Diş Kesimi)',
          '2. Ölçü',
          '3. Geçici Kron / Köprü Yapımı ve Simantasyonu',
          '4. Metal Altyapı Provası',
          '5. Dentin Provası',
          '6. Glaze / Bitim ve Simantasyon (Teslim)',
          '7. Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'Zirkon Kron / Köprü',
        displayLabel: 'b) Zirkon (Kron / Köprü)',
        stages: [
          '1. Preparasyon (Diş Kesimi)',
          '2. Ölçü',
          '3. Geçici Kron / Köprü Yapımı ve Simantasyonu',
          '4. Zirkonya Altyapı Provası',
          '5. Dentin Provası',
          '6. Glaze / Bitim ve Simantasyon (Teslim)',
          '7. Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'Monolitik Zirkon Kron / Köprü',
        displayLabel: 'c) Monolitik Zirkon (Kron / Köprü)',
        stages: [
          '1. Preparasyon (Diş Kesimi)',
          '2. Ölçü',
          '3. Geçici Kron / Köprü Yapımı ve Simantasyonu',
          '4. Monolitik Zirkon Provası (Kontur / Dentin)',
          '5. Glaze / Bitim ve Simantasyon (Teslim)',
          '6. Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'E-max / Tam Seramik Kron',
        displayLabel: 'd) E-max / Tam Seramik Kron',
        stages: [
          '1. Preparasyon (Diş Kesimi)',
          '2. Ölçü',
          '3. Geçici Protez Simantasyonu',
          '4. Prova',
          '5. Glaze / Bitim ve Simantasyon (Teslim)',
          '6. Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'Porselen Lamine Veneer',
        displayLabel: 'e) Porselen Lamine Veneer',
        stages: [
          '1. Mock-up / Tasarım',
          '2. Preparasyon',
          '3. Ölçü',
          '4. Geçici Veneer',
          '5. Prova ve Simantasyon (Teslim)',
          '6. Protez Yükseklik Kontrolü',
        ],
      },
    ],
  },
  {
    title: '2. İmplant Destekli Sabit Protez',
    sub: 'implant',
    materials: [
      {
        name: 'İmplant Üstü Porselen',
        displayLabel: 'a) İmplant Üstü Porselen',
        stages: [
          '1. İyileşme Başlığı (Gingiva Former) Açma / Takma',
          '2. İmplant Üstü 1. Ölçü (Ölçü Postu ile)',
          '3. Abutment Seçimi ve 2. Ölçü',
          '4. İmplant Üstü Metal Altyapı Provası',
          '5. İmplant Üstü Dentin Provası',
          '6. İmplant Üstü Simantasyon / Vidalama ve Teslim',
          '7. İmplant Üstü Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'İmplant Üstü Zirkon',
        displayLabel: 'b) İmplant Üstü Zirkon',
        stages: [
          '1. İyileşme Başlığı (Gingiva Former) Açma / Takma',
          '2. İmplant Üstü 1. Ölçü (Ölçü Postu ile)',
          '3. Abutment Seçimi ve 2. Ölçü',
          '4. İmplant Üstü Zirkonya Altyapı Provası',
          '5. İmplant Üstü Dentin Provası',
          '6. İmplant Üstü Simantasyon / Vidalama ve Teslim',
          '7. İmplant Üstü Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'İmplant Üstü Monolitik Zirkon',
        displayLabel: 'c) İmplant Üstü Monolitik Zirkon',
        stages: [
          '1. İyileşme Başlığı (Gingiva Former) Açma / Takma',
          '2. İmplant Üstü 1. Ölçü (Ölçü Postu ile)',
          '3. Abutment Seçimi ve 2. Ölçü',
          '4. İmplant Üstü Monolitik Zirkon Provası',
          '5. İmplant Üstü Simantasyon / Vidalama ve Teslim',
          '6. İmplant Üstü Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'İmplant Üstü Hibrit / All-on-4',
        displayLabel: 'd) İmplant Üstü Hibrit / All-on-4',
        stages: [
          '1. İyileşme Başlığı / Multi-Unit Açma',
          '2. İmplant Üstü 1. Ölçü (Ölçü Postu ile)',
          '3. İmplant Üstü 2. Ölçü (Bar / Abutment Ölçüsü)',
          '4. İmplant Üstü Dişli Prova',
          '5. İmplant Üstü Dentin Prova & Teslim',
          '6. İmplant Üstü Protez Yükseklik Kontrolü',
        ],
      },
    ],
  },
  {
    title: '3. Hareketli Protez',
    sub: 'hareketli',
    materials: [
      {
        name: 'Total Protez',
        displayLabel: 'a) Total Protez',
        stages: [
          '1. 1. Ölçü (Metal Kaşık ile)',
          '2. 2. Ölçü (Kişisel Kaşık ile Fonksiyonel Ölçü)',
          '3. Kapanış / Dikey Boyut Kaydı (Mum Duvar)',
          '4. Dişli Prova',
          '5. Protez Uyumlama ve Teslim',
          '6. Vuruk Alma / Kontrol',
        ],
      },
      {
        name: 'Vakumlu Total Protez',
        displayLabel: 'b) Vakumlu Total Protez',
        stages: [
          '1. 1. Ölçü (Fabrikasyon Kaşık ile)',
          '2. 2. Ölçü (Kişisel Kaşık & Kenar Şekillendirme)',
          '3. Kapanış / Dikey Boyut Kaydı (Mum Duvar)',
          '4. Dişli Prova',
          '5. Vakumlu Total Protez Uyumlama ve Teslim',
          '6. Vuruk Alma / Kontrol',
        ],
      },
      {
        name: 'Parsiyel Protez',
        displayLabel: 'c) Parsiyel Protez',
        stages: [
          '1. 1. Ölçü (Metal Kaşık ile)',
          '2. 2. Ölçü (Kişisel Kaşık ile)',
          '3. Metal İskelet Provası',
          '4. Kapanış / Dikey Boyut Kaydı',
          '5. Dişli Prova',
          '6. Protez Uyumlama ve Teslim',
          '7. Vuruk Alma / Kontrol',
        ],
      },
      {
        name: 'Hassas Tutuculu (Çıtçıtlı) Protez',
        displayLabel: 'd) Hassas Tutuculu (Çıtçıtlı) Protez',
        stages: [
          '1. 1. Ölçü (Metal Kaşık ile)',
          '2. 2. Ölçü (Kişisel Kaşık ile)',
          '3. İskelet Provası',
          '4. Dişli Prova',
          '5. Protez Uyumlama ve Teslim',
          '6. Vuruk Alma / Kontrol',
        ],
      },
      {
        name: 'Gece Plağı / Bruksizm Splinti',
        displayLabel: 'e) Gece Plağı / Bruksizm Splinti',
        stages: ['1. Ölçü', '2. Protez Uyumlama ve Teslim', '3. Kontrol / Uyumlama'],
      },
      {
        name: 'Geçici / İmmediat Protez',
        displayLabel: 'f) Geçici / İmmediat Protez',
        stages: ['1. Ölçü', '2. Protez Uyumlama ve Teslim', '3. Vuruk Alma / Kontrol'],
      },
    ],
  },
];

// Güncel Tarife Kataloğu (75 standart işlem)
export const DEFAULT_TARIFE = [
  // 1. Muayene & Teşhis (4)
  { islem_adi: 'İlk Muayene & Teşhis', kategori: 'Muayene & Teşhis', alt_kategori: 'Muayene', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Kontrol Muayenesi', kategori: 'Muayene & Teşhis', alt_kategori: 'Muayene', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Konsültasyon', kategori: 'Muayene & Teşhis', alt_kategori: 'Muayene', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: '3D Tomografi (CBCT)', kategori: 'Muayene & Teşhis', alt_kategori: 'Merkeze Yönlendirme', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },

  // 2. Koruyucu & Pedodonti (9)
  { islem_adi: 'Fissür Örtücü (Sealant)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Koruyucu', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Topikal Flor Uygulaması', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Koruyucu', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Yer Tutucu (Sabit)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Yer Tutucu (Hareketli)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Süt Dişi Dolgusu (Kompomer/Kompozit)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Süt Dişi Amputasyonu (Pulpotomi)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Süt Dişi Kanal Tedavisi (Pulpektomi)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Süt Dişi Çekimi', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Paslanmaz Çelik Kron (PÇK)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },

  // 3. Restoratif / Tedavi (11)
  { islem_adi: 'Dolgu', kategori: 'Restoratif / Tedavi', alt_kategori: 'Kompozit Dolgu', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kanal Üstü Dolgu', kategori: 'Restoratif / Tedavi', alt_kategori: 'Kompozit Dolgu', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Estetik Dolgu', kategori: 'Restoratif / Tedavi', alt_kategori: 'Estetik Restorasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Diastema Kapatma (Kompozit Bonding)', kategori: 'Restoratif / Tedavi', alt_kategori: 'Estetik Restorasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kompozit Lamine Veneer', kategori: 'Restoratif / Tedavi', alt_kategori: 'Estetik Restorasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Beyazlatma (Bleaching)', kategori: 'Restoratif / Tedavi', alt_kategori: 'Estetik Restorasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Kuafaj (Direkt / İndirekt)', kategori: 'Restoratif / Tedavi', alt_kategori: 'Vital Pulpa', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'İnley / Onley Restorasyon', kategori: 'Restoratif / Tedavi', alt_kategori: 'İndirekt Restorasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Geçici Dolgu / Pansuman', kategori: 'Restoratif / Tedavi', alt_kategori: 'Diğer', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Dolgu Tamiri / Polisaj', kategori: 'Restoratif / Tedavi', alt_kategori: 'Diğer', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Dolgu Yükseklik Kontrolü / Oklüzal Uyumlama', kategori: 'Restoratif / Tedavi', alt_kategori: 'Kontrol & Uyumlama', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },

  // 4. Endodonti (8)
  { islem_adi: 'Kanal', kategori: 'Endodonti', alt_kategori: 'Kanal Tedavisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kanal Dolumu — Tek Kanallı (Obturasyon)', kategori: 'Endodonti', alt_kategori: 'Kanal Tedavisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kanal Dolumu — Çok Kanallı (Obturasyon)', kategori: 'Endodonti', alt_kategori: 'Kanal Tedavisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kanal Tedavisi Yenileme (Retreatment)', kategori: 'Endodonti', alt_kategori: 'İleri Endodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Apeksifikasyon / MTA Tıkaç', kategori: 'Endodonti', alt_kategori: 'İleri Endodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kırık Alet Çıkarımı', kategori: 'Endodonti', alt_kategori: 'İleri Endodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Fiber Post / Vidalı Post Uygulaması', kategori: 'Endodonti', alt_kategori: 'Post & Core', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'İnternal Beyazlatma (Devital)', kategori: 'Endodonti', alt_kategori: 'Estetik Endo', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },

  // 5. Periodontoloji (6)
  { islem_adi: 'Detpol (Diş Taşı Temizliği & Polisaj)', kategori: 'Periodontoloji', alt_kategori: 'Temel Perio', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Subgingival Küretaj (Bölge)', kategori: 'Periodontoloji', alt_kategori: 'Cerrahi Olmayan Perio', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Gingivektomi / Gingivoplasti', kategori: 'Periodontoloji', alt_kategori: 'Perio Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Flep Operasyonu (Bölge)', kategori: 'Periodontoloji', alt_kategori: 'Perio Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kuron Boyu Uzatma', kategori: 'Periodontoloji', alt_kategori: 'Perio Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Periodontal Splint (Diş Sabitleme)', kategori: 'Periodontoloji', alt_kategori: 'Splintleme', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },

  // 6. Cerrahi & İmplantoloji (15)
  { islem_adi: 'Çekim', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Diş Çekimi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kök Artığı / Komplike Çekim', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Diş Çekimi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Gömülü Diş Çekimi (Mukoza Retansiyonlu)', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Gömülü Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Gömülü Diş Çekimi (Kemik Retansiyonlu)', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Gömülü Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'İmplant Yerleştirme', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İmplantoloji', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'İmmediat İmplant Yerleştirme', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İmplantoloji', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kapalı Sinüs Lifting', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Açık Sinüs Lifting', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kemik Grefti', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kemik Grefti ve Membran', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Apikal Rezeksiyon', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Ağız Cerrahisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kist Enükleasyonu', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Ağız Cerrahisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Frenektomi', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Yumuşak Doku Cerrahisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Alveoloplasti / Kemik Düzeltme', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Preprotetik Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Alveolit Pansumanı / Dikiş Alımı', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Kontrol & Bakım', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },

  // 7. Protez (12)
  { islem_adi: 'Porselen', kategori: 'Protez', alt_kategori: 'Sabit Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Zirkon', kategori: 'Protez', alt_kategori: 'Sabit Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Monolitik Zirkon', kategori: 'Protez', alt_kategori: 'Sabit Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'E-max / Tam Seramik', kategori: 'Protez', alt_kategori: 'Sabit Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Total', kategori: 'Protez', alt_kategori: 'Hareketli Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Vakumlu Total', kategori: 'Protez', alt_kategori: 'Hareketli Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Parsiyel', kategori: 'Protez', alt_kategori: 'Hareketli Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Gece Plağı', kategori: 'Protez', alt_kategori: 'Aparey', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Simantasyon', kategori: 'Protez', alt_kategori: 'Simantasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Protez Tamiri / Kırık Onarımı', kategori: 'Protez', alt_kategori: 'Tamir & Bakım', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Protez Besleme (Reline)', kategori: 'Protez', alt_kategori: 'Tamir & Bakım', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Protez Yükseklik Kontrolü / Oklüzal Uyumlama', kategori: 'Protez', alt_kategori: 'Kontrol & Bakım', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },

  // 8. Ortodonti (8)
  { islem_adi: 'Ortodontik Muayene & Analiz', kategori: 'Ortodonti', alt_kategori: 'Teşhis', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Sabit Ortodontik Tedavi (Metal Braket)', kategori: 'Ortodonti', alt_kategori: 'Sabit Ortodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Sabit Ortodontik Tedavi (Estetik Braket)', kategori: 'Ortodonti', alt_kategori: 'Sabit Ortodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Şeffaf Plak (Aligner) Tedavisi', kategori: 'Ortodonti', alt_kategori: 'Şeffaf Plak', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Ortodontik Aylık Kontrol / Aktivasyon', kategori: 'Ortodonti', alt_kategori: 'Kontrol', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Braket Sökümü (Debonding)', kategori: 'Ortodonti', alt_kategori: 'Pekiştirme', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Pekiştirme Apareyi (Retainer)', kategori: 'Ortodonti', alt_kategori: 'Pekiştirme', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Braket Kopması / Tel Tamiri', kategori: 'Ortodonti', alt_kategori: 'Acil', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },

  // 9. Dış Hasta & Diğer (3)
  { islem_adi: 'Dış Hasta Simantasyonu', kategori: 'Dış Hasta & Diğer', alt_kategori: 'Dış Hasta', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Acil Müdahale / Ağrı Giderme', kategori: 'Dış Hasta & Diğer', alt_kategori: 'Acil', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Sütür Atma / Kanama Kontrolü', kategori: 'Dış Hasta & Diğer', alt_kategori: 'Acil', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
];

export const SESSION_ONLY_STANDARD = DEFAULT_TARIFE.filter((t) => t.seans_bazli).map((t) => t.islem_adi);

export function normalizeCategoryName(cat) {
  const c = String(cat || '').trim();
  if (!c) return 'Dış Hasta & Diğer';
  const low = c.toLocaleLowerCase('tr-TR');
  if (low === 'cerrahi' || low.includes('implant')) return 'Cerrahi & İmplantoloji';
  if (low === 'tedavi' || low.includes('restoratif') || low === 'estetik' || low.includes('beyazlatma')) {
    return 'Restoratif / Tedavi';
  }
  if (low === 'koruyucu' || low.includes('pedodonti')) return 'Koruyucu & Pedodonti';
  if (low === 'dış hasta' || low === 'diğer' || low.includes('dış hasta')) return 'Dış Hasta & Diğer';
  const found = PROCEDURE_CATEGORIES.find((p) => p.id.toLocaleLowerCase('tr-TR') === low);
  return found ? found.id : c;
}

export function getCategoryMeta(catName) {
  const normalized = normalizeCategoryName(catName);
  return (
    PROCEDURE_CATEGORIES.find((c) => c.id === normalized) || {
      id: normalized,
      label: normalized,
      color: 'slate',
      order: 99,
    }
  );
}

// Tüm işlem seçiciler (UnifiedProcedurePicker) için veritabanı tarifesini katalogla birleştirir.
export function buildUnifiedProcedureCatalog(tarife = []) {
  const byCategory = new Map();
  PROCEDURE_CATEGORIES.forEach((c) => byCategory.set(c.id, []));

  const defaultByKey = new Map(
    DEFAULT_TARIFE.map((d) => [String(d.islem_adi || '').trim().toLocaleLowerCase('tr-TR'), d])
  );
  const dolguRow = (tarife || []).find(
    (t) => String(t.islemAdi || t.islem_adi || '').trim().toLocaleLowerCase('tr-TR') === 'dolgu'
  );

  const seenNames = new Set();

  const pushItem = (item, isFallback = false) => {
    const cleanName = String(item.islemAdi || item.islem_adi || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLocaleLowerCase('tr-TR');
    if (seenNames.has(key)) return;
    seenNames.add(key);

    const defaultMatch = defaultByKey.get(key);
    const cat = normalizeCategoryName(item.kategori || defaultMatch?.kategori);
    if (!byCategory.has(cat)) byCategory.set(cat, []);

    let birimPrim = Number(item.birimPrim ?? item.birim_prim ?? 0) || 0;
    let hastaUcreti = Number(item.hastaUcreti ?? item.hasta_ucreti ?? 0) || 0;
    if (isFallback && isKanalUstuDolguProcedure(cleanName) && dolguRow) {
      birimPrim = Number(dolguRow.birimPrim ?? dolguRow.birim_prim ?? 0) || 0;
      hastaUcreti = Number(dolguRow.hastaUcreti ?? dolguRow.hasta_ucreti ?? 0) || 0;
    }

    byCategory.get(cat).push({
      val: cleanName,
      label: cleanName,
      kategori: cat,
      altKategori: item.altKategori || item.alt_kategori || defaultMatch?.alt_kategori || 'Genel',
      birimPrim,
      hastaUcreti,
      seansBazli: Boolean(item.seansBazli ?? item.seans_bazli ?? defaultMatch?.seans_bazli),
    });
  };

  // Önce kullanıcının canlı tarife tablosundakiler (güncel fiyat/primlerle)
  (tarife || []).forEach((item) => pushItem(item, false));
  // Eksik kalan standart katalog kalemlerini tamamla
  DEFAULT_TARIFE.forEach((item) => pushItem(item, true));

  return byCategory;
}

export function detectProcedureMeta(islemName, tarife = []) {
  const clean = String(islemName || '').trim();
  const lower = clean.toLocaleLowerCase('tr-TR');
  if (!clean) {
    return {
      islem: '',
      kategori: 'Restoratif / Tedavi',
      isEndo: false,
      isEndoPaid: false,
      isKanalUstuDolgu: false,
      isProtezStage: false,
      isDeliveryStage: false,
      isImplantPlacement: false,
      isMuayene: false,
      isTomografiReferral: false,
      isSessionOnly: false,
      needsSimanQuestion: false,
    };
  }

  const isKanalUstuDolgu = isKanalUstuDolguProcedure(clean);
  const endoStep = ENDO_STEPS.find((s) => s.name.toLocaleLowerCase('tr-TR') === lower);
  const isEndo =
    !isKanalUstuDolgu &&
    (Boolean(endoStep) || lower === 'kanal' || lower.includes('kanal') || lower.includes('retreatment'));
  const isEndoPaid = isEndo ? (endoStep ? endoStep.paid : true) : false;

  const isProtezStage = clean.includes(' — ');
  const stagePart = isProtezStage ? clean.split(' — ')[1] || '' : '';
  const stageLower = stagePart.toLocaleLowerCase('tr-TR');
  const isDentinProva =
    stagePart === 'İmplant Üstü Dentin Prova' ||
    stagePart === 'Dentin Prova' ||
    stageLower.includes('dentin prova');
  const isDeliveryStage = isDentinProva || stageLower.includes('teslim');

  const isImplantPlacement =
    lower === 'implant yerleştirme' || lower === 'immediat implant yerleştirme';

  const isTomografiReferral = lower.includes('tomografi') || lower.includes('cbct');

  const matchedTariff = (tarife || []).find(
    (t) => String(t.islemAdi || '').trim().toLocaleLowerCase('tr-TR') === lower
  );
  const matchedDefault = DEFAULT_TARIFE.find(
    (d) => d.islem_adi.toLocaleLowerCase('tr-TR') === lower
  );

  let kategori = matchedTariff?.kategori || matchedDefault?.kategori || '';
  if (!kategori) {
    if (isEndo) kategori = 'Endodonti';
    else if (
      isProtezStage ||
      lower.includes('protez') ||
      lower.includes('zirkon') ||
      lower.includes('porselen') ||
      lower.includes('simantasyon')
    ) {
      kategori = 'Protez';
    } else if (
      isImplantPlacement ||
      lower.includes('çekim') ||
      lower.includes('sinüs') ||
      lower.includes('greft') ||
      lower.includes('gömülü') ||
      lower.includes('rezeksiyon') ||
      lower.includes('kist')
    ) {
      kategori = 'Cerrahi & İmplantoloji';
    } else if (
      lower.includes('muayene') ||
      lower.includes('konsültasyon') ||
      lower.includes('röntgen') ||
      lower.includes('tomografi') ||
      lower.includes('cbct')
    ) {
      kategori = 'Muayene & Teşhis';
    } else if (lower.includes('detpol') || lower.includes('küretaj') || lower.includes('gingiv') || lower.includes('flep')) {
      kategori = 'Periodontoloji';
    } else if (
      lower.includes('ortodonti') ||
      lower.includes('braket') ||
      lower.includes('plak') ||
      lower.includes('retainer')
    ) {
      kategori = 'Ortodonti';
    } else {
      kategori = 'Restoratif / Tedavi';
    }
  }
  kategori = normalizeCategoryName(kategori);

  const isMuayene =
    lower.includes('muayene') || lower.includes('konsültasyon') || kategori === 'Muayene & Teşhis';

  const isSessionOnly =
    Boolean(matchedTariff?.seansBazli) ||
    Boolean(matchedDefault?.seans_bazli) ||
    SESSION_ONLY_STANDARD.some((s) => s.toLocaleLowerCase('tr-TR') === lower);

  const isSabitOrImplantStage =
    isProtezStage &&
    !clean.startsWith('Total Protez') &&
    !clean.startsWith('Vakumlu Total') &&
    !clean.startsWith('Parsiyel Protez') &&
    !clean.startsWith('Hassas Tutuculu') &&
    !clean.startsWith('Gece Plağı') &&
    !clean.startsWith('Geçici / İmmediat');

  const needsSimanQuestion =
    (isDeliveryStage && isSabitOrImplantStage) ||
    (isSabitOrImplantStage && stageLower.includes('simantasyon') && !stageLower.includes('geçici')) ||
    lower === 'dış hasta simantasyonu' ||
    lower === 'simantasyon';

  return {
    islem: clean,
    kategori,
    isEndo,
    isEndoPaid,
    isKanalUstuDolgu,
    isProtezStage,
    protezStage: stagePart,
    isDeliveryStage,
    isImplantPlacement,
    isMuayene,
    isTomografiReferral,
    isSessionOnly,
    needsSimanQuestion,
  };
}
