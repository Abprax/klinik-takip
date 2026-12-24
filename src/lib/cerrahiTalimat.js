// Ameliyat sonrası hasta bilgilendirme metni: yapılan işleme ve takip tarihlerine göre hazırlanır.
// Metin ekranda düzenlenir, sonra yazdırılır ya da WhatsApp ile gönderilir.
import { CERRAHI_ISLEM, cerrahiGunOzeti, gunEkle, isGreftIslemi, iyilesmeSuresi } from './cerrahi.js';
import { aralikEkle } from './orto.js';
import { formatDateTR, isImplantPlacementProcedure } from './utils.js';

const HASTA_DILI = {
  [CERRAHI_ISLEM.implant]: 'İmplant yerleştirme',
  [CERRAHI_ISLEM.immediat]: 'Diş çekimi ve aynı seansta implant yerleştirme',
  [CERRAHI_ISLEM.greft]: 'Kemik grefti (kemik tozu)',
  [CERRAHI_ISLEM.tekMembran]: 'Membran uygulaması',
  [CERRAHI_ISLEM.membran]: 'Kemik grefti (kemik tozu) ve membran',
  [CERRAHI_ISLEM.kapaliSinus]: 'Sinüs lifting (kapalı)',
  [CERRAHI_ISLEM.acikSinus]: 'Sinüs lifting (açık)',
  [CERRAHI_ISLEM.sokum]: 'İmplantın çıkarılması',
};

const madde = (list) => list.map((s) => `• ${s}`).join('\n');
const randevuMetni = (r) => `${formatDateTR(r.tarih)} ${r.baslangicSaati || ''}`.trim();

