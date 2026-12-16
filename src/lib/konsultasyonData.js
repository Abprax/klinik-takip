import { getBulasiciEtiketler, ilacSinifi } from './saglikUyari.js';

export const KONSULTASYON_BRANSLARI = [
  'Kardiyoloji',
  'Dahiliye (İç Hastalıkları)',
  'Endokrinoloji',
  'Hematoloji',
  'Kadın Hastalıkları ve Doğum',
  'Nefroloji',
  'Göğüs Hastalıkları',
  'Nöroloji',
  'Onkoloji',
  'Fizik Tedavi / Ortopedi',
  'Enfeksiyon Hastalıkları',
];

// Cevap veren hekimin bölümü ve diploma tescil no'su ayrı kolon açılmadan
// `cevap_hekim` ("Ad — Bölüm") ve `cevap_kase` ("Kurum · Dip. Tes. No: 123") içinde saklanır.
export function parseHekimVeBolum(hekimStr) {
  const str = String(hekimStr || '').trim();
  if (KONSULTASYON_BRANSLARI.includes(str)) return { hekimAdi: '', bolum: str };
  let idx = str.lastIndexOf(' — ');
  if (idx < 0) {
    idx = str.lastIndexOf(' - ');
    if (idx >= 0 && !KONSULTASYON_BRANSLARI.includes(str.slice(idx + 3).trim())) idx = -1;
  }
  if (idx < 0) return { hekimAdi: str, bolum: '' };
  return { hekimAdi: str.slice(0, idx).trim(), bolum: str.slice(idx + 3).trim() };
}

export function formatHekimVeBolum(hekimAdi, bolum) {
  return [hekimAdi, bolum]
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(' — ');
}

const TESCIL_DESENI =
  /(?<!\p{L})(?:(?:d[iİ]ploma|d[iİ]p\.?)\s*)?(?:tesc[iİ]l|tes\.?)\s*no\s*[.:]*\s*((?:\p{L}{1,4}[-/]?)?\d[\p{L}\d]*(?:[ ./-]\d+)*)/iu;

const ayiricilariKirp = (s) => s.replace(/^[\s·—–,;|-]+|[\s·—–,;|-]+$/g, '');

export function parseKaseVeTescil(kaseStr) {
  const str = String(kaseStr || '').trim();
  const m = str.match(TESCIL_DESENI);
  if (!m) return { kase: str, tescilNo: '' };
  let once = str.slice(0, m.index);
  let sonra = str.slice(m.index + m[0].length);
  // "(Tescil No: 5)" yazımında boşta kalan parantezleri de at.
  if (/\(\s*$/.test(once) && /^\s*\)/.test(sonra)) {
    once = once.replace(/\(\s*$/, '');
    sonra = sonra.replace(/^\s*\)/, '');
  }
  const kase = [once, sonra]
    .map(ayiricilariKirp)
    .filter(Boolean)
    .join(' · ');
  return { kase, tescilNo: m[1].trim() };
}

export function formatKaseVeTescil(kase, tescilNo) {
  const k = String(kase || '').trim();
  const t = String(tescilNo || '').trim();
  return [k, t ? `Dip. Tes. No: ${t}` : ''].filter(Boolean).join(' · ');
}

export const KONSULTASYON_ISLEMLERI = [
  { ad: 'Basit diş çekimi', risk: 'orta', kemik: true },
  { ad: 'Çoklu diş çekimi', risk: 'yuksek', kemik: true },
  { ad: 'Gömülü diş / cerrahi çekim', risk: 'yuksek', kemik: true },
  { ad: 'İmplant yerleştirme cerrahisi', risk: 'yuksek', kemik: true },
  { ad: 'Sinüs lifting / kemik grefti', risk: 'yuksek', kemik: true },
  { ad: 'Kist operasyonu / apikal rezeksiyon', risk: 'yuksek', kemik: true },
  { ad: 'Periodontal cerrahi / küretaj', risk: 'orta', kemik: false },
  { ad: 'Apse drenajı', risk: 'orta', kemik: false },
  { ad: 'Kanal tedavisi (Endodonti)', risk: 'dusuk', kemik: false },
  { ad: 'Dolgu / Restoratif tedavi', risk: 'dusuk', kemik: false },
  { ad: 'Protez hazırlığı', risk: 'dusuk', kemik: false },
];

export const ANESTEZI_SECENEKLERI = [
  'Lokal anestezi (adrenalinli / vazokonstriktörlü)',
  'Lokal anestezi (adrenalinsiz / vazokonstriktörsüz)',
  'Anestezi gerektirmiyor / Topikal',
];

