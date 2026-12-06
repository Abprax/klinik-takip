// Kliniğin tüm ekranlarında (Hızlı İşlem, Kayıt Düzenleme, Revize, Randevu, Tedavi Planı, Tarife)
// tek tip olarak kullanılan detaylı ve kategorilendirilmiş diş hekimliği işlem kataloğu.

export const PROCEDURE_CATEGORIES = [
  { id: 'Muayene & Teşhis', label: 'Muayene & Teşhis', color: 'sky', order: 1 },
  { id: 'Koruyucu & Pedodonti', label: 'Koruyucu & Pedodonti', color: 'emerald', order: 2 },
  { id: 'Restoratif / Tedavi', label: 'Restoratif / Tedavi', color: 'teal', order: 3 },
  { id: 'Endodonti', label: 'Endodonti', color: 'rose', order: 4 },
  { id: 'Periodontoloji', label: 'Periodontoloji', color: 'lime', order: 5 },
  { id: 'Cerrahi & İmplantoloji', label: 'Cerrahi & İmplantoloji', color: 'indigo', order: 6 },
  { id: 'Protez', label: 'Protez', color: 'amber', order: 7 },
  { id: 'Ortodonti', label: 'Ortodonti', color: 'violet', order: 8 },
  { id: 'Estetik & Beyazlatma', label: 'Estetik & Beyazlatma', color: 'fuchsia', order: 9 },
  { id: 'Dış Hasta & Diğer', label: 'Dış Hasta & Diğer', color: 'slate', order: 10 },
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
  { name: 'Kanal Başlangıcı (Ekstirpasyon)', label: '1. Kanal Başlangıcı (Ekstirpasyon)', paid: false, seansBazli: false },
  { name: 'Kanal Ara Seansı (Biyomekanik Preparasyon)', label: '2. Kanal Ara Seansı (Preparasyon)', paid: false, seansBazli: false },
  { name: 'Pansuman', label: '3. Kanal İçi Pansuman', paid: false, seansBazli: false },
  { name: 'Kanal Dolumu (Obturasyon)', label: '4. Kanal Dolumu (Obturasyon)', paid: true, seansBazli: false },
  { name: 'Kanal Dolumu — Tek Kanallı (Obturasyon)', label: '4a. Kanal Dolumu — Tek Kanallı', paid: true, seansBazli: false },
  { name: 'Kanal Dolumu — Çok Kanallı (Obturasyon)', label: '4b. Kanal Dolumu — Çok Kanallı', paid: true, seansBazli: false },
  { name: 'Kanal Tedavisi Yenileme (Retreatment)', label: '5. Retreatment (Kanal Yenileme)', paid: true, seansBazli: false },
  { name: 'Apeksifikasyon / MTA Tıkaç', label: '6. Apeksifikasyon / MTA Tıkaç', paid: true, seansBazli: false },
  { name: 'Kırık Alet Çıkarımı', label: '7. Kırık Alet Çıkarımı', paid: true, seansBazli: false },
  { name: 'Fiber Post / Vidalı Post Uygulaması', label: '8. Fiber / Metal Post Uygulaması', paid: true, seansBazli: false },
  { name: 'İnternal Beyazlatma (Devital)', label: '9. İnternal Beyazlatma (Devital)', paid: true, seansBazli: false },
];

export const PROTEZ_TYPES = {
  implant: [
    'İmplant Üstü Porselen',
    'İmplant Üstü Zirkon',
    'İmplant Üstü Monolitik Zirkon',
    'İmplant Üstü Hibrit / All-on-4',
  ],
  sabit: [
    'Porselen Kron / Köprü',
    'Zirkon Kron / Köprü',
    'Monolitik Zirkon Kron / Köprü',
    'E-max / Tam Seramik Kron',
    'Porselen Lamine Veneer',
  ],
  hareketli: [
    'Total Protez',
    'Parsiyel Protez',
    'Hassas Tutuculu (Çıtçıtlı) Protez',
    'Gece Plağı / Bruksizm Splinti',
    'Geçici / İmmediat Protez',
  ],
};

