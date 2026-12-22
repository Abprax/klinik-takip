// Bugün ekranındaki tek "Bekleyen işler" listesi: cerrahi, ortodonti, laboratuvar, teklif ve notlar
// aynı biçime indirilir ve en çok geciken üstte olacak şekilde sıralanır.
import { cerrahiMesaji, GOREV_TURLERI } from '../../lib/cerrahi';
import { ortoKontrolMesaji } from '../../lib/orto';
import { evreMetni, PLAK_TESLIM_GUN } from '../../lib/ortoDonem';
import { sonHaberMetni } from '../../lib/teklifTakip';
import { formatDateTR, formatTL, parseIsoDateLocal } from '../../lib/utils';
import { buildWaMeUrl, normalizeTurkishPhoneToE164 } from '../../lib/whatsappReminderUtils';

export const IS_TURLERI = {
  cerrahi: 'Cerrahi',
  orto: 'Ortodonti',
  lab: 'Laboratuvar',
  teklif: 'Teklif',
  not: 'Notlar',
};

// "Aylık Kontrol" → "Aylık kontrol"
const cumle = (s) => s.charAt(0) + s.slice(1).toLocaleLowerCase('tr-TR');
const gunFarki = (iso, bugun) => Math.round((parseIsoDateLocal(bugun) - parseIsoDateLocal(iso)) / 86400000);

/** Hazır mesajla WhatsApp'ı açan işlev; telefon geçersizse boş */
const whatsapp = (telefon, mesaj) => {
  const tel = normalizeTurkishPhoneToE164(telefon);
  return tel.valid ? () => window.open(buildWaMeUrl(tel.normalized, mesaj), '_blank', 'noopener,noreferrer') : null;
};

function cerrahiIsleri(data, onAction) {
  return (data?.items || []).flatMap((i) => {
    const isler = [];
    const g = i.acilGorevler[0];
    if (g) {
      const wa = whatsapp(i.telefon, cerrahiMesaji(i, g, data.klinikAdi));
      const [durum, renk, sira] =
        g.durum === 'gecmis'
          ? [`${g.gecikmeGun} gün gecikti`, 'red', g.gecikmeGun]
          : g.durum === 'yaklasan'
          ? [`${g.kalanGun} gün kaldı`, 'mut', -g.kalanGun]
          : [g.belirsiz ? 'Zamanı geldi, başlık tarihi belirsiz' : g.erken ? `Bakılabilir, hedef ${formatDateTR(g.hedef)}` : 'Zamanı geldi', 'amb', 0];
      const digerGorevler = i.acilGorevler.slice(1).map((x) => GOREV_TURLERI[x.tur]);
      isler.push({
        id: `c-${i.hasta}`,
        tur: 'cerrahi',
        hasta: i.hasta,
        ne: cumle([GOREV_TURLERI[g.tur], ...digerGorevler].join(', ')),
        dis: g.dis || '',
        durum,
        renk,
        sira,
        eylem: ['Randevu ver', () => onAction('randevu', i, { gorev: g })],
        diger: [
          wa && ['WhatsApp mesajı', wa],
          (g.tur === 'dikis' || g.tur === 'kontrol') && [
            g.tur === 'dikis' ? 'Dikiş alındı' : 'Kontrol yapıldı',
            () => onAction('kontrol', i, { gorev: g }),
          ],
        ],
      });
    }
    if (i.bilgiEksik.length > 0) {
      isler.push({
        id: `b-${i.hasta}`,
        tur: 'cerrahi',
        hasta: i.hasta,
        ne: 'Ameliyat sonrası bilgilendirme',
        durum: 'Henüz verilmedi',
        renk: 'amb',
        sira: 0,
        eylem: ['Bilgi ver', () => onAction('bilgi', i, { tarih: i.bilgiEksik[0] })],
      });
    }
    return isler;
  });
}