const low = (s) => String(s || '').toLocaleLowerCase('tr-TR');
const atcOf = (i) => String(i?.atcKodu || '').trim().toUpperCase();
const txtOf = (i) => low(`${i?.ad || ''} ${i?.etkenMadde || ''}`);

function isAntiplatelet(i) {
  const a = atcOf(i);
  return a.startsWith('B01AC') || /coraspin|ecoprin|aspirin|asetilsalisilik|acetylsalicylic|plavix|pingel|klopidogrel|clopidogrel|brilinta|tikagrelor|ticagrelor|effient|prasugrel/.test(txtOf(i));
}

function isDoac(i) {
  const a = atcOf(i);
  return a.startsWith('B01AF') || a.startsWith('B01AE') || /xarelto|rivaroxaban|rivaroksaban|eliquis|apixaban|apiksaban|pradaxa|dabigatran|lixiana|edoxaban|edoksaban/.test(txtOf(i));
}

function isCardiacOrRhythm(i) {
  const a = atcOf(i);
  return a.startsWith('C01') || a.startsWith('C07') || a.startsWith('C09') || a.startsWith('C08') || /cordarone|amiodaron|rytmonorm|propafenon|digoxin|digoksin|beloc|metoprolol|concor|bisoprolol|dilatrend|karvedilol|dideral|propranolol|monoket|isordil|vastarel|ranexa|delix|coversyl|atacand|diovan|cozaar|norvasc/.test(txtOf(i));
}

function isDiabetesMed(i) {
  const a = atcOf(i);
  return a.startsWith('A10') || /metformin|glucophage|insulin|insülin|jardiance|forziga|januvia|gliklazid|glimepirid/.test(txtOf(i));
}

export function suggestBrans({ hastaliklar = [], ilaclar = [] }) {
  const hasTag = (sub) => hastaliklar.some((h) => low(h).includes(sub));

  if (
    hasTag('m.i.') ||
    hasTag('stent') ||
    hasTag('ritim') ||
    hasTag('kalp') ||
    hasTag('kapak') ||
    hasTag('hipertansiyon') ||
    ilaclar.some((i) => isCardiacOrRhythm(i) || isAntiplatelet(i) || isDoac(i) || ilacSinifi.varfarin(i))
  ) {
    return 'Kardiyoloji';
  }
  if (hasTag('gebelik') || hasTag('emzirme')) return 'Kadın Hastalıkları ve Doğum';
  if (hasTag('kanama')) return 'Hematoloji';
  if (hasTag('kemoterapi') || hasTag('radyoterapi')) return 'Onkoloji';
  if (hasTag('bifosfonat') || ilaclar.some(ilacSinifi.bifosfonat)) return 'Fizik Tedavi / Ortopedi';
  if (hasTag('diyabet') || ilaclar.some(isDiabetesMed)) return 'Endokrinoloji';
  if (hasTag('böbrek')) return 'Nefroloji';
  if (hasTag('astım')) return 'Göğüs Hastalıkları';
  if (hasTag('epilepsi')) return 'Nöroloji';
  if (getBulasiciEtiketler(hastaliklar).length > 0) return 'Enfeksiyon Hastalıkları';
  return 'Dahiliye (İç Hastalıkları)';
}