export const PROTEZ_3LEVEL = [
  {
    title: 'İmplant Üstü Protez',
    sub: 'implant',
    materials: [
      {
        name: 'İmplant Üstü Porselen',
        stages: [
          'İyileşme Başlığı Açma',
          'İmplant Üstü 1. Ölçü (Ölçü postu ile)',
          'İmplant Üstü 2. Ölçü (Abutment ölçüsü)',
          'İmplant Üstü Metal Prova',
          'İmplant Üstü Dentin Prova',
        ],
      },
      {
        name: 'İmplant Üstü Zirkon',
        stages: [
          'İyileşme Başlığı Açma',
          'İmplant Üstü 1. Ölçü (Ölçü postu ile)',
          'İmplant Üstü 2. Ölçü (Abutment ölçüsü)',
          'İmplant Üstü Zirkonya Prova',
          'İmplant Üstü Dentin Prova',
        ],
      },
      {
        name: 'İmplant Üstü Monolitik Zirkon',
        stages: [
          'İyileşme Başlığı Açma',
          'İmplant Üstü 1. Ölçü (Ölçü postu ile)',
          'İmplant Üstü 2. Ölçü (Abutment ölçüsü)',
          'İmplant Üstü Dentin Prova',
        ],
      },
      {
        name: 'İmplant Üstü Hibrit / All-on-4',
        stages: [
          'İyileşme Başlığı / Multi-Unit Açma',
          'İmplant Üstü 1. Ölçü (Ölçü postu ile)',
          'İmplant Üstü 2. Ölçü (Bar / Abutment ölçüsü)',
          'İmplant Üstü Dişli Prova',
          'İmplant Üstü Dentin Prova',
        ],
      },
    ],
  },
  {
    title: 'Sabit Protez (Kron / Köprü / Estetik)',
    sub: 'sabit',
    materials: [
      {
        name: 'Porselen Kron / Köprü',
        stages: ['Preparasyon', 'Ölçü', 'Geçici Protez Simantasyonu', 'Metal Prova', 'Dentin Prova'],
      },
      {
        name: 'Zirkon Kron / Köprü',
        stages: ['Preparasyon', 'Ölçü', 'Geçici Protez Simantasyonu', 'Altyapı Prova', 'Dentin Prova'],
      },
      {
        name: 'Monolitik Zirkon Kron / Köprü',
        stages: ['Preparasyon', 'Ölçü', 'Geçici Protez Simantasyonu', 'Dentin Prova'],
      },
      {
        name: 'E-max / Tam Seramik Kron',
        stages: ['Preparasyon', 'Ölçü', 'Geçici Protez Simantasyonu', 'Dentin Prova'],
      },
      {
        name: 'Porselen Lamine Veneer',
        stages: ['Mock-up / Tasarım', 'Preparasyon', 'Ölçü', 'Geçici Veneer', 'Dentin Prova'],
      },
    ],
  },
  {
    title: 'Hareketli Protez & Apareyler',
    sub: 'hareketli',
    materials: [
      {
        name: 'Total Protez',
        stages: ['1. Ölçü (Metal kaşıkla)', '2. Ölçü (Kişisel kaşıkla)', 'Dişli Prova', 'Protez Uyumlama ve Teslim', 'Vuruk'],
      },
      {
        name: 'Parsiyel Protez',
        stages: ['1. Ölçü (Metal kaşıkla)', '2. Ölçü (Kişisel kaşıkla)', 'İskelet Prova', 'Dişli Prova', 'Protez Uyumlama ve Teslim', 'Vuruk'],
      },
      {
        name: 'Hassas Tutuculu (Çıtçıtlı) Protez',
        stages: ['1. Ölçü (Metal kaşıkla)', '2. Ölçü (Kişisel kaşıkla)', 'İskelet Prova', 'Dişli Prova', 'Protez Uyumlama ve Teslim', 'Vuruk'],
      },
      {
        name: 'Gece Plağı / Bruksizm Splinti',
        stages: ['Ölçü', 'Protez Uyumlama ve Teslim', 'Kontrol / Uyumlama'],
      },
      {
        name: 'Geçici / İmmediat Protez',
        stages: ['Ölçü', 'Protez Uyumlama ve Teslim', 'Vuruk'],
      },
    ],
  },
];