/** item: hesaplaCerrahiDurum çıktısı. ameliyatTarihi verilmezse son ameliyat esas alınır. */
export function cerrahiBilgiMetni({ item, ameliyatTarihi = '', klinik = 'Kliniğimiz' }) {
  const ameliyat = item.ameliyatlar.find((a) => a.tarih === ameliyatTarihi) || item.ameliyatlar[0];
  if (!ameliyat) return '';
  const { tarih, islemler } = ameliyat;
  const implantVar = islemler.some((i) => isImplantPlacementProcedure(i.islem));
  const greftVar = islemler.some((i) => isGreftIslemi(i.islem));
  const sinusVar = islemler.some((i) => [CERRAHI_ISLEM.kapaliSinus, CERRAHI_ISLEM.acikSinus].includes(i.islem));

  const gorev = (turler) => item.gorevler.find((g) => turler.includes(g.tur) && g.kaynak === tarih);
  const iyilesme = gorev(['ust_yapi', 'implant']);
  const sure = iyilesme ? { min: iyilesme.tarih, hedef: iyilesme.hedef } : iyilesmeSuresi(tarih, greftVar);
  const dikisRandevu = gorev(['dikis'])?.randevu;
  const dikisBas = gunEkle(tarih, 7);

  const bolumler = [
    `Sayın ${item.hasta},\n${formatDateTR(tarih)} tarihinde kliniğimizde cerrahi işleminiz yapıldı. Rahat bir iyileşme için lütfen aşağıdakileri okuyun.`,

    `YAPILAN İŞLEM\n${madde(
      islemler.map((i) => `${HASTA_DILI[i.islem] || i.islem}${i.disNo ? ` (diş bölgesi: ${i.disNo})` : ''}`)
    )}`,

    `İLK 24 SAAT\n${madde([
      'Ağzınızdaki tamponu yaklaşık 30 dakika sıkıca ısırın, sonra atın. Hafif sızıntı şeklinde kanama normaldir.',
      'Uyuşukluk geçene kadar bir şey yemeyin; dudağınızı ve yanağınızı ısırabilirsiniz.',
      'Tükürmeyin, ağzınızı çalkalamayın, pipet kullanmayın. Pıhtı yerinden oynarsa kanama başlar ve iyileşme gecikir.',
      'Yanağınıza dışarıdan soğuk uygulayın: 10 dakika uygulayın, 10 dakika ara verin. Buzu doğrudan cilde değdirmeyin.',
      'Sıcak yiyecek, içecek, banyo ve ağır hareketten kaçının. Başınız biraz yüksekte yatın.',
    ])}`,

    `İLK GÜNLER\n${madde([
      'Hekiminizin yazdığı ilaçları tarif edildiği şekilde kullanın, kendi kendinize bırakmayın. Düzenli kullandığınız ilaçları hekiminize danışmadan kesmeyin.',
      'Yumuşak ve ılık gıdalarla beslenin, diğer tarafla çiğneyin.',
      'Sigara ve alkol kullanmayın. Sigara iyileşmeyi geciktirir ve işlemin başarısını düşürür.',
      'Dişlerinizi fırçalamaya devam edin, yalnızca işlem yapılan bölgeye dokunmayın. Gargara verildiyse ertesi günden itibaren kullanın.',
      `${ameliyat.dikisYok ? 'Yara yeriyle' : 'Dikişlerle ve yara yeriyle'} dilinizle veya elinizle oynamayın.`,
      'Şişlik ve morluk 2-3 gün artabilir, sonra azalır. Bu beklenen bir durumdur.',
      'Takıp çıkarılan proteziniz varsa hekiminiz izin vermeden takmayın.',
      ...(greftVar ? ['Kemik grefti yapıldığı için ağzınıza az miktarda kum gibi tanecik gelmesi normaldir.'] : []),
    ])}`,

    ...(sinusVar
      ? [
          `SİNÜS İŞLEMİ İÇİN EK UYARILAR\nHekiminiz izin verene kadar:\n${madde([
            'Burnunuzu sümkürmeyin, yalnızca nazikçe silin.',
            'Hapşırırken ağzınızı açık tutun, burnunuzu kapatmayın.',
            'Uçak yolculuğu, dalış, ağır kaldırma ve balon şişirme gibi basınç yapan hareketlerden kaçının.',
            'Burundan hafif kan gelmesi olabilir; devam ederse bizi arayın.',
          ])}`,
        ]
      : []),

    `RANDEVULARINIZ\n${madde([
      ...(ameliyat.dikisYok
        ? implantVar || greftVar
          ? []
          : ['Kontrol: hekiminizin belirttiği tarihte']
        : [
            dikisRandevu
              ? `Dikiş alımı: ${randevuMetni(dikisRandevu)}`
              : `Dikiş alımı: ${formatDateTR(dikisBas)} - ${formatDateTR(gunEkle(tarih, 10))} arasında`,
          ]),
      ...(implantVar || greftVar
        ? [
            ameliyat.dikisYok
              ? `Aylık kontrol: ayda bir, ilki ${formatDateTR(aralikEkle(tarih, '1a'))} civarında`
              : `Aylık kontrol: dikişten sonra ayda bir, ilki ${formatDateTR(aralikEkle(dikisBas, '1a'))} civarında`,
            implantVar
              ? `Üst yapı (implantın üstündeki diş) aşaması: yaklaşık ${formatDateTR(sure.hedef)}`
              : `İmplant için değerlendirme: yaklaşık ${formatDateTR(sure.hedef)}`,
          ]
        : []),
    ])}`,

    ...(implantVar || greftVar
      ? [
          `NEDEN BEKLİYORUZ?\n${
            implantVar
              ? 'İmplant, çene kemiğinizin ona sıkıca kaynamasıyla sağlamlaşır. Bu kaynaşma tamamlanmadan üstüne diş yapılırsa implant yük altında oynayabilir ve kaybedilebilir.'
              : 'Yerleştirilen kemik tozunun zamanla kendi kemiğinize dönüşmesi gerekir. Yeterince olgunlaşmadan implant yerleştirilirse sağlam tutunamaz.'
          } ${
            greftVar
              ? 'Kemik grefti yapıldığı için bu süre en az 4,5 ay, genellikle 6 aydır.'
              : 'Bu süre en az 3 aydır.'
          } Kontrollerde iyileşmenize göre süre uzayabilir. Ağrınız olmasa bile aylık kontrollerinizi aksatmayın.`,
        ]
      : []),

    `HEMEN BİZİ ARAYIN\n${madde([
      'Tampona rağmen durmayan kanama',
      '3. günden sonra azalmak yerine artan ağrı veya şişlik',
      '38 derecenin üzerinde ateş, kötü koku veya iltihap gelmesi',
      ...(implantVar ? ['Birkaç günden uzun süren dudak veya çene uyuşukluğu, implantta oynama hissi'] : ['Birkaç günden uzun süren dudak veya çene uyuşukluğu']),
    ])}\nNefes almada veya yutkunmada zorluk olursa beklemeden 112'yi arayın.`,

    `Geçmiş olsun.\n${klinik}`,
  ];
  return bolumler.join('\n\n');
}