export function generateKonsultasyonMetni({
  tarihLabel = '',
  hasta = '',
  tcNo = '',
  dogumTarihi = '',
  yas = null,
  doktorAdi = '',
  brans = 'Kardiyoloji',
  hastaliklar = [],
  ilaclar = [],
  alerjikIlaclar = [],
  islemler = [],
  disNo = '',
  anestezi = ANESTEZI_SECENEKLERI[0],
  ekBilgi = '',
}) {
  const hasTag = (sub) => hastaliklar.some((h) => low(h).includes(sub));

  const antiplatelets = ilaclar.filter(isAntiplatelet);
  const varfarins = ilaclar.filter(ilacSinifi.varfarin);
  const doacs = ilaclar.filter(isDoac);
  const allBloodThinners = ilaclar.filter(ilacSinifi.antikoagulan);
  const cardiacMeds = ilaclar.filter(isCardiacOrRhythm);
  const bifosfonats = ilaclar.filter(ilacSinifi.bifosfonat);
  const diabetesMeds = ilaclar.filter(isDiabetesMed);

  const procMeta = islemler.map(
    (name) => KONSULTASYON_ISLEMLERI.find((p) => p.ad === name) || { ad: name, risk: 'orta', kemik: /çekim|implant|cerrahi|greft|sinüs|kist/i.test(name) }
  );
  const isHighOrModBleeding = procMeta.some((p) => p.risk === 'yuksek' || p.risk === 'orta');
  const isBoneSurgery = procMeta.some((p) => p.kemik);

  const lines = [];
  lines.push(`Tarih: ${tarihLabel || '-'}`);
  const hastaExtras = [
    tcNo ? `T.C.: ${tcNo}` : '',
    yas !== null ? `${yas} yaş` : dogumTarihi ? `D.T.: ${dogumTarihi}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  lines.push(`Hasta Adı Soyadı: ${hasta || '[Hasta Adı]'}${hastaExtras ? ` (${hastaExtras})` : ''}`);
  lines.push(`İlgili Birim: ${brans || 'İlgili Uzmanlık'} Polikliniği`);
  lines.push('');
  lines.push(`Sayın ${brans || 'İlgili'} Uzmanı,`);
  lines.push('');

  // Giriş paragrafı
  const islemStr =
    islemler.length > 0
      ? `${islemler.join(', ')}${disNo ? ` (İlgili diş/bölge: ${disNo})` : ''}`
      : 'planlanan dental tedavi / cerrahi işlem';

  const anamnezParts = [];
  if (hastaliklar.length > 0) {
    anamnezParts.push(`sistemik öyküsünde ${hastaliklar.join(', ')} bulunan`);
  }
  if (ilaclar.length > 0) {
    const medNames = ilaclar.map((m) => (m.etkenMadde ? `${m.ad} (${m.etkenMadde})` : m.ad));
    anamnezParts.push(`düzenli olarak ${medNames.join(', ')} kullanan`);
  }
  const anamnezClause = anamnezParts.length > 0 ? `${anamnezParts.join(' ve ')} ` : '';

  lines.push(
    `Kliniğimize başvuran, ${anamnezClause}hastamız için ${anestezi ? `${anestezi.toLocaleLowerCase('tr-TR')} altında ` : ''}${islemStr} planlanmaktadır.`
  );

  const alerjiler = (Array.isArray(alerjikIlaclar) ? alerjikIlaclar : [])
    .map((m) => (m?.etkenMadde ? `${m.ad} (${m.etkenMadde})` : m?.ad))
    .filter(Boolean);
  if (alerjiler.length > 0) {
    lines.push('');
    lines.push(`İlaç Alerjisi: Hastanın ${alerjiler.join(', ')} ilacına/ilaçlarına alerjisi mevcuttur.`);
  }

  if (ekBilgi) {
    lines.push('');
    lines.push(`Klinik Not / Öykü Detayı: ${ekBilgi}`);
  }

  // Spesifik konsültasyon soruları
  const sorular = [];

  if (varfarins.length > 0) {
    sorular.push(
      `Varfarin (${varfarins.map((i) => i.ad).join(', ')}) kullanımı nedeniyle planlanan işlem öncesi güncel INR düzeyi ve hedeflenen güvenli INR aralığının belirtilmesi, ilacın kesilmesi veya köprüleme tedavisi (DMAH) gerekip gerekmediğinin değerlendirilmesi,`
    );
  }
  if (doacs.length > 0) {
    sorular.push(
      `Yeni nesil oral antikoagülan (${doacs.map((i) => i.ad).join(', ')}) kullanımına devam edilip edilmeyeceği; kesilmesi öngörülüyorsa işlemden kaç saat/gün önce kesilip işlem sonrası ne zaman tekrar başlanması gerektiğinin belirtilmesi,`
    );
  }
  if (antiplatelets.length >= 2) {
    sorular.push(
      `İkili antiagregan tedavi (${antiplatelets.map((i) => i.ad).join(' + ')}) altında olan hastada stent trombozu / kardiyak risk göz önüne alınarak ilaçların mevcut haliyle devam ettirilip ettirilemeyeceği veya geçici düzenleme gerekip gerekmediğinin belirtilmesi,`
    );
  } else if (antiplatelets.length === 1) {
    sorular.push(
      `Antiagregan (${antiplatelets[0].ad}) kullanımının planlanan ${isHighOrModBleeding ? 'cerrahi/kanamalı işlem' : 'dental işlem'} açısından mevcut dozda devamı veya kesilmesi gerekip gerekmediğinin (kesilecekse gün sayısının) belirtilmesi,`
    );
  } else if (hasTag('kan sulandırıcı') && allBloodThinners.length === 0) {
    sorular.push(
      `Hastanın kullandığı antikoagülan / antiagregan tedavinin planlanan dental işlem öncesi devamı, kesilmesi veya köprüleme gereksiniminin değerlendirilmesi,`
    );
  }

  if (hasTag('m.i.') || hasTag('stent') || hasTag('ritim') || hasTag('kalp') || hasTag('hipertansiyon') || cardiacMeds.length > 0) {
    const nonSelBeta = ilaclar.some(ilacSinifi.betaBlokerNonSelektif);
    sorular.push(
      `Mevcut kardiyovasküler durum${hasTag('m.i.') ? ' (M.I. / stent öyküsü)' : ''}${hasTag('ritim') ? ' (ritim bozukluğu)' : ''} açısından hastanın dental işleme uygunluğunun ve lokal anestezik seçiminde adrenalinli (vazokonstriktörlü) veya adrenalinsiz solüsyon tercihinin belirtilmesi${nonSelBeta ? ' (non-selektif beta bloker kullanımı mevcuttur)' : ''},`
    );
  }

  if (hasTag('kapak') || hasTag('endokardit')) {
    sorular.push(
      `Kalp kapak protezi / infektif endokardit öyküsü nedeniyle planlanan işlem öncesinde antibiyotik profilaksisi (örn. işlemden 30-60 dk önce 2 g amoksisilin / penisilin alerjisinde 600 mg klindamisin) gerekip gerekmediğinin belirtilmesi,`
    );
  }

  if (isBoneSurgery && (hasTag('bifosfonat') || bifosfonats.length > 0)) {
    sorular.push(
      `Bifosfonat / antirezorptif tedavi${bifosfonats.length > 0 ? ` (${bifosfonats.map((i) => i.ad).join(', ')})` : ''} nedeniyle çene kemiği osteonekrozu (MRONJ) riskinin değerlendirilmesi, ilacın kullanım süresi/yoluna göre işleme uygunluk ve tedavi arası önerinizin bildirilmesi,`
    );
  }

  if (isBoneSurgery && hasTag('radyoterapi')) {
    sorular.push(
      `Baş-boyun radyoterapisi öyküsü nedeniyle osteoradyonekroz (ORN) riskinin ve cerrahi işleme uygunluğun değerlendirilmesi,`
    );
  }

  if (hasTag('diyabet') || diabetesMeds.length > 0) {
    sorular.push(
      `Diyabet açısından glisemik kontrolün (güncel HbA1c / kan şekeri) planlanan dental işleme uygunluğu ve işlem sonrası yara iyileşmesi / antibiyotik profilaksisi açısından önerilerinizin belirtilmesi,`
    );
  }

  if (hasTag('kanama')) {
    sorular.push(
      `Kanama bozukluğu nedeniyle işlem öncesi hematolojik hazırlık, faktör/replasman gereksinimi ve hemostaz önerilerinizin bildirilmesi,`
    );
  }

  if (hasTag('böbrek') || hasTag('karaciğer')) {
    sorular.push(
      `${hasTag('böbrek') ? 'Böbrek' : ''}${hasTag('böbrek') && hasTag('karaciğer') ? ' ve ' : ''}${hasTag('karaciğer') ? 'Karaciğer' : ''} fonksiyon durumu göz önüne alınarak işlem sonrası reçete edilebilecek güvenli antibiyotik ve analjezik tercihlerinin / doz ayarlamalarının belirtilmesi,`
    );
  }

  if (hasTag('gebelik') || hasTag('emzirme')) {
    sorular.push(
      `${hasTag('gebelik') ? 'Gebelik haftası / trimesteri' : 'Emzirme dönemi'} açısından planlanan dental işlemin, lokal anestezik ve gerektiğinde kullanılacak antibiyotik/analjezik ilaçların uygunluğunun belirtilmesi,`
    );
  }

  if (hasTag('kemoterapi') || hasTag('bağışıklık')) {
    sorular.push(
      `İmmünosupresyon / kemoterapi süreci açısından güncel hemogram (nötrofil ve trombosit) değerleri ile dental işleme uygun zamanlamanın belirtilmesi,`
    );
  }

  const bulasici = getBulasiciEtiketler(hastaliklar);
  if (bulasici.length > 0) {
    sorular.push(
      `Bulaşıcı hastalık öyküsü (${bulasici.join(', ')}) nedeniyle hastanın güncel enfeksiyon durumunun (viral yük / aktif-kronik evre, bulaştırıcılık durumu) belirtilmesi, kliniğimizde alınacak enfeksiyon kontrol önlemleri hakkında önerilerinizin bildirilmesi, kullanılan antiviral / tedavi ilaçlarının dental işlemlerde kullanılacak lokal anestezik, antibiyotik ve analjeziklerle olası etkileşimlerinin değerlendirilmesi ve planlanan işleme uygunluğunun belirtilmesi,`
    );
  }

  if (sorular.length === 0) {
    sorular.push(
      `Hastanın mevcut sistemik durumu ve düzenli kullandığı ilaçlar göz önüne alınarak planlanan dental işleme uygunluğunun ve alınması gereken önlemlerin değerlendirilmesi,`
    );
  }

  sorular.push(
    `İşlem sonrası kullanılması gerekebilecek antibiyotik / analjezik ilaçlar yönünden özel bir kısıtlama veya öneriniz varsa belirtilmesi hususunda görüşlerinizi arz ederim.`
  );

  lines.push('');
  lines.push('Değerlendirmenizi rica ettiğimiz hususlar:');
  sorular.forEach((s, idx) => {
    lines.push(`${idx + 1}. ${s}`);
  });

  lines.push('');
  lines.push('Saygılarımla,');
  lines.push(doktorAdi || 'Diş Hekimi');

  return lines.join('\n');
}

export function printKonsultasyonDocument({ title = 'Tıbbi Konsültasyon İsteği', metin = '', brans = '', hasta = '', doktorAdi = '', tarihLabel = '' }) {
  const w = window.open('', '_blank', 'width=820,height=960');
  if (!w) return false;
  const doc = w.document;
  doc.open();
  doc.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body></body></html>');
  doc.close();
  doc.title = `${title} - ${hasta || ''}`;

  const style = doc.createElement('style');
  style.textContent = `
    @page { size: A4; margin: 18mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; line-height: 1.55; font-size: 13px; }
    .header { border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
    .header h1 { margin: 0; font-size: 18px; color: #0f766e; letter-spacing: 0.3px; }
    .header .sub { font-size: 12px; color: #475569; margin-top: 2px; }
    .header .meta { text-align: right; font-size: 12px; color: #334155; }
    .body { white-space: pre-wrap; font-size: 13px; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 10px; padding: 18px; background: #fff; min-height: 280px; }
    .reply-box { margin-top: 24px; border: 1.5px solid #64748b; border-radius: 10px; padding: 16px; min-height: 240px; display: flex; flex-direction: column; justify-content: space-between; }
    .reply-title { font-weight: 700; font-size: 13px; color: #0f172a; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.4px; }
    .sign-row { display: flex; justify-content: space-between; margin-top: 24px; font-size: 12px; color: #475569; padding-top: 10px; border-top: 1px dashed #cbd5e1; }
  `;
  doc.head.appendChild(style);

  const header = doc.createElement('div');
  header.className = 'header';
  const left = doc.createElement('div');
  const h1 = doc.createElement('h1');
  h1.textContent = 'TIBBİ KONSÜLTASYON İSTEK FORMU';
  const sub = doc.createElement('div');
  sub.className = 'sub';
  sub.textContent = brans ? `İlgili Uzmanlık: ${brans}` : 'Diş Hekimliği Kliniği';
  left.append(h1, sub);

  const right = doc.createElement('div');
  right.className = 'meta';
  right.textContent = [tarihLabel ? `Tarih: ${tarihLabel}` : '', doktorAdi ? `İsteyen: ${doktorAdi}` : ''].filter(Boolean).join('  |  ');
  header.append(left, right);

  const bodyDiv = doc.createElement('div');
  bodyDiv.className = 'body';
  bodyDiv.textContent = metin;

  const replyBox = doc.createElement('div');
  replyBox.className = 'reply-box';
  const replyTitle = doc.createElement('div');
  replyTitle.className = 'reply-title';
  replyTitle.textContent = `${brans ? `${brans.toLocaleUpperCase('tr-TR')} ` : ''}KONSÜLTAN HEKİM GÖRÜŞÜ VE ÖNERİLERİ`;
  const signRow = doc.createElement('div');
  signRow.className = 'sign-row';
  const s1 = doc.createElement('span');
  s1.textContent = 'Tarih: .... / .... / 20....';
  const s2 = doc.createElement('span');
  s2.textContent = 'Konsültan Hekim Ad Soyad / Kaşe / İmza';
  signRow.append(s1, s2);
  replyBox.append(replyTitle, signRow);

  doc.body.append(header, bodyDiv, replyBox);
  w.focus();
  w.print();
  return true;
}