function ortoIsleri(data, onRandevu) {
  return (data?.items || []).flatMap((i) => {
    const ortak = { id: `o-${i.id}`, tur: 'orto', hasta: i.hasta, ne: 'Ortodonti kontrolü' };
    if (i.takipte && i.evreler?.length) ortak.ne += `, ${evreMetni(i).toLocaleLowerCase('tr-TR')}`;
    let durum = null;
    if (i.takip === 'gecmis') durum = [`${-i.kalanGun} gün gecikti`, 'red', -i.kalanGun];
    else if (i.takip === 'yaklasan') durum = [i.kalanGun === 0 ? 'Kontrol günü bugün' : `${i.kalanGun} gün kaldı`, 'mut', -i.kalanGun];
    else if (i.takip === 'belirsiz') durum = ['Kontrol tarihi girilmemiş', 'amb', 0];
    else if (i.asama === 'hazir' && !i.randevu && !i.plakBekliyor) {
      ortak.ne = 'Ortodonti başlangıcı';
      durum = ['Randevu bekliyor', 'amb', 0];
    } else if (i.plakBekliyor) {
      const gun = Math.max(0, ...(i.plakBekleyenler || []).map((b) => b.gun || 0));
      const gecikti = gun > PLAK_TESLIM_GUN;
      ortak.ne = 'Plak teslimi';
      durum = [gun > 0 ? `${gun} gündür bekleniyor` : 'Bekleniyor', gecikti ? 'red' : 'amb', gecikti ? gun - PLAK_TESLIM_GUN : 0];
    } else if (i.sokumVar) {
      ortak.ne = 'Tedavi bitti, aşaması hâlâ aktif';
      durum = ['Aşama güncellenecek', 'amb', 0];
    }
    if (!durum) return [];
    const randevusuz = !i.randevu || i.randevuKontrolDisi;
    const wa = i.takipte && randevusuz ? whatsapp(i.telefon, ortoKontrolMesaji(i, data.klinikAdi)) : null;
    return [
      {
        ...ortak,
        durum: durum[0],
        renk: durum[1],
        sira: durum[2],
        eylem: randevusuz ? ['Randevu ver', () => onRandevu(i)] : null,
        diger: [wa && ['WhatsApp mesajı', wa]],
      },
    ];
  });
}

/** İş listesini kurar. yetkili=false (hekim hesabı) ise cerrahi ve ortodonti satırlarında işlem düğmesi olmaz. */
export function bekleyenIsler({ dashboard, cerrahiData, ortoData, yetkili, islevler }) {
  const d = dashboard || {};
  const f = islevler;
  const klinik = [...cerrahiIsleri(cerrahiData, f.cerrahi), ...ortoIsleri(ortoData, f.ortoRandevu)].map((i) =>
    yetkili ? i : { ...i, eylem: null, diger: [] }
  );
  const lab = [
    ...(d.waitingPickupLabs || []).map((l) => ({
      id: `lg-${l.id}`,
      tur: 'lab',
      hasta: l.hasta,
      ne: [l.isAdi, l.lab].filter(Boolean).join(', '),
      durum: 'Laboratuvara gidecek',
      renk: 'amb',
      sira: 0,
      eylem: ['Laba verildi', () => f.labVerildi(l)],
    })),
    ...(d.pendingLabs || []).map((l) => ({
      id: `lb-${l.id}`,
      tur: 'lab',
      hasta: l.hasta,
      ne: [l.isAdi, l.lab].filter(Boolean).join(', '),
      durum: l.daysWaiting > 0 ? `${l.daysWaiting} gündür laboratuvarda` : 'Laboratuvardan bekleniyor',
      renk: l.isDelayed ? 'red' : 'mut',
      sira: l.isDelayed ? l.daysWaiting : -1,
      eylem: ['Geldi', () => f.labGeldi(l)],
    })),
  ];
  const teklif = (d.kararBekleyenHastalar || []).map((k) => ({
    id: `t-${k.hastaAdi}`,
    tur: 'teklif',
    hasta: k.hastaAdi,
    ne: ['Teklif kararı', k.bekleyenTutar > 0 && formatTL(k.bekleyenTutar), sonHaberMetni(k.teklifTakip)].filter(Boolean).join(', '),
    durum: `${k.gecenGun} gündür karar bekliyor`,
    renk: 'amb',
    sira: k.gecenGun / 10,
    eylem: ['Haber ver', () => f.haberVer(k)],
    teklif: k,
  }));
  const notlar = [...(d.overdueNotes || []), ...(d.todayNotes || [])].map((n) => {
    const gecikme = d.todayIso ? gunFarki(n.tarih, d.todayIso) : 0;
    return {
      id: `n-${n.id}`,
      tur: 'not',
      baslik: n.baslik || 'Not',
      ne: n.icerik,
      durum: gecikme > 0 ? `${gecikme} gün gecikti` : 'Bugün',
      renk: gecikme > 0 ? 'red' : 'mut',
      sira: gecikme,
      eylem: ['Tamamla', () => f.notTamam(n)],
    };
  });
  return [...klinik, ...lab, ...teklif, ...notlar].sort((a, b) => b.sira - a.sira);
}