export function printCerrahiBilgi({ metin, hasta = '', klinik = '', tarihLabel = '' }) {
  const w = window.open('', '_blank', 'width=820,height=960');
  if (!w) return false;
  const doc = w.document;
  doc.open();
  doc.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body></body></html>');
  doc.close();
  doc.title = `Ameliyat Sonrası Bilgilendirme - ${hasta}`;

  const style = doc.createElement('style');
  style.textContent = `
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; margin: 0; font-size: 12.5px; line-height: 1.45; }
    header { border-bottom: 2px solid #4338ca; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
    h1 { margin: 0; font-size: 17px; color: #4338ca; }
    .meta { text-align: right; font-size: 11.5px; color: #475569; }
    section { margin: 0 0 10px; break-inside: avoid; white-space: pre-wrap; }
    h2 { margin: 0 0 2px; font-size: 12.5px; color: #3730a3; }
  `;
  doc.head.appendChild(style);

  const header = doc.createElement('header');
  const h1 = doc.createElement('h1');
  h1.textContent = 'Ameliyat Sonrası Bilgilendirme';
  const meta = doc.createElement('div');
  meta.className = 'meta';
  meta.textContent = [klinik, hasta, tarihLabel].filter(Boolean).join(' · ');
  header.append(h1, meta);
  doc.body.append(header);

  // Büyük harfle yazılmış ilk satır bölüm başlığıdır
  String(metin || '')
    .split(/\n{2,}/)
    .forEach((blok) => {
      const [ilk, ...kalan] = blok.split('\n');
      const section = doc.createElement('section');
      const baslik = kalan.length > 0 && ilk === ilk.toLocaleUpperCase('tr-TR');
      if (baslik) {
        const h2 = doc.createElement('h2');
        h2.textContent = ilk;
        section.append(h2, doc.createTextNode(kalan.join('\n')));
      } else {
        section.textContent = blok;
      }
      doc.body.append(section);
    });
  w.focus();
  w.print();
  return true;
}

/** Cerrahi günü listesinin çıktısı (cerrahiGunListesi sonucu) */
export function printCerrahiListesi({ liste, cerrah = '' }) {
  const w = window.open('', '_blank', 'width=820,height=960');
  if (!w) return false;
  const doc = w.document;
  doc.open();
  doc.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body></body></html>');
  doc.close();
  doc.title = `Cerrahi Listesi - ${formatDateTR(liste.tarih)}`;

  const style = doc.createElement('style');
  style.textContent = `
    @page { size: A4; margin: 16mm; }
    body { font-family: "Segoe UI", Roboto, Arial, sans-serif; color: #000; margin: 0; font-size: 16px; line-height: 1.5; }
    h1 { margin: 0; font-size: 24px; }
    p { margin: 2px 0 12px; font-size: 13px; color: #333; }
    table { width: 100%; border-collapse: collapse; }
    tr { break-inside: avoid; }
    td { padding: 7px 4px; border-bottom: 1px solid #bbb; vertical-align: top; }
    td:first-child { width: 70px; font-weight: 700; font-variant-numeric: tabular-nums; }
  `;
  doc.head.appendChild(style);

  const h1 = doc.createElement('h1');
  h1.textContent = formatDateTR(liste.tarih);
  const p = doc.createElement('p');
  p.textContent = [cerrah, cerrahiGunOzeti(liste)].filter(Boolean).join(' · ');
  const table = doc.createElement('table');
  liste.satirlar.forEach((s) => {
    const tr = table.insertRow();
    tr.insertCell().textContent = s.saat;
    tr.insertCell().textContent = `${s.hasta} (${s.etiket})`;
  });
  doc.body.append(h1, p, table);
  w.focus();
  w.print();
  return true;
}