// Başlangıç Tarife Kataloğu (~75 standart işlem — hepsi tek tip listede yer alır)
export const DEFAULT_TARIFE = [
  // 1. Muayene & Teşhis
  { islem_adi: 'İlk Muayene & Teşhis', kategori: 'Muayene & Teşhis', alt_kategori: 'Muayene', birim_prim: 0, hasta_ucreti: 500, seans_bazli: true },
  { islem_adi: 'Kontrol Muayenesi', kategori: 'Muayene & Teşhis', alt_kategori: 'Muayene', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Panoramik Röntgen (OPG)', kategori: 'Muayene & Teşhis', alt_kategori: 'Görüntüleme', birim_prim: 0, hasta_ucreti: 600, seans_bazli: true },
  { islem_adi: 'Periapikal Röntgen', kategori: 'Muayene & Teşhis', alt_kategori: 'Görüntüleme', birim_prim: 0, hasta_ucreti: 250, seans_bazli: false },
  { islem_adi: '3D Tomografi (CBCT)', kategori: 'Muayene & Teşhis', alt_kategori: 'Görüntüleme', birim_prim: 0, hasta_ucreti: 1500, seans_bazli: true },
  { islem_adi: 'Konsültasyon / Tedavi Planlama', kategori: 'Muayene & Teşhis', alt_kategori: 'Muayene', birim_prim: 0, hasta_ucreti: 400, seans_bazli: true },

  // 2. Koruyucu & Pedodonti
  { islem_adi: 'Fissür Örtücü (Sealant)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Koruyucu', birim_prim: 100, hasta_ucreti: 1200, seans_bazli: false },
  { islem_adi: 'Topikal Flor Uygulaması', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Koruyucu', birim_prim: 100, hasta_ucreti: 1000, seans_bazli: true },
  { islem_adi: 'Yer Tutucu (Sabit)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 100, hasta_ucreti: 2500, seans_bazli: true },
  { islem_adi: 'Yer Tutucu (Hareketli)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 150, hasta_ucreti: 3000, seans_bazli: true },
  { islem_adi: 'Süt Dişi Dolgusu (Kompomer/Kompozit)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 150, hasta_ucreti: 1500, seans_bazli: false },
  { islem_adi: 'Süt Dişi Amputasyonu (Pulpotomi)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 250, hasta_ucreti: 2200, seans_bazli: false },
  { islem_adi: 'Süt Dişi Kanal Tedavisi (Pulpektomi)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 300, hasta_ucreti: 2800, seans_bazli: false },
  { islem_adi: 'Süt Dişi Çekimi', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 75, hasta_ucreti: 1000, seans_bazli: false },
  { islem_adi: 'Paslanmaz Çelik Kron (PÇK)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 250, hasta_ucreti: 3000, seans_bazli: false },

  // 3. Restoratif / Tedavi
  { islem_adi: 'Dolgu', kategori: 'Restoratif / Tedavi', alt_kategori: 'Kompozit Dolgu', birim_prim: 200, hasta_ucreti: 2200, seans_bazli: false },
  { islem_adi: 'Tek Yüzlü Kompozit Dolgu', kategori: 'Restoratif / Tedavi', alt_kategori: 'Kompozit Dolgu', birim_prim: 200, hasta_ucreti: 2000, seans_bazli: false },
  { islem_adi: 'Çok Yüzlü Kompozit Dolgu (MOD)', kategori: 'Restoratif / Tedavi', alt_kategori: 'Kompozit Dolgu', birim_prim: 250, hasta_ucreti: 2600, seans_bazli: false },
  { islem_adi: 'Estetik Dolgu', kategori: 'Restoratif / Tedavi', alt_kategori: 'Estetik Restorasyon', birim_prim: 300, hasta_ucreti: 3500, seans_bazli: false },
  { islem_adi: 'Diastema Kapatma (Kompozit Bonding)', kategori: 'Restoratif / Tedavi', alt_kategori: 'Estetik Restorasyon', birim_prim: 350, hasta_ucreti: 4000, seans_bazli: false },
  { islem_adi: 'Kompozit Lamine Veneer', kategori: 'Restoratif / Tedavi', alt_kategori: 'Estetik Restorasyon', birim_prim: 400, hasta_ucreti: 4500, seans_bazli: false },
  { islem_adi: 'Kuafaj (Direkt / İndirekt)', kategori: 'Restoratif / Tedavi', alt_kategori: 'Vital Pulpa', birim_prim: 200, hasta_ucreti: 1800, seans_bazli: false },
  { islem_adi: 'İnley / Onley Restorasyon', kategori: 'Restoratif / Tedavi', alt_kategori: 'İndirekt Restorasyon', birim_prim: 400, hasta_ucreti: 6500, seans_bazli: false },
  { islem_adi: 'Geçici Dolgu / Pansuman', kategori: 'Restoratif / Tedavi', alt_kategori: 'Diğer', birim_prim: 0, hasta_ucreti: 500, seans_bazli: false },
  { islem_adi: 'Dolgu Tamiri / Polisaj', kategori: 'Restoratif / Tedavi', alt_kategori: 'Diğer', birim_prim: 100, hasta_ucreti: 900, seans_bazli: false },

  // 4. Endodonti
  { islem_adi: 'Kanal', kategori: 'Endodonti', alt_kategori: 'Kanal Tedavisi', birim_prim: 400, hasta_ucreti: 4500, seans_bazli: false },
  { islem_adi: 'Kanal Dolumu — Tek Kanallı (Obturasyon)', kategori: 'Endodonti', alt_kategori: 'Kanal Tedavisi', birim_prim: 350, hasta_ucreti: 4000, seans_bazli: false },
  { islem_adi: 'Kanal Dolumu — Çok Kanallı (Obturasyon)', kategori: 'Endodonti', alt_kategori: 'Kanal Tedavisi', birim_prim: 450, hasta_ucreti: 5200, seans_bazli: false },
  { islem_adi: 'Kanal Tedavisi Yenileme (Retreatment)', kategori: 'Endodonti', alt_kategori: 'İleri Endodonti', birim_prim: 550, hasta_ucreti: 6500, seans_bazli: false },
  { islem_adi: 'Apeksifikasyon / MTA Tıkaç', kategori: 'Endodonti', alt_kategori: 'İleri Endodonti', birim_prim: 400, hasta_ucreti: 4800, seans_bazli: false },
  { islem_adi: 'Kırık Alet Çıkarımı', kategori: 'Endodonti', alt_kategori: 'İleri Endodonti', birim_prim: 300, hasta_ucreti: 3500, seans_bazli: false },
  { islem_adi: 'Fiber Post / Vidalı Post Uygulaması', kategori: 'Endodonti', alt_kategori: 'Post & Core', birim_prim: 150, hasta_ucreti: 2200, seans_bazli: false },
  { islem_adi: 'İnternal Beyazlatma (Devital)', kategori: 'Endodonti', alt_kategori: 'Estetik Endo', birim_prim: 200, hasta_ucreti: 2500, seans_bazli: false },

  // 5. Periodontoloji
  { islem_adi: 'Detpol (Diş Taşı Temizliği & Polisaj)', kategori: 'Periodontoloji', alt_kategori: 'Temel Perio', birim_prim: 150, hasta_ucreti: 2000, seans_bazli: true },
  { islem_adi: 'Subgingival Küretaj (Bölge)', kategori: 'Periodontoloji', alt_kategori: 'Cerrahi Olmayan Perio', birim_prim: 250, hasta_ucreti: 3200, seans_bazli: false },
  { islem_adi: 'Gingivektomi / Gingivoplasti', kategori: 'Periodontoloji', alt_kategori: 'Perio Cerrahi', birim_prim: 300, hasta_ucreti: 4000, seans_bazli: false },
  { islem_adi: 'Flep Operasyonu (Bölge)', kategori: 'Periodontoloji', alt_kategori: 'Perio Cerrahi', birim_prim: 400, hasta_ucreti: 5500, seans_bazli: false },
  { islem_adi: 'Kuron Boyu Uzatma', kategori: 'Periodontoloji', alt_kategori: 'Perio Cerrahi', birim_prim: 300, hasta_ucreti: 4000, seans_bazli: false },
  { islem_adi: 'Periodontal Splint (Diş Sabitleme)', kategori: 'Periodontoloji', alt_kategori: 'Splintleme', birim_prim: 200, hasta_ucreti: 2800, seans_bazli: true },

  // 6. Cerrahi & İmplantoloji
  { islem_adi: 'Çekim', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Diş Çekimi', birim_prim: 100, hasta_ucreti: 1500, seans_bazli: false },
  { islem_adi: 'Kök Artığı / Komplike Çekim', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Diş Çekimi', birim_prim: 150, hasta_ucreti: 2200, seans_bazli: false },
  { islem_adi: 'Gömülü Diş Çekimi (Mukoza Retansiyonlu)', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Gömülü Cerrahi', birim_prim: 250, hasta_ucreti: 3800, seans_bazli: false },
  { islem_adi: 'Gömülü Diş Çekimi (Kemik Retansiyonlu)', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Gömülü Cerrahi', birim_prim: 350, hasta_ucreti: 5000, seans_bazli: false },
  { islem_adi: 'İmplant Yerleştirme', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İmplantoloji', birim_prim: 1000, hasta_ucreti: 18000, seans_bazli: false },
  { islem_adi: 'İmmediat İmplant Yerleştirme', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İmplantoloji', birim_prim: 1100, hasta_ucreti: 19500, seans_bazli: false },
  { islem_adi: 'Kapalı Sinüs Lifting', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 400, hasta_ucreti: 6500, seans_bazli: false },
  { islem_adi: 'Açık Sinüs Lifting', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 750, hasta_ucreti: 12000, seans_bazli: false },
  { islem_adi: 'Kemik Grefti', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 250, hasta_ucreti: 4500, seans_bazli: false },
  { islem_adi: 'Kemik Grefti ve Membran', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 400, hasta_ucreti: 7500, seans_bazli: false },
  { islem_adi: 'Apikal Rezeksiyon', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Ağız Cerrahisi', birim_prim: 400, hasta_ucreti: 5500, seans_bazli: false },
  { islem_adi: 'Kist Enükleasyonu', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Ağız Cerrahisi', birim_prim: 450, hasta_ucreti: 6000, seans_bazli: false },
  { islem_adi: 'Frenektomi', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Yumuşak Doku Cerrahisi', birim_prim: 200, hasta_ucreti: 3000, seans_bazli: true },
  { islem_adi: 'Alveoloplasti / Kemik Düzeltme', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Preprotetik Cerrahi', birim_prim: 250, hasta_ucreti: 3500, seans_bazli: false },
  { islem_adi: 'Alveolit Pansumanı / Dikiş Alımı', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Kontrol & Bakım', birim_prim: 0, hasta_ucreti: 500, seans_bazli: true },

  // 7. Protez (Teslim aşaması primlerinin referans kalemleri + diğer protez kalemleri)
  { islem_adi: 'Porselen', kategori: 'Protez', alt_kategori: 'Sabit Protez', birim_prim: 350, hasta_ucreti: 6000, seans_bazli: false },
  { islem_adi: 'Zirkon', kategori: 'Protez', alt_kategori: 'Sabit Protez', birim_prim: 350, hasta_ucreti: 7500, seans_bazli: false },
  { islem_adi: 'E-max / Tam Seramik', kategori: 'Protez', alt_kategori: 'Sabit Protez', birim_prim: 450, hasta_ucreti: 9500, seans_bazli: false },
  { islem_adi: 'Total', kategori: 'Protez', alt_kategori: 'Hareketli Protez', birim_prim: 1250, hasta_ucreti: 18000, seans_bazli: true },
  { islem_adi: 'Parsiyel', kategori: 'Protez', alt_kategori: 'Hareketli Protez', birim_prim: 1250, hasta_ucreti: 20000, seans_bazli: true },
  { islem_adi: 'Gece Plağı', kategori: 'Protez', alt_kategori: 'Aparey', birim_prim: 250, hasta_ucreti: 4000, seans_bazli: true },
  { islem_adi: 'Post', kategori: 'Protez', alt_kategori: 'Destek', birim_prim: 150, hasta_ucreti: 2000, seans_bazli: false },
  { islem_adi: 'Simantasyon', kategori: 'Protez', alt_kategori: 'Simantasyon', birim_prim: 15, hasta_ucreti: 500, seans_bazli: false },
  { islem_adi: 'Protez Tamiri / Kırık Onarımı', kategori: 'Protez', alt_kategori: 'Tamir & Bakım', birim_prim: 150, hasta_ucreti: 2000, seans_bazli: true },
  { islem_adi: 'Protez Besleme (Reline)', kategori: 'Protez', alt_kategori: 'Tamir & Bakım', birim_prim: 200, hasta_ucreti: 2800, seans_bazli: true },

  // 8. Ortodonti
  { islem_adi: 'Ortodontik Muayene & Analiz', kategori: 'Ortodonti', alt_kategori: 'Teşhis', birim_prim: 0, hasta_ucreti: 750, seans_bazli: true },
  { islem_adi: 'Sabit Ortodontik Tedavi (Metal Braket)', kategori: 'Ortodonti', alt_kategori: 'Sabit Ortodonti', birim_prim: 2000, hasta_ucreti: 35000, seans_bazli: true },
  { islem_adi: 'Sabit Ortodontik Tedavi (Estetik Braket)', kategori: 'Ortodonti', alt_kategori: 'Sabit Ortodonti', birim_prim: 2500, hasta_ucreti: 45000, seans_bazli: true },
  { islem_adi: 'Şeffaf Plak (Aligner) Tedavisi', kategori: 'Ortodonti', alt_kategori: 'Şeffaf Plak', birim_prim: 3000, hasta_ucreti: 55000, seans_bazli: true },
  { islem_adi: 'Ortodontik Aylık Kontrol / Aktivasyon', kategori: 'Ortodonti', alt_kategori: 'Kontrol', birim_prim: 100, hasta_ucreti: 1000, seans_bazli: true },
  { islem_adi: 'Pekiştirme Apareyi (Retainer)', kategori: 'Ortodonti', alt_kategori: 'Pekiştirme', birim_prim: 200, hasta_ucreti: 3500, seans_bazli: true },
  { islem_adi: 'Braket Kopması / Tel Tamiri', kategori: 'Ortodonti', alt_kategori: 'Acil', birim_prim: 50, hasta_ucreti: 600, seans_bazli: false },

  // 9. Estetik & Beyazlatma
  { islem_adi: 'Ofis Tipi Beyazlatma (Bleaching)', kategori: 'Estetik & Beyazlatma', alt_kategori: 'Beyazlatma', birim_prim: 300, hasta_ucreti: 7500, seans_bazli: true },
  { islem_adi: 'Ev Tipi Beyazlatma', kategori: 'Estetik & Beyazlatma', alt_kategori: 'Beyazlatma', birim_prim: 200, hasta_ucreti: 4500, seans_bazli: true },
  { islem_adi: 'Kombine Beyazlatma (Ofis + Ev)', kategori: 'Estetik & Beyazlatma', alt_kategori: 'Beyazlatma', birim_prim: 450, hasta_ucreti: 10000, seans_bazli: true },
  { islem_adi: 'Gülüş Tasarımı (Digital Smile Design)', kategori: 'Estetik & Beyazlatma', alt_kategori: 'Estetik', birim_prim: 300, hasta_ucreti: 4000, seans_bazli: true },
  { islem_adi: 'Masseter Botoksu (Bruksizm)', kategori: 'Estetik & Beyazlatma', alt_kategori: 'Medikal Estetik', birim_prim: 400, hasta_ucreti: 6500, seans_bazli: true },
  { islem_adi: 'Diş Pırlantası / Taş Uygulaması', kategori: 'Estetik & Beyazlatma', alt_kategori: 'Estetik', birim_prim: 100, hasta_ucreti: 1500, seans_bazli: false },

  // 10. Dış Hasta & Diğer
  { islem_adi: 'Dış Hasta Simantasyonu', kategori: 'Dış Hasta & Diğer', alt_kategori: 'Dış Hasta', birim_prim: 15, hasta_ucreti: 750, seans_bazli: false },
  { islem_adi: 'Acil Müdahale / Ağrı Giderme', kategori: 'Dış Hasta & Diğer', alt_kategori: 'Acil', birim_prim: 100, hasta_ucreti: 1200, seans_bazli: true },
  { islem_adi: 'Sütür Atma / Kanama Kontrolü', kategori: 'Dış Hasta & Diğer', alt_kategori: 'Acil', birim_prim: 100, hasta_ucreti: 1000, seans_bazli: true },
];

export const SESSION_ONLY_STANDARD = DEFAULT_TARIFE.filter((t) => t.seans_bazli).map((t) => t.islem_adi);

export function normalizeCategoryName(cat) {
  const c = String(cat || '').trim();
  if (!c) return 'Dış Hasta & Diğer';
  const low = c.toLocaleLowerCase('tr-TR');
  if (low === 'cerrahi' || low.includes('implant')) return 'Cerrahi & İmplantoloji';
  if (low === 'tedavi' || low.includes('restoratif')) return 'Restoratif / Tedavi';
  if (low === 'koruyucu' || low.includes('pedodonti')) return 'Koruyucu & Pedodonti';
  if (low === 'estetik' || low.includes('beyazlatma')) return 'Estetik & Beyazlatma';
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

  const seenNames = new Set();

  const pushItem = (item) => {
    const cleanName = String(item.islemAdi || item.islem_adi || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLocaleLowerCase('tr-TR');
    if (seenNames.has(key)) return;
    seenNames.add(key);

    const cat = normalizeCategoryName(item.kategori);
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat).push({
      val: cleanName,
      label: cleanName,
      kategori: cat,
      altKategori: item.altKategori || item.alt_kategori || 'Genel',
      birimPrim: Number(item.birimPrim ?? item.birim_prim ?? 0) || 0,
      hastaUcreti: Number(item.hastaUcreti ?? item.hasta_ucreti ?? 0) || 0,
      seansBazli: Boolean(item.seansBazli ?? item.seans_bazli),
    });
  };

  // Önce kullanıcının canlı tarife tablosundakiler (güncel fiyat/primlerle)
  (tarife || []).forEach(pushItem);
  // Eksik kalan standart katalog kalemlerini tamamla
  DEFAULT_TARIFE.forEach(pushItem);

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
      isProtezStage: false,
      isDeliveryStage: false,
      isImplantPlacement: false,
      isMuayene: false,
      isSessionOnly: false,
      needsSimanQuestion: false,
    };
  }

  const endoStep = ENDO_STEPS.find((s) => s.name.toLocaleLowerCase('tr-TR') === lower);
  const isEndo = Boolean(endoStep) || lower === 'kanal' || lower.includes('kanal') || lower.includes('retreatment');
  const isEndoPaid = endoStep ? endoStep.paid : true;

  const isProtezStage = clean.includes(' — ');
  const stagePart = isProtezStage ? clean.split(' — ')[1] || '' : '';
  const isDentinProva = stagePart === 'İmplant Üstü Dentin Prova' || stagePart === 'Dentin Prova';
  const isHareketliTeslim = stagePart === 'Protez Uyumlama ve Teslim';
  const isDeliveryStage = isDentinProva || isHareketliTeslim;

  const isImplantPlacement =
    lower === 'implant yerleştirme' || lower === 'immediat implant yerleştirme';

  const matchedTariff = (tarife || []).find(
    (t) => String(t.islemAdi || '').trim().toLocaleLowerCase('tr-TR') === lower
  );
  const matchedDefault = DEFAULT_TARIFE.find(
    (d) => d.islem_adi.toLocaleLowerCase('tr-TR') === lower
  );

  let kategori = matchedTariff?.kategori || matchedDefault?.kategori || '';
  if (!kategori) {
    if (isEndo) kategori = 'Endodonti';
    else if (isProtezStage || lower.includes('protez') || lower.includes('zirkon') || lower.includes('porselen') || lower.includes('simantasyon')) {
      kategori = 'Protez';
    } else if (isImplantPlacement || lower.includes('çekim') || lower.includes('sinüs') || lower.includes('greft') || lower.includes('gömülü') || lower.includes('rezeksiyon') || lower.includes('kist')) {
      kategori = 'Cerrahi & İmplantoloji';
    } else if (lower.includes('muayene') || lower.includes('röntgen') || lower.includes('tomografi')) {
      kategori = 'Muayene & Teşhis';
    } else if (lower.includes('detpol') || lower.includes('küretaj') || lower.includes('gingiv') || lower.includes('flep')) {
      kategori = 'Periodontoloji';
    } else if (lower.includes('ortodonti') || lower.includes('braket') || lower.includes('plak') || lower.includes('retainer')) {
      kategori = 'Ortodonti';
    } else if (lower.includes('beyazlatma') || lower.includes('gülüş') || lower.includes('botoks')) {
      kategori = 'Estetik & Beyazlatma';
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
    !clean.startsWith('Parsiyel Protez') &&
    !clean.startsWith('Hassas Tutuculu') &&
    !clean.startsWith('Gece Plağı') &&
    !clean.startsWith('Geçici / İmmediat');

  const needsSimanQuestion =
    isDentinProva ||
    (isSabitOrImplantStage && !stagePart.includes('Geçici')) ||
    lower === 'dış hasta simantasyonu' ||
    lower === 'simantasyon';

  return {
    islem: clean,
    kategori,
    isEndo,
    isEndoPaid,
    isProtezStage,
    protezStage: stagePart,
    isDeliveryStage,
    isImplantPlacement,
    isMuayene,
    isSessionOnly,
    needsSimanQuestion,
  };
}
