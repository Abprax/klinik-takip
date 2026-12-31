import {
  DEFAULT_TARIFE,
  EXTRA_CERRAHI_PROCEDURES,
  KONSULTASYON_KAGIDI,
} from './constants';
import {
  buildCurrentTariffList,
  buildLegacyProtezNameMap,
  cerrahiTarifeEksikleri,
  DEFAULT_IMPLANT_BRAND_PRICES,
  DEFAULT_ORTO_PRIM_ORANI,
  detectProcedureMeta,
  getOrtoPrimOrani,
  hesaplaOrtoPrim,
  IMPLANT_BRAND_CATEGORY,
  IMPLANT_BRAND_SUBCATEGORY,
  IMPLANT_RESIMANTASYON_ISLEM,
  SABIT_PROTEZ_RESIMANTASYON_ISLEM,
  isHiddenMetaTariffRow,
  isImplantBrandTariffRow,
  isOrtoPrimOraniTariffRow,
  isPrimsizCerrahi,
  normalizeCategoryName,
  ORTO_PRIM_ORANI_CATEGORY,
  ORTO_PRIM_ORANI_ISLEM,
} from './procedureCatalog';
import { matchPatientName } from './patientNameMatcher';
import {
  buildNoteWithTeklifTakip,
  aktifSecenekler,
  bekleyenPlanToplami,
  fiyatlariOku,
  kesinPlanlar,
  normalizeTeklif,
  parseTeklifTakip,
  secenekEtiketi,
  teklifGunFarki,
  teklifTutarlari,
  TEKLIF_TAKIP_TUR,
} from './teklifTakip';
import {
  DEFAULT_ILACLAR,
  DEFAULT_PRESETLER,
  normalizeIlacAdi,
  normalizeIlacKategori,
  toReceteItem,
} from './receteData';
import {
  deleteFilmFile,
  FILM_URL_TTL_SECONDS,
  getSignedFilmUrls,
  uploadFilmFile,
} from './storageAdapter';
import { supabase } from './supabase';
import { hastaAdKumesi, hatirlatilanNotlar, hekimeOzelOzet } from './anaSayfa';
import { numaraOrtaklari } from './gelenKutusu';
import { getDoktorId, getKlinikId, isDoctorRole, todayIsoIstanbul } from './role';
import {
  computePaymentCardLedger,
  packAciklamaWithFallbackToplam,
  roundCurrency,
  sortPaymentsChronologicalAsc,
  unpackPaymentRowFields,
} from './paymentCard';
import {
  AMELIYAT_ONCESI,
  cerrahiDurumlari,
  cerrahiTakipListesi,
  cerrahiRandevuluListe,
  CERRAHI_BILGI_TUR,
  CERRAHI_ISLEM,
  CERRAHI_KATEGORI,
  gunEkle,
  isCerrahiAmeliyat,
  isCerrahUzmanlik,
  isProtezAsamasiRandevusu,
  takibiBirakan,
  isIyilesmeBasligi,
  isSutur,
  DIKIS_ATILMADI,
  dikisSorulur,
  baslikSorulur,
  baslikTakilanDisler,
  BASKA_HEKIM,
  CEKIM_ISLEM,
  cekimiKayitsizDisler,
  cekimSorulur,
  SUTUR_ISLEM,
  ekIslemAdedi,
  ondalikSayi,
} from './cerrahi';
import { katalogBirlestir, ogrenilecekler, refDuzelt } from './implantKatalog';
import { sabitlenecekKararlar } from './implantKontrol';
import { hesaplaOdemeDurumu, tahsilatToplami } from './odemeTakip';
import { gecerliKontrol, primsizNot } from './primListesi';
import { primsizDonemde } from './primsizDonem';
import { MESAJ_BEKLEME_GUN, ODEME_ARAMA_TUR, ODEME_MESAJ_TUR } from './borcTakip';
import { cakisanRandevular } from './randevuCakisma';
import {
  ayniIslem,
  eskiGundeKalanRandevu,
  immediatCekimi,
  kaydinRandevusu,
  planliKardesler,
  randevuKayitlari,
} from './randevuIslemleri';
import {
  birlikteAdaylari,
  birlikteIslemleri,
  birlikteSorulur,
  buildDonusumAdimlari,
  classifyProtezIslem,
  labIsiDisleri,
  protezOnAdimEksikleri,
  tekTekDisler,
} from './protezVakalari';
import {
  aralikEkle,
  buildOrtoListe,
  isOrtoKategori,
  ORTO_CENELER,
  ORTO_ISLEM,
  ORTO_KATEGORI,
  ORTO_PEKISTIRME_ISLEMDEN,
  ORTO_PEKISTIRME_TURLERI,
  ORTO_VARSAYILAN_PRIM,
  ortoCevapDonemleri,
  ortoEksikYama,
  ortoTedaviCeneleri,
  varsayilanAralik,
} from './orto';
import { macrodentalIslemOner } from './macrodentalIslem';
import { takipRandevusu } from './protezTakip';
import { ortoListeyeGecmisEkle, pekistirmeDonemi, telDonemi } from './ortoDonem';
import {
  addDaysIso,
  addMinutesToTime,
  buildNoteWithTags,
  canMergePlanItems,
  computeMergedPlanAdet,
  compressImageToJpeg,
  createThumbnailJpeg,
  doesRecordMatchPlanProcedure,
  evaluateKanalUstuDolgu,
  formatDateTR,
  getDisSimantasyonUnitPrim,
  getKanalUstuDolguValidationError,
  getNearest15MinSlot,
  getPlanKapanisDisleri,
  getProcedureDefaultFee,
  getProcedureUnitPrim,
  getProtezDeliveryUnitPrim,
  getToothBasedUnitPrim,
  groupContiguousBridgeTeeth,
  getSelectedProtezMeta,
  getSelectedToothCount,
  formatTL,
  hasPrimsizTag,
  isImplantPlacementProcedure,
  isKanalUstuDolguProcedure,
  isMuayeneProcedure,
  isNonClinicalRecord,
  isSessionOnlyProcedure,
  parseIsoDateLocal,
  parseNoteMetadata,
  parseRecordTeeth,
  parseTimeRange,
  parseBirlikteDisler,
  setAdetTag,
  setBirlikteTag,
  setTeslimFormuTag,
  setDestekTag,
  setProtezBitisTag,
  sortTeethFdi,
  isKayitsizDisHasta,
  isUzmanHekim,
  mergeDisNoTexts,
  mergePlanNotes,
  KAYITSIZ_DIS_HASTA,
  stripKayitsizKisiFromNote,
  sortRecordsByDateDesc,
  stripPrimsizTag,
  toIsoDateLocal,
  formatClinicalNote,
} from './utils';
import {
  AYRILMIS_PROTEZ_ITEM,
  SABIT_TAMIR_TURU,
  buildLabNoteWithMeta,
  getAutoLabAction,
  getLabDisNo,
  getDefaultExpectsForStep,
  getDefaultLab,
  getLabAutomationForProcedure,
  getLabKarariStageOptions,
  getNextOutgoingStepForGelen,
  getRptStage,
  isLabActionNotDelivered,
  isLabItemConsumedByProcedure,
  isLabStepPassed,
  isLabKarariItem,
  isPermanentDeliveryInfo,
  isRptAction,
  LAB_KARARI_ITEM,
  LABS,
  parseLabNoteMetadata,
  planClinicRecordsForLabClose,
  REVIZYON_STEP_NAME,
  resolveLabStepForAction,
  resolvePendingExpectsForLabItem,
  TAMIR_LAB_ACTIONS,
  YUKSEKLIK_LAB_ACTIONS,
} from './labFlows';
import {
  buildWaMeUrl,
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_REMINDER_TEMPLATES,
  formatTurkishPhoneInput,
  isBridgeOnline,
  normalizeTurkishPhoneToE164,
  pickReminderPhoneRaw,
  pickTemplateForAppointment,
  renderReminderMessage,
} from './whatsappReminderUtils';
import {
  LAB_DIGEST_DEFAULTS,
  LAB_DIGEST_TUR_MANUEL,
  attachLabAppointmentTimes,
  buildLabDigestMessage,
  compareLabBeklenen,
  compareLabGidecek,
  getLabDigestLabNames,
  groupLabDigestItems,
  labAppointmentDates,
  labDigestLogTitle,
  normalizeLabDigestDays,
  normalizeLabPhones,
} from './labWhatsAppUtils';

export { FILM_URL_TTL_SECONDS };

const PAGE_SIZE = 1000;

// ILIKE desenindeki joker karakterleri (%, _) ve kaçış karakterini (\) düz metin yapar;
// aksi halde "Ali_Veli" gibi adlar fazladan satır çeker, "\" içeren adlar ise hiç eşleşmez.
function escapeLikePattern(value) {
  return String(value || '').replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

async function fetchAllRows(buildQuery) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery().range(from, from + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    const page = data || [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return { data: rows, error: null };
}

// Doktor hesabı işlem kayıtlarını prim gizleyen görünümden okur (başka hekimin primi NULL gelir).
function kayitOkumaTablosu() {
  return isDoctorRole() ? 'kayitlar_gorunum' : 'kayitlar';
}

const YETKI_YOK_MESAJI =
  'Bu işlem yapılamadı: kayıt size ait değil (başka bir hekime ait olabilir), yetkiniz yok ya da kayıt artık mevcut değil.';

// Silmenin gerçekten bir satırı etkilediğini doğrular. RLS'nin süzdüğü silme hata vermez, 0 satır siler;
// bu durumda kullanıcıya yanlışlıkla "silindi" denmemesi için hata fırlatılır.
async function deleteByIdChecked(table, id) {
  const { data, error } = await supabase.from(table).delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(YETKI_YOK_MESAJI);
}

async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) throw new Error('Oturum bulunamadı. Lütfen tekrar giriş yapın.');
  return data.user;
}

// ---------------------------------------------------------------------------
// MAPPERS
// ---------------------------------------------------------------------------

function mapDoctorRow(row) {
  // Hekim başına tek satır; ilişki dizi olarak da dönebilir
  const donem = [row.doktor_primsiz_donemleri || []].flat()[0];
  return {
    id: row.id,
    adSoyad: row.ad_soyad || '',
    unvan: row.unvan || 'Dt.',
    uzmanlik: row.uzmanlik || 'Genel Diş Hekimi',
    renk: row.renk || 'teal',
    telefon: row.telefon || '',
    aktif: row.aktif !== false,
    not: row.not_text || '',
    primsizDonem: donem ? { baslangic: donem.baslangic || '', bitis: donem.bitis || '' } : null,
    createdAt: row.created_at || '',
  };
}

function mapTarifeRow(row) {
  return {
    id: row.id,
    islemAdi: row.islem_adi,
    kategori: normalizeCategoryName(row.kategori || 'Dış Hasta & Diğer'),
    altKategori: row.alt_kategori || '',
    birimPrim: Number(row.birim_prim) || 0,
    hastaUcreti: Number(row.hasta_ucreti) || 0,
    seansBazli: Boolean(row.seans_bazli),
  };
}

/**
 * Hastaya verilen fiyat; verilmemişse null. secenekler doluysa hasta iki seçenekten birini henüz seçmemiştir
 * (fiyat 0); seçince fiyat o seçeneğin fiyatı, secilen kodu olur.
 */
function mapTeklifFiyat(row) {
  const fiyat = Number(row?.teklif_fiyati) || 0;
  const fiyatlar = fiyatlariOku(row?.teklif_secenekler);
  const secenekler = fiyatlar.filter((s) => s.kod);
  if (fiyat <= 0 && secenekler.length === 0) return null;
  const secilen = row.teklif_secilen || '';
  const kayit = fiyat > 0 ? fiyatlar.find((s) => s.kod === secilen) : null;
  return {
    fiyat,
    listeToplami: Number(row.teklif_liste_toplami) || 0,
    listeEksik: kayit ? kayit.eksik : null,
    adet: kayit?.adet || 0,
    tutar: kayit?.tutar || 0,
    kartToplami: Number(row.teklif_kart_toplami) || 0,
    odemeId: row.teklif_odeme_id || '',
    secilen,
    secenekler,
  };
}

function mapPatientRow(row) {
  return {
    id: row.id,
    hastaAdi: row.hasta_adi || '',
    protokolNo: row.protokol_no || '',
    telefon: row.telefon || '',
    telefon2: row.telefon2 || '',
    iletisimKisi: row.iletisim_kisi || '',
    hatirlatmaIletisim: row.hatirlatma_iletisim === true,
    tcNo: row.tc_no || '',
    dogumTarihi: row.dogum_tarihi || '',
    doktorId: row.doktor_id || '',
    doktorGecmisi: Array.isArray(row.doktor_gecmisi) ? row.doktor_gecmisi : [],
    ...(() => {
      // Gizli teklif takip etiketi kullanıcı notundan ayrılır.
      const { cleanNote, teklif } = parseTeklifTakip(row.not_text);
      return { not: cleanNote, teklifTakip: teklif };
    })(),
    teklifFiyat: mapTeklifFiyat(row),
    ortakHesap: row.ortak_hesap || '',
    createdAt: row.created_at || '',
  };
}

function mapRecordRow(row) {
  return {
    id: row.id,
    tarih: row.tarih || '',
    saat: row.saat || '',
    hasta: row.hasta || '',
    doktorId: row.doktor_id || '',
    disNo: row.dis_no || '',
    islem: row.islem || '',
    kategori: row.kategori || '',
    adet: Number(row.adet) || 0,
    birimPrim: Number(row.birim_prim) || 0,
    toplamPrim: Number(row.toplam_prim) || 0,
    birimUcret: Number(row.birim_ucret) || 0,
    toplamUcret: Number(row.toplam_ucret) || 0,
    not: row.not_text || '',
    teslimDurumu: row.teslim_durumu || '',
    simantasyonDurumu: row.simantasyon_durumu || '',
    olusturmaZamani: row.created_at || '',
    primGizli: Boolean(row.prim_gizli),
  };
}

function mapPaymentRow(row) {
  const { toplamTutar, aciklama } = unpackPaymentRowFields(row);
  return {
    id: row.id,
    hasta: row.hasta || '',
    doktorId: row.doktor_id || '',
    tarih: row.tarih || '',
    tarihBitis: row.tarih_bitis || '',
    tarihBelirsiz: !row.tarih,
    toplamTutar,
    tutar: Number(row.tutar) || 0,
    odemeYontemi: row.odeme_yontemi || 'Nakit',
    ortoTur: row.orto_tur || '',
    aciklama,
    createdAt: row.created_at || '',
  };
}

function mapTreatmentPlanRow(row) {
  return {
    id: row.id,
    hasta: row.hasta || '',
    doktorId: row.doktor_id || '',
    tarih: row.tarih || '',
    disNo: row.dis_no || '',
    islem: row.islem || '',
    adet: Number(row.adet) || 1,
    birimUcret: Number(row.birim_ucret) || 0,
    toplamUcret: Number(row.toplam_ucret) || 0,
    durum: row.durum || 'Planlandı',
    // Hastaya sunulan seçenek ('' = ortak); secilmedi: hasta diğer seçeneği kabul etti (durum İptal)
    secenek: row.secenek || '',
    secilmedi: row.secilmedi === true && row.durum === 'İptal',
    not: row.not_text || '',
    tamamlananKayitId: row.tamamlanan_kayit_id || null,
    createdAt: row.created_at || '',
  };
}

function mapAppointmentRow(row) {
  return {
    id: row.id,
    tarih: row.tarih || '',
    baslangicSaati: row.baslangic_saati || '',
    bitisSaati: row.bitis_saati || '',
    hasta: row.hasta || '',
    doktorId: row.doktor_id || '',
    disNo: row.dis_no || '',
    islem: row.islem || '',
    durum: row.durum || 'Planlandı',
    not: row.not_text || '',
    olusturmaZamani: row.created_at || '',
  };
}

function mapFilmRow(row) {
  return {
    id: row.id,
    hasta: row.hasta || '',
    doktorId: row.doktor_id || '',
    filmTarihi: row.film_tarihi || '',
    filmSaati: row.film_saati || '',
    filmTuru: row.film_turu || 'Panoramik',
    disNo: row.dis_no || '',
    not: row.not_text || '',
    storageProvider: row.storage_provider || 'supabase',
    storagePath: row.storage_path || '',
    thumbPath: row.thumb_path || '',
    driveFileId: row.drive_file_id || '',
    konsultasyonId: row.konsultasyon_id || '',
    yuklemeZamani: row.created_at || '',
  };
}

export function mapPendingFilmRow(row) {
  return {
    id: row.id,
    waMessageId: row.wa_message_id || '',
    waGroupName: row.wa_group_name || '',
    waSender: row.wa_sender || '',
    rawCaption: row.raw_caption || '',
    parsedName: row.parsed_name || '',
    parsedNote: row.parsed_note || '',
    filmTuru: row.film_turu || 'Panoramik',
    disNo: row.dis_no || '',
    filmTarihi: row.film_tarihi || '',
    filmSaati: row.film_saati || '',
    storageProvider: row.storage_provider || 'supabase',
    storagePath: row.storage_path || '',
    thumbPath: row.thumb_path || '',
    suggestedPatient: row.suggested_patient || '',
    matchConfidence: Number(row.match_confidence) || 0,
    matchCandidates: Array.isArray(row.match_candidates) ? row.match_candidates : [],
    durum: row.durum || 'bekliyor',
    linkedFilmId: row.linked_film_id || null,
    createdAt: row.created_at || '',
  };
}

function mapNoteRow(row) {
  return {
    id: row.id,
    doktorId: row.doktor_id || '',
    baslik: row.baslik || '',
    icerik: row.icerik || '',
    tarih: row.tarih || '',
    renk: row.renk || 'yellow',
    createdAt: row.created_at || row.createdAt || '',
  };
}

function mapLabRow(row) {
  return {
    id: row.id,
    hasta: row.hasta || '',
    doktorId: row.doktor_id || '',
    protezTuru: row.protez_turu || '',
    lab: row.lab || '',
    yon: row.yon || '',
    durum: row.durum || '',
    isAdi: row.is_adi || '',
    disNo: row.dis_no || '',
    renk: row.renk || '',
    not: row.not_text || '',
    tarih: row.tarih || '',
    kaynakId: row.kaynak_id || null,
    createdAt: row.created_at || '',
  };
}

function sortRecordsChronological(records) {
  return [...records].sort((a, b) => {
    if (a.tarih === 'Belirsiz' && b.tarih !== 'Belirsiz') return -1;
    if (b.tarih === 'Belirsiz' && a.tarih !== 'Belirsiz') return 1;
    if (a.tarih !== b.tarih) return a.tarih < b.tarih ? -1 : 1;
    const sa = parseTimeRange(a.saat || '').start;
    const sb = parseTimeRange(b.saat || '').start;
    if (sa !== sb) {
      if (!sa) return 1;
      if (!sb) return -1;
      return sa < sb ? -1 : 1;
    }
    return a.olusturmaZamani < b.olusturmaZamani
      ? -1
      : a.olusturmaZamani > b.olusturmaZamani
      ? 1
      : 0;
  });
}

// ---------------------------------------------------------------------------
// DOKTORLAR
// ---------------------------------------------------------------------------

const DOKTOR_SUTUNLARI = '*, doktor_primsiz_donemleri(baslangic, bitis)';

export async function getDoctors() {
  const { data, error } = await fetchAllRows(() =>
    supabase.from('doktorlar').select(DOKTOR_SUTUNLARI).order('ad_soyad', { ascending: true }).order('id')
  );
  if (error) throw error;
  // Uzmanlar sonda: formlarda varsayılan hekim, her gün çalışan genel diş hekimlerinden seçilir.
  return (data || []).map(mapDoctorRow).sort((a, b) => Number(isUzmanHekim(a)) - Number(isUzmanHekim(b)));
}

/** Prim yazılmadan önce sorulur; veritabanı tetikleyicisi aynı kuralı ayrıca uygular. */
async function primsizDonemdeMi(doktorId, tarih) {
  if (!doktorId) return false;
  const { data, error } = await supabase
    .from('doktor_primsiz_donemleri')
    .select('baslangic, bitis')
    .eq('doktor_id', doktorId)
    .maybeSingle();
  if (error) throw error;
  return primsizDonemde(data, tarih);
}

/** Dönemi yazar (null: kaldırır). Dönemde önceden primli girilmiş kayıtlar değişmez, sayısı döner. */
async function savePrimsizDonem(doktorId, donem) {
  if (!donem) {
    const { error } = await supabase.from('doktor_primsiz_donemleri').delete().eq('doktor_id', doktorId);
    if (error) throw error;
    return 0;
  }
  const { error } = await supabase
    .from('doktor_primsiz_donemleri')
    .upsert(
      { doktor_id: doktorId, baslangic: donem.baslangic || null, bitis: donem.bitis || null },
      { onConflict: 'doktor_id' }
    );
  if (error) throw error;
  const { count, error: sayimErr } = await supabase
    .from('kayitlar')
    .select('id', { count: 'exact', head: true })
    .eq('doktor_id', doktorId)
    .gt('toplam_prim', 0)
    .gte('tarih', donem.baslangic || '0000-01-01')
    .lte('tarih', donem.bitis || '9999-12-31');
  if (sayimErr) throw sayimErr;
  return count || 0;
}

export async function saveDoctor(payload) {
  const id = String(payload?.id || '').trim();
  const adSoyad = String(payload?.adSoyad || '').trim();
  if (!adSoyad) throw new Error('Doktor adı soyadı boş bırakılamaz.');
  const donem = payload?.primsizDonem || null;
  if (donem?.baslangic && donem?.bitis && donem.bitis < donem.baslangic) {
    throw new Error('Primsiz dönemin bitişi başlangıcından önce olamaz.');
  }
  const primliUyari = (n) =>
    n > 0 ? ` Primsiz dönemde önceden girilmiş ${n} primli kayıt var; bunlar değiştirilmedi.` : '';

  const row = {
    ad_soyad: adSoyad,
    unvan: String(payload?.unvan || 'Dt.').trim() || 'Dt.',
    uzmanlik: String(payload?.uzmanlik || 'Genel Diş Hekimi').trim() || 'Genel Diş Hekimi',
    renk: String(payload?.renk || 'teal').trim() || 'teal',
    telefon: String(payload?.telefon || '').trim(),
    aktif: payload?.aktif !== false,
    not_text: String(payload?.not || '').trim(),
  };

  if (id) {
    const { data, error } = await supabase
      .from('doktorlar')
      .update(row)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;
    const primli = await savePrimsizDonem(id, donem);
    return {
      success: true,
      message: `Doktor bilgileri güncellendi.${primliUyari(primli)}`,
      doctor: { ...mapDoctorRow(data), primsizDonem: donem },
    };
  }

  const { data, error } = await supabase.from('doktorlar').insert(row).select('*').single();
  if (error) throw error;
  if (donem) await savePrimsizDonem(data.id, donem);
  return {
    success: true,
    message: `"${row.unvan} ${row.ad_soyad}" eklendi.`,
    doctor: { ...mapDoctorRow(data), primsizDonem: donem },
  };
}

export async function toggleDoctorActive(id, aktif) {
  const { data, error } = await supabase
    .from('doktorlar')
    .update({ aktif: Boolean(aktif) })
    .eq('id', id)
    .select(DOKTOR_SUTUNLARI)
    .single();
  if (error) throw error;
  return mapDoctorRow(data);
}

export async function deleteDoctor(id) {
  if (!id) throw new Error('Silinecek doktor ID eksik.');
  await deleteByIdChecked('doktorlar', id);
  return { success: true, message: 'Doktor kaydı silindi.' };
}

export async function getDoctorTrackingData(startDate, endDate) {
  const [doctors, tarife, { data: kRows, error: kErr }, { data: hRows, error: hErr }, { data: oRows, error: oErr }] =
    await Promise.all([
      getDoctors(),
      ensureDefaultTarife(),
      fetchAllRows(() =>
        supabase
          .from(kayitOkumaTablosu())
          .select('*')
          .gte('tarih', startDate)
          .lte('tarih', endDate)
          .order('id')
      ),
      fetchAllRows(() => supabase.from('hastalar').select('*').order('id')),
      fetchAllRows(() =>
        supabase
          .from('odemeler')
          .select('*')
          .gte('tarih', startDate)
          .lte('tarih', endDate)
          .order('id')
      ),
    ]);

  if (kErr) throw kErr;
  if (hErr) throw hErr;
  if (oErr) throw oErr;

  const records = (kRows || [])
    .map(mapRecordRow)
    .filter((r) => !isNonClinicalRecord(r))
    .sort(sortRecordsByDateDesc);
  const patientsList = (hRows || []).map(mapPatientRow);
  const payments = (oRows || []).map(mapPaymentRow);

  const statsMap = new Map();
  const ensureStat = (docId) => {
    const key = docId || 'unassigned';
    if (!statsMap.has(key)) {
      statsMap.set(key, {
        doktorId: docId || '',
        islemSatiri: 0,
        toplamAdet: 0,
        muayeneSayisi: 0,
        toplamPrim: 0,
        toplamUcret: 0,
        tahsilat: 0,
        atanmisHastaSayisi: 0,
        benzersizHastaSet: new Set(),
        byCategory: {},
        byProcedure: {},
        records: [],
      });
    }
    return statsMap.get(key);
  };

  doctors.forEach((d) => ensureStat(d.id));

  patientsList.forEach((p) => {
    if (p.doktorId) {
      ensureStat(p.doktorId).atanmisHastaSayisi += 1;
    }
  });

  records.forEach((rec) => {
    const st = ensureStat(rec.doktorId || '');
    const meta = parseNoteMetadata(rec.not);
    const isRev = Boolean(meta.revisedTo);
    st.records.push(rec);
    if (rec.hasta) st.benzersizHastaSet.add(rec.hasta.toLocaleLowerCase('tr-TR'));
    if (isRev) return;

    st.islemSatiri += 1;
    st.toplamAdet += rec.adet;
    st.toplamPrim += rec.toplamPrim;
    st.toplamUcret += rec.toplamUcret;

    if (isMuayeneProcedure(rec.islem, tarife)) {
      st.muayeneSayisi += rec.adet || 1;
    }

    const cat = rec.kategori || detectProcedureMeta(rec.islem, tarife).kategori || 'Dış Hasta & Diğer';
    if (!st.byCategory[cat]) {
      st.byCategory[cat] = { kategori: cat, adet: 0, toplamPrim: 0, toplamUcret: 0 };
    }
    st.byCategory[cat].adet += rec.adet;
    st.byCategory[cat].toplamPrim += rec.toplamPrim;
    st.byCategory[cat].toplamUcret += rec.toplamUcret;

    if (!st.byProcedure[rec.islem]) {
      st.byProcedure[rec.islem] = { islem: rec.islem, kategori: cat, adet: 0, toplamPrim: 0, toplamUcret: 0 };
    }
    st.byProcedure[rec.islem].adet += rec.adet;
    st.byProcedure[rec.islem].toplamPrim += rec.toplamPrim;
    st.byProcedure[rec.islem].toplamUcret += rec.toplamUcret;
  });

  // Ödemeler hekime bağlı değildir; tahsilat yalnızca klinik toplamı olarak verilir.
  const toplamTahsilat = tahsilatToplami(payments);

  const doctorSummaries = Array.from(statsMap.values()).map((st) => ({
    ...st,
    benzersizHastaSayisi: st.benzersizHastaSet.size,
    byCategoryList: Object.values(st.byCategory).sort((a, b) => b.toplamPrim - a.toplamPrim || b.adet - a.adet),
    byProcedureList: Object.values(st.byProcedure).sort((a, b) => b.toplamPrim - a.toplamPrim || b.adet - a.adet),
  }));

  return {
    doctors,
    patients: patientsList,
    records,
    payments,
    toplamTahsilat,
    doctorSummaries,
  };
}

// ---------------------------------------------------------------------------
// TARİFE
// ---------------------------------------------------------------------------

let cerrahiTarifeYazimi = null; // aynı anda gelen çağrılar "Membran" satırını iki kez eklemesin

async function cerrahiTarifeYaz({ duzeltmeler, eklenecekler }) {
  const sutun = { birimPrim: 'birim_prim', hastaUcreti: 'hasta_ucreti' };
  for (const d of duzeltmeler) {
    // Bu sırada başka cihazdan elle değiştirilen tutarın üstüne yazılmaz
    const { error } = await supabase.from('tarife').update({ [sutun[d.alan]]: d.yeni }).eq('id', d.id).eq(sutun[d.alan], d.eski);
    if (error) throw error;
  }
  if (eklenecekler.length === 0) return [];
  const { data: varOlan, error: okuErr } = await supabase.from('tarife').select('*').eq('islem_adi', eklenecekler[0].islem_adi).limit(1);
  if (okuErr) throw okuErr;
  if (varOlan.length > 0) return varOlan;
  const { data, error } = await supabase.from('tarife').insert(eklenecekler).select('*');
  if (error) throw error;
  return data || [];
}

let implantMarkaTarifeYazimi = null;

/**
 * Varsayılan implant marka fiyatlarını (OMNIcon 10.000 ₺, Medigma 25.000 ₺) tarifeye ekler.
 * Doktor hesabında yalnızca bellekte eklenir; yazılamazsa da bellekteki satırlarla döner.
 */
async function implantMarkaTarifeTamamla(rows) {
  const key = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
  const mevcut = new Set(rows.filter(isImplantBrandTariffRow).map((r) => key(r.islemAdi)));
  const eksik = DEFAULT_IMPLANT_BRAND_PRICES.filter((d) => !mevcut.has(key(d.marka)));
  if (eksik.length === 0) return rows;
  const toRow = (d) => ({
    islem_adi: d.marka,
    kategori: IMPLANT_BRAND_CATEGORY,
    alt_kategori: IMPLANT_BRAND_SUBCATEGORY,
    birim_prim: 0,
    hasta_ucreti: d.hastaUcreti,
    seans_bazli: false,
  });
  const bellekte = () => [...rows, ...eksik.map((d) => ({ ...mapTarifeRow(toRow(d)), id: null }))];
  if (isDoctorRole()) return bellekte();
  // Aynı adlı (marka olmayan) satır varsa çakışmasın diye eklenmez
  const adlar = new Set(rows.map((r) => key(r.islemAdi)));
  const yazilacak = eksik.filter((d) => !adlar.has(key(d.marka)));
  if (yazilacak.length === 0) return bellekte();
  implantMarkaTarifeYazimi ||= (async () => {
    const { data: varOlan, error: okuErr } = await supabase
      .from('tarife')
      .select('*')
      .eq('kategori', IMPLANT_BRAND_CATEGORY);
    if (okuErr) throw okuErr;
    const varKeys = new Set((varOlan || []).map((r) => key(r.islem_adi)));
    const ekle = yazilacak.filter((d) => !varKeys.has(key(d.marka))).map(toRow);
    if (ekle.length === 0) return varOlan || [];
    const { data, error } = await supabase.from('tarife').insert(ekle).select('*');
    if (error) throw error;
    return [...(varOlan || []), ...(data || [])];
  })().finally(() => {
    implantMarkaTarifeYazimi = null;
  });
  try {
    const yazilan = (await implantMarkaTarifeYazimi).map(mapTarifeRow);
    const ids = new Set(rows.map((r) => r.id));
    const sonuc = [...rows, ...yazilan.filter((r) => !ids.has(r.id))];
    const sonKeys = new Set(sonuc.filter(isImplantBrandTariffRow).map((r) => key(r.islemAdi)));
    const halaEksik = eksik.filter((d) => !sonKeys.has(key(d.marka)));
    return halaEksik.length
      ? [...sonuc, ...halaEksik.map((d) => ({ ...mapTarifeRow(toRow(d)), id: null }))]
      : sonuc;
  } catch (err) {
    console.warn('İmplant marka fiyatları tarifeye yazılamadı:', err?.message || err);
    return bellekte();
  }
}

let ortoOraniTarifeYazimi = null;

/**
 * Ortodonti prim oranı (%) sistem satırını (varsayılan %55) tarifeye ekler.
 * Doktor hesabında yalnızca bellekte eklenir; yazılamazsa da bellekteki satırla döner.
 */
async function ortoPrimOraniTarifeTamamla(rows) {
  if (rows.some(isOrtoPrimOraniTariffRow)) return rows;
  const toRow = () => ({
    islem_adi: ORTO_PRIM_ORANI_ISLEM,
    kategori: ORTO_PRIM_ORANI_CATEGORY,
    alt_kategori: 'Sistem Ayarı',
    birim_prim: DEFAULT_ORTO_PRIM_ORANI,
    hasta_ucreti: 0,
    seans_bazli: true,
  });
  const bellekte = (liste) => [...liste, { ...mapTarifeRow(toRow()), id: null }];
  if (isDoctorRole()) return bellekte(rows);
  ortoOraniTarifeYazimi ||= (async () => {
    const { data: varOlan, error: okuErr } = await supabase
      .from('tarife')
      .select('*')
      .eq('kategori', ORTO_PRIM_ORANI_CATEGORY);
    if (okuErr) throw okuErr;
    if ((varOlan || []).length > 0) return varOlan;
    const { data, error } = await supabase.from('tarife').insert([toRow()]).select('*');
    if (error) throw error;
    return data || [];
  })().finally(() => {
    ortoOraniTarifeYazimi = null;
  });
  try {
    const yazilan = (await ortoOraniTarifeYazimi).map(mapTarifeRow);
    const ids = new Set(rows.map((r) => r.id));
    const sonuc = [...rows, ...yazilan.filter((r) => !ids.has(r.id))];
    return sonuc.some(isOrtoPrimOraniTariffRow) ? sonuc : bellekte(sonuc);
  } catch (err) {
    console.warn('Ortodonti prim oranı tarifeye yazılamadı:', err?.message || err);
    return bellekte(rows);
  }
}

/** Cerrahi + implant marka + ortodonti prim oranı varsayılanlarını tarifeye işler. */
async function cerrahiTarifeTamamla(rows) {
  return ortoPrimOraniTarifeTamamla(await implantMarkaTarifeTamamla(await cerrahiTarifeVarsayilanlari(rows)));
}

/** Cerrahi prim / ücret varsayılanlarını tarifeye işler. Yazılamazsa tarife yine doğru tutarlarla döner. */
async function cerrahiTarifeVarsayilanlari(rows) {
  const eksik = cerrahiTarifeEksikleri(rows);
  if (eksik.duzeltmeler.length + eksik.eklenecekler.length === 0) return rows;
  const sonuc = rows.map((r) =>
    eksik.duzeltmeler.filter((d) => d.id === r.id).reduce((s, d) => ({ ...s, [d.alan]: d.yeni }), r)
  );
  // Doktor hesabı tarifeyi yalnızca okur
  if (isDoctorRole()) return sonuc;
  cerrahiTarifeYazimi ||= cerrahiTarifeYaz(eksik).finally(() => {
    cerrahiTarifeYazimi = null;
  });
  try {
    const eklenen = await cerrahiTarifeYazimi;
    return eksik.eklenecekler.length ? [...sonuc, ...eklenen.map(mapTarifeRow)] : sonuc;
  } catch (err) {
    console.warn('Cerrahi tarife varsayılanları yazılamadı:', err?.message || err);
    return sonuc;
  }
}

export async function ensureDefaultTarife() {
  const { data: existing, error } = await fetchAllRows(() =>
    supabase.from('tarife').select('*').order('created_at', { ascending: true }).order('id')
  );
  if (error) throw error;

  if (existing && existing.length > 0) {
    return cerrahiTarifeTamamla(existing.map(mapTarifeRow));
  }

  const { data: inserted, error: insErr } = await supabase
    .from('tarife')
    .insert(
      // Yalnızca tablo sütunları: listedeki yardımcı alanlar (sources, primOnly) yazılırsa kayıt reddedilir
      buildCurrentTariffList().map((row) => ({
        islem_adi: row.islem_adi,
        kategori: row.kategori,
        alt_kategori: row.alt_kategori,
        seans_bazli: row.seans_bazli,
        birim_prim: 0,
        hasta_ucreti: 0,
      }))
    )
    .select('*');
  if (insErr) throw insErr;
  return cerrahiTarifeTamamla((inserted || []).map(mapTarifeRow));
}

/**
 * Tarifeyi güncel işlem listesiyle (buildCurrentTariffList) birebir eşitler.
 * apply=false: yalnızca plan döner (önizleme). apply=true: ekler, kategori/alt başlık düzeltir, fazlaları siler.
 * Yeni eklenen satırın prim/ücreti, yerini aldığı eski satırdan kopyalanır (ör. "Zirkon" → "Zirkon Kron / Köprü").
 */
export async function syncTarifeWithProcedureList({ apply = false } = {}) {
  const existing = await ensureDefaultTarife();
  const key = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
  const list = buildCurrentTariffList();
  const listKeys = new Set(list.map((r) => key(r.islem_adi)));

  const byKey = new Map();
  const duplicates = [];
  // İmplant marka fiyatı / ortodonti prim oranı satırları işlem listesinde yer almaz; eşitlemede asla silinmez
  const islemSatirlari = existing.filter((row) => !isHiddenMetaTariffRow(row) && row.id);
  islemSatirlari.forEach((row) => {
    const k = key(row.islemAdi);
    if (byKey.has(k)) duplicates.push(row);
    else byKey.set(k, row);
  });

  const toAdd = [];
  const toUpdate = [];
  list.forEach((item) => {
    const row = byKey.get(key(item.islem_adi));
    if (row) {
      if (row.kategori !== item.kategori || (row.altKategori || '') !== item.alt_kategori) {
        toUpdate.push({
          id: row.id,
          islemAdi: row.islemAdi,
          from: `${row.kategori}${row.altKategori ? ` › ${row.altKategori}` : ''}`,
          to: `${item.kategori} › ${item.alt_kategori}`,
          kategori: item.kategori,
          altKategori: item.alt_kategori,
        });
      }
      return;
    }
    const src = item.sources.map((s) => byKey.get(key(s))).find(Boolean) || null;
    toAdd.push({
      islem_adi: item.islem_adi,
      kategori: item.kategori,
      alt_kategori: item.alt_kategori,
      seans_bazli: item.seans_bazli,
      birim_prim: src ? Number(src.birimPrim) || 0 : 0,
      hasta_ucreti: src ? Number(src.hastaUcreti) || 0 : 0,
      copiedFrom: src ? src.islemAdi : '',
    });
  });

  const toRemove = [
    ...islemSatirlari.filter((row) => !listKeys.has(key(row.islemAdi))),
    ...duplicates.filter((row) => listKeys.has(key(row.islemAdi))),
  ]
    .filter((row) => !isHiddenMetaTariffRow(row))
    .map((row) => ({
    id: row.id,
    islemAdi: row.islemAdi,
    kategori: row.kategori,
    birimPrim: Number(row.birimPrim) || 0,
    hastaUcreti: Number(row.hastaUcreti) || 0,
    duplicate: listKeys.has(key(row.islemAdi)),
  }));

  const plan = { toAdd, toUpdate, toRemove, listCount: list.length };
  if (!apply) return { ...plan, applied: false, tarife: existing };

  if (toAdd.length > 0) {
    const { error } = await supabase
      .from('tarife')
      .insert(toAdd.map(({ copiedFrom: _c, ...row }) => row));
    if (error) throw error;
  }
  for (const u of toUpdate) {
    const { error } = await supabase
      .from('tarife')
      .update({ kategori: u.kategori, alt_kategori: u.altKategori })
      .eq('id', u.id);
    if (error) throw error;
  }
  const removeIds = toRemove.map((r) => r.id).filter(Boolean);
  for (let i = 0; i < removeIds.length; i += 200) {
    const { error } = await supabase.from('tarife').delete().in('id', removeIds.slice(i, i + 200));
    if (error) throw error;
  }
  const tarife = await ensureDefaultTarife();
  return { ...plan, applied: true, tarife };
}

export async function updateTariffItem({ id, islemAdi, birimPrim, hastaUcreti, seansBazli }) {
  const prim = Number(birimPrim);
  const ucret = Number(hastaUcreti);
  if (Number.isNaN(prim) || prim < 0) throw new Error('Geçerli bir birim prim tutarı giriniz.');
  if (Number.isNaN(ucret) || ucret < 0) throw new Error('Geçerli bir hasta ücreti giriniz.');

  const patch = { birim_prim: prim, hasta_ucreti: ucret };
  if (seansBazli !== undefined) patch.seans_bazli = Boolean(seansBazli);

  let q = supabase.from('tarife').update(patch);
  q = id ? q.eq('id', id) : q.eq('islem_adi', islemAdi);
  const { error } = await q;
  if (error) throw error;

  const tarife = await ensureDefaultTarife();
  // Cerrahi varsayılanları girilen tutarı değiştirdiyse (ör. 0 girilen implant primi) geçerli tutar söylenir
  const satir = tarife.find((t) => (id ? t.id === id : t.islemAdi === islemAdi));
  const degisti = satir && (satir.birimPrim !== prim || satir.hastaUcreti !== ucret);
  return {
    success: true,
    message: degisti
      ? `"${islemAdi}" için cerrahi varsayılanı uygulandı: prim ${formatTL(satir.birimPrim)}, hasta ücreti ${formatTL(satir.hastaUcreti)}.`
      : `"${islemAdi}" tarife kalemi güncellendi.`,
    tarife,
  };
}

export async function addTariffItem({ islemAdi, kategori, altKategori = '', birimPrim, hastaUcreti = 0, seansBazli = false }) {
  const name = String(islemAdi || '').trim();
  const cat = normalizeCategoryName(kategori || 'Dış Hasta & Diğer');
  const prim = Number(birimPrim);
  const ucret = Number(hastaUcreti || 0);

  if (!name) throw new Error('İşlem adı boş bırakılamaz.');
  if (Number.isNaN(prim) || prim < 0) throw new Error('Geçerli bir birim prim tutarı giriniz.');
  if (Number.isNaN(ucret) || ucret < 0) throw new Error('Geçerli bir hasta ücreti giriniz.');

  const existing = await ensureDefaultTarife();
  const lowerNew = name.toLocaleLowerCase('tr-TR');
  const dup = existing.find((t) => t.islemAdi.toLocaleLowerCase('tr-TR') === lowerNew);
  if (dup) throw new Error(`"${dup.islemAdi}" işlemi tarifede zaten mevcut.`);

  const { error } = await supabase.from('tarife').insert({
    islem_adi: name,
    kategori: cat,
    alt_kategori: String(altKategori || '').trim(),
    birim_prim: prim,
    hasta_ucreti: ucret,
    seans_bazli: Boolean(seansBazli),
  });
  if (error) throw error;

  const tarife = await ensureDefaultTarife();
  return {
    success: true,
    message: `"${name}" tarife ve işlem listesine eklendi.`,
    tarife,
  };
}

export async function deleteTariffItem(id, islemAdi) {
  if (!id) throw new Error('Silinecek tarife ID eksik.');
  await deleteByIdChecked('tarife', id);
  const tarife = await ensureDefaultTarife();
  const geriEklenen = tarife.find((t) => t.islemAdi === islemAdi);
  return {
    success: true,
    message: geriEklenen
      ? isImplantBrandTariffRow(geriEklenen)
        ? `"${islemAdi}" varsayılan implant markasıdır; varsayılan fiyatıyla yeniden eklendi.`
        : `"${islemAdi}" zorunlu cerrahi kalemidir; varsayılan ücretiyle yeniden eklendi.`
      : `"${islemAdi}" tarifeden kaldırıldı.`,
    tarife,
  };
}

/**
 * Ortodonti prim oranını (%) günceller; tüm Ortodonti kategorisi tarife primlerini
 * hasta ücreti × oran / 100 olarak yeniden hesaplar.
 */
export async function updateOrtoPrimOrani(oran) {
  const v = Number(oran);
  if (oran === '' || oran === null || oran === undefined || !Number.isFinite(v) || v < 0 || v > 100) {
    throw new Error('Ortodonti prim oranı 0 ile 100 arasında geçerli bir sayı olmalıdır.');
  }

  const mevcut = await ensureDefaultTarife();
  const oranSatiri = mevcut.find(isOrtoPrimOraniTariffRow);
  if (oranSatiri?.id) {
    const { error } = await supabase.from('tarife').update({ birim_prim: v }).eq('id', oranSatiri.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('tarife').insert({
      islem_adi: ORTO_PRIM_ORANI_ISLEM,
      kategori: ORTO_PRIM_ORANI_CATEGORY,
      alt_kategori: 'Sistem Ayarı',
      birim_prim: v,
      hasta_ucreti: 0,
      seans_bazli: true,
    });
    if (error) throw error;
  }

  const ortoSatirlari = mevcut.filter((r) => r.kategori === 'Ortodonti' && r.id);
  let updatedCount = 0;
  for (const r of ortoSatirlari) {
    const { error } = await supabase
      .from('tarife')
      .update({ birim_prim: hesaplaOrtoPrim(r.hastaUcreti, v) })
      .eq('id', r.id);
    if (error) throw error;
    updatedCount += 1;
  }

  const tarife = await ensureDefaultTarife();
  return {
    success: true,
    oran: v,
    updatedCount,
    message: `Ortodonti prim oranı %${v} olarak kaydedildi; ${updatedCount} ortodonti işleminin primi güncellendi.`,
    tarife,
  };
}

export async function resetAllTariffPrices() {
  const user = await getCurrentUser();
  // Ortodonti prim oranı (%) sıfırlanmaz; korunur (satır yoksa varsayılan %55 yeniden eklenir)
  const { data: oranSatirlari } = await supabase
    .from('tarife')
    .select('birim_prim')
    .eq('user_id', user.id)
    .eq('kategori', ORTO_PRIM_ORANI_CATEGORY)
    .limit(1);
  const korunanOran = Number(oranSatirlari?.[0]?.birim_prim);
  const { error } = await supabase
    .from('tarife')
    .update({ birim_prim: 0, hasta_ucreti: 0 })
    .eq('user_id', user.id);
  if (error) throw error;
  // Varsayılan implant marka fiyatları (OMNIcon 10.000 ₺, Medigma 25.000 ₺) geri yüklenir
  for (const d of DEFAULT_IMPLANT_BRAND_PRICES) {
    const { error: markaErr } = await supabase
      .from('tarife')
      .update({ hasta_ucreti: d.hastaUcreti })
      .eq('user_id', user.id)
      .eq('kategori', IMPLANT_BRAND_CATEGORY)
      .eq('islem_adi', d.marka);
    if (markaErr) console.warn('İmplant marka fiyatı geri yüklenemedi:', markaErr?.message || markaErr);
  }
  const oranGecerli = Number.isFinite(korunanOran) && korunanOran >= 0 && korunanOran <= 100;
  const { error: oranErr } = await supabase
    .from('tarife')
    .update({ birim_prim: oranGecerli ? korunanOran : DEFAULT_ORTO_PRIM_ORANI })
    .eq('user_id', user.id)
    .eq('kategori', ORTO_PRIM_ORANI_CATEGORY);
  if (oranErr) console.warn('Ortodonti prim oranı geri yüklenemedi:', oranErr?.message || oranErr);
  const tarife = await ensureDefaultTarife();
  return {
    success: true,
    count: tarife.length,
    message: `${tarife.length} işlemin ücret ve prim tutarları 0 ₺ olarak sıfırlandı; implant, açık sinüs, kemik grefti, membran ve implant marka (OMNIcon 10.000 ₺, Medigma 25.000 ₺) varsayılanlarına döndü; ortodonti prim oranı (%) korundu.`,
    tarife,
  };
}

// ---------------------------------------------------------------------------
// HASTALAR
// ---------------------------------------------------------------------------

export async function ensurePatientExists(hastaAdi, { doktorId = '' } = {}) {
  const name = String(hastaAdi || '').trim();
  if (!name) return null;
  const lower = name.toLocaleLowerCase('tr-TR');

  // Önce yalnızca ada uyan satırlar çekilir (hızlı yol). Postgres ilike Türkçe I/ı, İ/i
  // eşleşmesini bilmediğinden bulunamazsa tüm liste tr-TR karşılaştırmasıyla taranır.
  const eslesen = (rows) =>
    (rows || []).find((p) => String(p.hasta_adi || '').trim().toLocaleLowerCase('tr-TR') === lower);
  const { data: hizli, error: hizliErr } = await supabase
    .from('hastalar')
    .select('*')
    .ilike('hasta_adi', escapeLikePattern(name))
    .limit(20);
  if (hizliErr) throw hizliErr;
  let found = eslesen(hizli);
  if (!found) {
    const { data: existing, error: existingErr } = await fetchAllRows(() =>
      supabase.from('hastalar').select('*').order('id')
    );
    if (existingErr) throw existingErr;
    found = eslesen(existing);
  }
  if (found) {
    // İlk doktor ataması değişiklik değildir; geçmişe yazılmaz.
    if (doktorId && !found.doktor_id) {
      await supabase.from('hastalar').update({ doktor_id: doktorId }).eq('id', found.id);
    }
    return mapPatientRow(found);
  }

  const insertRow = {
    hasta_adi: name,
    doktor_id: doktorId || null,
    doktor_gecmisi: [],
  };
  const { data } = await supabase
    .from('hastalar')
    .upsert(insertRow, { ignoreDuplicates: true })
    .select('*')
    .maybeSingle();
  return data ? mapPatientRow(data) : null;
}

// Kayıtsız dış hasta kartındaki işlemleri / ödemeleri kayıtlı (veya yeni açılan) hastaya aktarır.
// records: [{ id, not, tarih, saat, doktorId, kisiInfo }], payments: mapPaymentRow nesneleri (+ kisiSuffix)
export async function transferKayitsizToPatient({ targetHasta, telefon = '', records = [], payments = [] }) {
  const target = String(targetHasta || '').trim();
  if (!target) throw new Error('Aktarılacak hasta adını giriniz.');
  if (isKayitsizDisHasta(target)) throw new Error('Kayıtsız dış hasta kartının kendisine aktarılamaz.');
  if (records.length === 0 && payments.length === 0) throw new Error('Aktarılacak işlem veya ödeme seçilmedi.');

  const firstDoctor = records.find((r) => r.doktorId)?.doktorId || '';
  const profile = await ensurePatientExists(target, { doktorId: firstDoctor });
  const tel = String(telefon || '').trim();
  if (profile?.id && tel && !String(profile.telefon || '').trim()) {
    await supabase.from('hastalar').update({ telefon: tel }).eq('id', profile.id);
  }

  let movedRecords = 0;
  for (const rec of records) {
    const { error } = await supabase
      .from('kayitlar')
      .update({ hasta: target, not_text: stripKayitsizKisiFromNote(rec.not, rec.kisiInfo) })
      .eq('id', rec.id);
    if (error) throw error;
    movedRecords += 1;

    // İşlemle otomatik oluşan tamamlanmış randevu da hastayla birlikte taşınır
    const start = parseTimeRange(rec.saat || '').start;
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(rec.tarih || '')) && start) {
      await supabase
        .from('randevular')
        .update({ hasta: target })
        .eq('hasta', KAYITSIZ_DIS_HASTA)
        .eq('tarih', rec.tarih)
        .eq('baslangic_saati', start);
    }
  }

  let movedPayments = 0;
  for (const p of payments) {
    const aciklama = p.kisiSuffix ? String(p.aciklama || '').replace(p.kisiSuffix, '').trim() : p.aciklama;
    await updatePayment(p.id, { ...p, hasta: target, aciklama });
    movedPayments += 1;
  }

  return {
    success: true,
    message: `${movedRecords} işlem${movedPayments ? ` ve ${movedPayments} ödeme` : ''} "${target}" hastasına aktarıldı.`,
  };
}

export async function readUniquePatients() {
  const [{ data: hData }, { data: kData }, { data: fData }] = await Promise.all([
    fetchAllRows(() => supabase.from('hastalar').select('hasta_adi').order('id')),
    fetchAllRows(() => supabase.from(kayitOkumaTablosu()).select('hasta').order('id')),
    fetchAllRows(() => supabase.from('filmler').select('hasta, film_tarihi, film_saati, created_at').order('id')),
  ]);

  const map = new Map();
  const add = (raw) => {
    const s = String(raw || '').trim();
    if (!s) return;
    const key = s.toLocaleLowerCase('tr-TR');
    if (!map.has(key)) map.set(key, s);
  };

  (hData || []).forEach((r) => add(r.hasta_adi));
  (kData || []).forEach((r) => add(r.hasta));
  (fData || []).forEach((r) => add(r.hasta));

  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'tr-TR'));
}

export async function getPatientsOverview() {
  const [
    { data: hRows, error: hErr },
    { data: kRows, error: kErr },
    { data: fRows, error: fErr },
    { data: oRows, error: oErr },
    { data: tpRows },
    { data: sRows, error: sErr },
  ] = await Promise.all([
    fetchAllRows(() => supabase.from('hastalar').select('*').order('id')),
    fetchAllRows(() =>
      supabase
        .from(kayitOkumaTablosu())
        .select('id, hasta, doktor_id, tarih, saat, created_at, kategori, toplam_prim, toplam_ucret, not_text')
        .order('id')
    ),
    fetchAllRows(() => supabase.from('filmler').select('hasta, film_tarihi, film_saati, created_at').order('id')),
    fetchAllRows(() => supabase.from('odemeler').select('*').order('id')),
    // Karar bekleyen teklif tutarı için aktif plan toplamları (hata listeyi bozmaz)
    fetchAllRows(() =>
      supabase.from('tedavi_planlari').select('hasta, toplam_ucret, durum, secenek').in('durum', ['Planlandı', 'Onaylandı']).order('id')
    ).catch(() => ({ data: [] })),
    fetchAllRows(() => supabase.from('odeme_sozleri').select('id, hasta_id, verilis_tarihi, soz_tarihi, not_text').order('id')),
  ]);

  if (hErr) throw hErr;
  // supabase_borclar.sql uygulanmamış veritabanında liste sözsüz açılır
  if (sErr && !isMissingColumnOrTableError(sErr)) throw sErr;
  if (kErr) throw kErr;
  if (fErr) throw fErr;
  if (oErr) throw oErr;

  const sozlerByHasta = new Map();
  (sRows || []).forEach((r) => {
    if (!sozlerByHasta.has(r.hasta_id)) sozlerByHasta.set(r.hasta_id, []);
    sozlerByHasta.get(r.hasta_id).push({ id: r.id, verilis: r.verilis_tarihi, tarih: r.soz_tarihi, not: r.not_text || '' });
  });

  const planlarByName = new Map();
  (tpRows || []).forEach((r) => {
    const key = String(r.hasta || '').trim().toLocaleLowerCase('tr-TR');
    if (!key) return;
    if (!planlarByName.has(key)) planlarByName.set(key, []);
    planlarByName.get(key).push(mapTreatmentPlanRow(r));
  });

  const map = new Map();
  const getOrCreate = (name) => {
    const key = name.toLocaleLowerCase('tr-TR');
    if (!map.has(key)) {
      map.set(key, {
        id: '',
        hastaAdi: name,
        protokolNo: '',
        telefon: '',
        tcNo: '',
        dogumTarihi: '',
        doktorId: '',
        not: '',
        islemSayisi: 0,
        toplamPrim: 0,
        islemToplam: 0,
        kartToplam: 0,
        ortoToplam: 0,
        sonOdeme: '',
        // Ödeme takibi için tarihli hareketler (listeye dönmeden önce çıkarılır)
        hareket: { kart: [], orto: [], odeme: [] },
        odemeSozleri: [],
        toplamTutar: 0,
        toplamUcret: 0,
        toplamOdenen: 0,
        bakiye: 0,
        sonTarih: '',
        lastDate: '',
        lastSaat: '',
        lastCreatedAt: '',
        filmSayisi: 0,
      });
    }
    return map.get(key);
  };

  const considerActivityDate = (entry, candidate, isBel = false) => {
    const hasExisting = Boolean(entry.lastDate || entry.sonTarih || entry.lastCreatedAt);
    const current = {
      tarih: entry.lastDate,
      saat: entry.lastSaat,
      not: entry.lastNot || '',
      olusturmaZamani: entry.lastCreatedAt,
    };
    if (!hasExisting || sortRecordsByDateDesc(candidate, current) < 0) {
      entry.sonTarih = isBel ? 'Belirsiz' : candidate.tarih;
      entry.lastDate = candidate.tarih;
      entry.lastSaat = candidate.saat;
      entry.lastNot = candidate.not;
      entry.lastCreatedAt = candidate.olusturmaZamani;
    }
  };

  (hRows || []).forEach((r) => {
    const name = String(r.hasta_adi || '').trim();
    if (!name) return;
    const entry = getOrCreate(name);
    entry.id = r.id;
    entry.protokolNo = r.protokol_no || '';
    entry.telefon = r.telefon || '';
    entry.telefon2 = r.telefon2 || '';
    entry.iletisimKisi = r.iletisim_kisi || '';
    entry.tcNo = r.tc_no || '';
    entry.dogumTarihi = r.dogum_tarihi || '';
    entry.doktorId = r.doktor_id || '';
    const teklifParsed = parseTeklifTakip(r.not_text);
    entry.not = teklifParsed.cleanNote;
    entry.teklifTakip = teklifParsed.teklif;
    entry.teklifFiyat = mapTeklifFiyat(r);
    entry.hatirlatmaIletisim = r.hatirlatma_iletisim === true;
    entry.ortakHesap = r.ortak_hesap || '';
    entry.odemeSozleri = sozlerByHasta.get(r.id) || [];
    if (!entry.lastCreatedAt && r.created_at) {
      entry.lastCreatedAt = r.created_at;
    }
  });

  (kRows || []).forEach((r) => {
    const hasta = String(r.hasta || '').trim();
    if (!hasta) return;
    const entry = getOrCreate(hasta);
    const isBel =
      String(r.tarih || '').trim() === 'Belirsiz' ||
      /\[Tarih Belirsiz\]/i.test(String(r.not_text || ''));
    const candidate = {
      tarih: isBel ? '' : String(r.tarih || '').trim(),
      saat: isBel ? '' : String(r.saat || '').trim(),
      not: String(r.not_text || ''),
      olusturmaZamani: r.created_at || '',
    };
    entry.islemSayisi += 1;
    entry.toplamPrim += Number(r.toplam_prim) || 0;
    entry.islemToplam += Number(r.toplam_ucret) || 0;
    considerActivityDate(entry, candidate, isBel);
  });

  (oRows || []).forEach((r) => {
    const hasta = String(r.hasta || '').trim();
    if (!hasta) return;
    const entry = getOrCreate(hasta);
    const { toplamTutar } = unpackPaymentRowFields(r);
    if (r.orto_tur) {
      entry.ortoToplam += toplamTutar;
    } else {
      entry.kartToplam += toplamTutar;
      if (toplamTutar !== 0) entry.kartVar = true;
    }
    entry.hareket[r.orto_tur ? 'orto' : 'kart'].push({ tarih: String(r.tarih || ''), tutar: toplamTutar });
    entry.hareket.odeme.push({
      id: r.id,
      yontem: r.odeme_yontemi || '',
      tarih: String(r.tarih || ''),
      tarihBitis: String(r.tarih_bitis || ''),
      tutar: Number(r.tutar) || 0,
      devir: r.orto_tur === 'orto_devir',
    });
    entry.toplamOdenen += Number(r.tutar) || 0;
    if (Number(r.tutar) > 0 && r.orto_tur !== 'orto_devir' && String(r.tarih || '') > entry.sonOdeme) {
      entry.sonOdeme = String(r.tarih);
    }
  });

  (fRows || []).forEach((r) => {
    const hasta = String(r.hasta || '').trim();
    if (!hasta) return;
    const entry = getOrCreate(hasta);
    entry.filmSayisi += 1;
    const fDate = String(r.film_tarihi || '').trim();
    const fTime = String(r.film_saati || '').trim();
    const fCreated = r.created_at || '';
    if (fDate || fCreated) {
      considerActivityDate(entry, {
        tarih: fDate,
        saat: fTime,
        not: '',
        olusturmaZamani: fCreated,
      });
    }
  });

  // Ortak hesaplar (eşler / aile): üyelerin kartı tek kart gibi hesaplanır.
  const accounts = new Map();
  map.forEach((item) => {
    if (!item.ortakHesap) return;
    if (!accounts.has(item.ortakHesap)) accounts.set(item.ortakHesap, []);
    accounts.get(item.ortakHesap).push(item);
  });
  const todayIso = toIsoDateLocal(new Date());
  // Borç yalnızca karta yazılan anlaşılan / orto toplamlarından doğar; işlem kayıtlarının
  // tarifeden gelen ücreti tahmini tutardır ve borç sayılmaz.
  const odemeDurumu = (members) =>
    hesaplaOdemeDurumu({
      todayIso,
      borclar: members.flatMap(({ hareket: h }) => [...h.kart, ...h.orto]),
      odemeler: members.flatMap((m) => m.hareket.odeme),
      sozler: members.flatMap((m) => m.odemeSozleri),
    });
  const accountTotals = new Map();
  accounts.forEach((members, key) => {
    if (members.length < 2) return;
    const total = members.reduce((s, m) => s + m.kartToplam + m.ortoToplam, 0);
    const odenen = members.reduce((s, m) => s + m.toplamOdenen, 0);
    accountTotals.set(key, {
      total: roundCurrency(total),
      odenen: roundCurrency(odenen),
      odemeTakip: odemeDurumu(members),
      names: members.map((m) => m.hastaAdi).sort((a, b) => a.localeCompare(b, 'tr-TR')),
    });
  });

  const list = Array.from(map.values())
    .map(({ hareket, ...item }) => {
      const shared = item.ortakHesap ? accountTotals.get(item.ortakHesap) : null;
      const effectiveTotal = shared
        ? shared.total
        : roundCurrency(item.kartToplam + item.ortoToplam);
      const totalOdenen = shared ? shared.odenen : roundCurrency(item.toplamOdenen);
      const planlar = planlarByName.get(item.hastaAdi.toLocaleLowerCase('tr-TR')) || [];
      const planToplam = bekleyenPlanToplami(planlar);
      const verilenler = teklifTutarlari(item.teklifFiyat);
      return {
        ...item,
        teklifTakip: item.teklifTakip || null,
        // Karar bekleyen hastada hastaya verilen fiyat esastır; yoksa planın liste toplamı
        bekleyenTutarlar: verilenler.length ? verilenler : [planToplam > 0 ? planToplam : Math.max(0, effectiveTotal)],
        // Planı hazır, muhasebe henüz fiyat vermemiş: takip, kart toplamı ve ödeme yok
        fiyatBekliyor:
          planlar.length > 0 && !item.teklifTakip && !item.teklifFiyat && effectiveTotal === 0 && totalOdenen === 0,
        ortakHesap: shared ? item.ortakHesap : '',
        ortakUyeler: shared ? shared.names.filter((n) => n !== item.hastaAdi) : [],
        kartToplam: roundCurrency(item.kartToplam),
        islemToplam: roundCurrency(item.islemToplam),
        toplamTutar: effectiveTotal,
        toplamUcret: effectiveTotal,
        toplamOdenen: totalOdenen,
        bakiye: roundCurrency(effectiveTotal - totalOdenen),
        odemeTakip: shared ? shared.odemeTakip : odemeDurumu([{ ...item, hareket }]),
        odemeHareketleri: hareket.odeme.filter((o) => o.tutar > 0),
      };
    })
    .sort((a, b) => {
      const cmp = sortRecordsByDateDesc(
        { tarih: a.lastDate, saat: a.lastSaat, olusturmaZamani: a.lastCreatedAt },
        { tarih: b.lastDate, saat: b.lastSaat, olusturmaZamani: b.lastCreatedAt }
      );
      if (cmp !== 0) return cmp;
      return a.hastaAdi.localeCompare(b.hastaAdi, 'tr-TR');
    });

  return { patients: list };
}

export async function getPatientProfileByName(hastaAdi) {
  const target = String(hastaAdi || '').trim();
  if (!target) return null;
  const lower = target.toLocaleLowerCase('tr-TR');
  const { data, error } = await supabase
    .from('hastalar')
    .select('*')
    .ilike('hasta_adi', escapeLikePattern(target));
  if (error) return null;
  const found = (data || []).find(
    (r) => String(r.hasta_adi || '').trim().toLocaleLowerCase('tr-TR') === lower
  );
  return found ? mapPatientRow(found) : null;
}

/**
 * İmplant kayıtlarına, ameliyatta iyileşme başlığı takılan dişleri ekler (baslikDisler): diş şeması ve kayıt düzenleme okur.
 * Okunamazsa hasta detayı yine açılır; alan boş kalır (undefined = bilinmiyor).
 */
async function baslikDisleriEkle(records) {
  const implantKayitlari = records.filter((r) => isImplantPlacementProcedure(r.islem));
  if (implantKayitlari.length === 0) return;
  const { data, error } = await supabase
    .from('implantlar')
    .select('kayit_id, dis_no')
    .eq('iyilesme_basligi', true)
    .in('kayit_id', implantKayitlari.map((r) => r.id));
  if (error) {
    console.warn('İyileşme başlıkları okunamadı:', error.message || error);
    return;
  }
  implantKayitlari.forEach((r) => {
    r.baslikDisler = (data || []).filter((b) => b.kayit_id === r.id).map((b) => b.dis_no || '');
  });
}

export async function getPatientDetail(hastaAdi) {
  const target = String(hastaAdi || '').trim();
  if (!target) throw new Error('Hasta adı belirtilmelidir.');
  const targetLower = target.toLocaleLowerCase('tr-TR');

  const [
    { data: hRows, error: hErr },
    { data: kRows, error: kErr },
    { data: fRows, error: fErr },
    { data: oRows, error: oErr },
    { data: tpRows, error: tpErr },
    { data: rRows, error: rErr },
  ] = await Promise.all([
    fetchAllRows(() => supabase.from('hastalar').select('*').ilike('hasta_adi', escapeLikePattern(target)).order('id')),
    fetchAllRows(() => supabase.from(kayitOkumaTablosu()).select('*').ilike('hasta', escapeLikePattern(target)).order('id')),
    fetchAllRows(() => supabase.from('filmler').select('*').ilike('hasta', escapeLikePattern(target)).order('id')),
    fetchAllRows(() => supabase.from('odemeler').select('*').ilike('hasta', escapeLikePattern(target)).order('id')),
    fetchAllRows(() => supabase.from('tedavi_planlari').select('*').ilike('hasta', escapeLikePattern(target)).order('id')),
    // Hastanın randevuları: kronolojik geçmişte gelecek randevular gösterilir
    fetchAllRows(() =>
      supabase
        .from('randevular')
        .select('*')
        .ilike('hasta', escapeLikePattern(target))
        .order('tarih')
        .order('baslangic_saati')
        .order('id')
    ),
  ]);

  if (hErr) throw hErr;
  if (kErr) throw kErr;
  if (fErr) throw fErr;
  if (oErr) throw oErr;
  if (tpErr) throw tpErr;

  const profileRow = (hRows || []).find(
    (r) => String(r.hasta_adi || '').trim().toLocaleLowerCase('tr-TR') === targetLower
  );
  const profile = profileRow
    ? mapPatientRow(profileRow)
    : {
        id: '',
        hastaAdi: target,
        protokolNo: '',
        telefon: '',
        tcNo: '',
        dogumTarihi: '',
        doktorId: '',
        doktorGecmisi: [],
        not: '',
      };

  const records = (kRows || [])
    .filter((r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === targetLower)
    .map(mapRecordRow)
    .sort(sortRecordsByDateDesc);
  await baslikDisleriEkle(records);

  const ownPayments = (oRows || [])
    .filter((r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === targetLower)
    .map(mapPaymentRow);

  const treatmentPlans = (tpRows || [])
    .filter((r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === targetLower)
    .map(mapTreatmentPlanRow)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  // Randevular okunamazsa hasta detayı yine açılır (gelecek randevular gösterilmez)
  if (rErr) console.warn('Hasta randevuları okunamadı:', rErr?.message || rErr);
  const appointments = (rErr ? [] : rRows || [])
    .filter((r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === targetLower)
    .map(mapAppointmentRow);

  const totalPrim = records.reduce((sum, r) => sum + r.toplamPrim, 0);
  const ownRecordsTotalUcret = sumIslemBorcu(records, ownPayments);

  // Ortak hesap: diğer üyelerin kart satırları, işlem ücretleri ve plan toplamları da karta katılır.
  const account = await loadSharedAccountExtras(profile, targetLower);
  const payments = sortPaymentsChronologicalAsc(
    account ? [...ownPayments, ...account.payments] : ownPayments
  );
  const recordsTotalUcret = ownRecordsTotalUcret + (account ? account.recordsTotalUcret : 0);
  const ledger = computePaymentCardLedger({ payments, recordsTotalUcret });

  const films = (fRows || [])
    .filter((r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === targetLower)
    .map(mapFilmRow)
    .sort((a, b) => {
      if (a.filmTarihi !== b.filmTarihi) return a.filmTarihi < b.filmTarihi ? -1 : 1;
      if (a.filmSaati !== b.filmSaati) return a.filmSaati < b.filmSaati ? -1 : 1;
      return a.yuklemeZamani < b.yuklemeZamani ? -1 : a.yuklemeZamani > b.yuklemeZamani ? 1 : 0;
    });

  return {
    hastaAdi: profile.hastaAdi || target,
    profile,
    totalPrim,
    totalUcret: ledger.effectiveTotal,
    recordsTotalUcret: ledger.recordsTotalUcret,
    cardTotal: ledger.cardTotal,
    totalOdenen: ledger.totalOdenen,
    bakiye: ledger.bakiye,
    records,
    payments: ledger.rows,
    treatmentPlans,
    appointments,
    films,
    account: account
      ? { key: account.key, members: account.members, otherPlanTotal: account.planTotal }
      : null,
  };
}

// Kart toplamına esas işlem ücretleri. Anlaşılan orto ücreti karta yazıldıysa orto işlemleri sayılmaz.
function ortoAnlasmasi(payments) {
  return roundCurrency(payments.filter((p) => p.ortoTur).reduce((s, p) => s + p.toplamTutar, 0));
}

const isOrtoIslem = (islem) => isOrtoKategori(detectProcedureMeta(islem).kategori);

function sumIslemBorcu(records, payments) {
  const ortoAnlasma = ortoAnlasmasi(payments);
  return records
    .filter((r) => ortoAnlasma === 0 || !isOrtoKategori(r.kategori))
    .reduce((s, r) => s + r.toplamUcret, 0);
}

async function loadSharedAccountExtras(profile, targetLower) {
  const key = String(profile?.ortakHesap || '').trim();
  if (!key) return null;
  const { data: memberRows, error } = await supabase
    .from('hastalar')
    .select('hasta_adi')
    .eq('ortak_hesap', key);
  if (error) return null;
  const members = Array.from(
    new Set((memberRows || []).map((r) => String(r.hasta_adi || '').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'tr-TR'));
  const others = members.filter((n) => n.toLocaleLowerCase('tr-TR') !== targetLower);
  if (others.length === 0) return null;

  const perMember = await Promise.all(
    others.map(async (name) => {
      const lower = name.toLocaleLowerCase('tr-TR');
      const pattern = escapeLikePattern(name);
      const same = (r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === lower;
      const [{ data: o, error: oE }, { data: k, error: kE }, { data: tp, error: tpE }] = await Promise.all([
        fetchAllRows(() => supabase.from('odemeler').select('*').ilike('hasta', pattern).order('id')),
        fetchAllRows(() =>
          supabase.from(kayitOkumaTablosu()).select('hasta, kategori, toplam_ucret').ilike('hasta', pattern).order('id')
        ),
        fetchAllRows(() => supabase.from('tedavi_planlari').select('*').ilike('hasta', pattern).order('id')),
      ]);
      if (oE) throw oE;
      if (kE) throw kE;
      if (tpE) throw tpE;
      const payments = (o || []).filter(same).map(mapPaymentRow);
      return {
        payments,
        recordsTotalUcret: sumIslemBorcu((k || []).filter(same).map(mapRecordRow), payments),
        planTotal: (tp || [])
          .filter(same)
          .map(mapTreatmentPlanRow)
          .filter((p, _i, hepsi) => kesinPlanlar(hepsi).includes(p))
          .filter((p) => p.durum !== 'İptal' && !(ortoAnlasmasi(payments) !== 0 && isOrtoIslem(p.islem)))
          .reduce((s, p) => s + (Number(p.toplamUcret) || 0), 0),
      };
    })
  );

  return {
    key,
    members,
    payments: perMember.flatMap((m) => m.payments),
    recordsTotalUcret: perMember.reduce((s, m) => s + m.recordsTotalUcret, 0),
    planTotal: perMember.reduce((s, m) => s + m.planTotal, 0),
  };
}

// Hastayı başka bir hastanın ortak hesabına (eşler / aile) bağlar; tek ödeme kartını paylaşırlar.
export async function linkSharedAccount(hastaAdi, otherHastaAdi) {
  const a = String(hastaAdi || '').trim();
  const b = String(otherHastaAdi || '').trim();
  if (!a || !b) throw new Error('Bağlanacak hasta seçiniz.');
  if (a.toLocaleLowerCase('tr-TR') === b.toLocaleLowerCase('tr-TR')) {
    throw new Error('Hasta kendisiyle ortak hesap yapılamaz.');
  }
  await ensurePatientExists(a).catch(() => {});
  await ensurePatientExists(b).catch(() => {});
  const [rowA, rowB] = await Promise.all([findPatientRowByName(a), findPatientRowByName(b)]);
  if (!rowA) throw new Error(`"${a}" hasta kaydı bulunamadı.`);
  if (!rowB) throw new Error(`"${b}" hasta kaydı bulunamadı.`);

  const keyA = rowA.ortak_hesap || '';
  const keyB = rowB.ortak_hesap || '';
  const key = keyA || keyB || (globalThis.crypto?.randomUUID?.() ?? `oh-${Date.now()}-${Math.random().toString(36).slice(2)}`);

  const setKey = async (query) => {
    const { error } = await query;
    if (error) {
      if (isMissingColumnOrTableError(error, 'ortak_hesap')) {
        throw new Error('Veritabanında "ortak_hesap" sütunu yok. supabase_ortak_hesap.sql çalıştırılmalı.');
      }
      throw error;
    }
  };
  // İki farklı hesap varsa B'nin hesabındaki herkes A'nın hesabına taşınır.
  if (keyA && keyB && keyA !== keyB) {
    await setKey(supabase.from('hastalar').update({ ortak_hesap: key }).eq('ortak_hesap', keyB));
  }
  if (rowA.ortak_hesap !== key) {
    await setKey(supabase.from('hastalar').update({ ortak_hesap: key }).eq('id', rowA.id));
  }
  if (rowB.ortak_hesap !== key) {
    await setKey(supabase.from('hastalar').update({ ortak_hesap: key }).eq('id', rowB.id));
  }
  return { success: true, message: `${a} ve ${b} artık ortak ödeme kartını kullanıyor.` };
}

// Hastayı ortak hesaptan çıkarır; hesapta tek kişi kalırsa hesap kapanır.
export async function unlinkSharedAccount(hastaAdi) {
  const row = await findPatientRowByName(hastaAdi);
  if (!row || !row.ortak_hesap) return { success: true, message: 'Hasta ortak hesapta değil.' };
  const key = row.ortak_hesap;
  const { error } = await supabase.from('hastalar').update({ ortak_hesap: '' }).eq('id', row.id);
  if (error) throw error;
  const { data: rest } = await supabase.from('hastalar').select('id').eq('ortak_hesap', key);
  if ((rest || []).length === 1) {
    await supabase.from('hastalar').update({ ortak_hesap: '' }).eq('id', rest[0].id);
  }
  return {
    success: true,
    message: `${row.hasta_adi} ortak hesaptan çıkarıldı. Kendi adına girilen satırlar kendi kartında kalır.`,
  };
}

async function findPatientRowByName(name) {
  const target = String(name || '').trim();
  const lower = target.toLocaleLowerCase('tr-TR');
  const { data, error } = await supabase
    .from('hastalar')
    .select('*')
    .ilike('hasta_adi', escapeLikePattern(target));
  if (error) throw error;
  return (
    (data || []).find((r) => String(r.hasta_adi || '').trim().toLocaleLowerCase('tr-TR') === lower) || null
  );
}

export async function savePatientProfile(payload) {
  const cleanName = String(payload?.hastaAdi || '').trim();
  if (!cleanName) throw new Error('Hasta adı boş bırakılamaz.');
  const lower = cleanName.toLocaleLowerCase('tr-TR');

  const { data: existingRows, error: readErr } = await fetchAllRows(() =>
    supabase.from('hastalar').select('*').order('id')
  );
  if (readErr) throw readErr;

  const existingById = payload?.id
    ? (existingRows || []).find((r) => r.id === payload.id)
    : null;
  const existingByName = (existingRows || []).find(
    (r) => String(r.hasta_adi || '').trim().toLocaleLowerCase('tr-TR') === lower
  );
  const targetRow = existingById || existingByName;

  if (existingById && existingByName && existingById.id !== existingByName.id) {
    throw new Error(`"${cleanName}" adında başka bir hasta zaten mevcut.`);
  }

  const newDoktorId = String(payload?.doktorId || '').trim() || null;
  let doktorGecmisi = Array.isArray(targetRow?.doktor_gecmisi) ? [...targetRow.doktor_gecmisi] : [];
  const oldDoktorId = targetRow?.doktor_id || null;

  // Yalnızca gerçek değişiklik kaydedilir: önceden doktor varken başka doktora geçiş veya kaldırma.
  // Doktorsuz hastaya sonradan doktor eklemek "değişiklik" değildir.
  if (oldDoktorId && newDoktorId !== oldDoktorId) {
    doktorGecmisi.push({
      fromDoktorId: oldDoktorId,
      doktorId: newDoktorId || '',
      tarih: new Date().toISOString(),
      not: String(payload?.doktorDegisiklikNotu || '').trim() || (newDoktorId ? 'Doktor değiştirildi' : 'Doktor kaldırıldı'),
    });
  }

  const row = {
    hasta_adi: cleanName,
    protokol_no: String(payload?.protokolNo || '').trim(),
    telefon: String(payload?.telefon || '').trim(),
    tc_no: String(payload?.tcNo || '').trim(),
    dogum_tarihi: String(payload?.dogumTarihi || '').trim(),
    doktor_id: newDoktorId,
    doktor_gecmisi: doktorGecmisi,
    // Gizli teklif takip etiketi, not düzenlenirken korunur.
    not_text: buildNoteWithTeklifTakip(
      formatClinicalNote(parseTeklifTakip(payload?.not).cleanNote),
      // Mevcut satırda DB'deki etiket esastır (açık formdaki eski kopya üzerine yazmaz).
      targetRow ? parseTeklifTakip(targetRow.not_text).teklif : payload?.teklifTakip || null
    ),
  };
  // 2. telefon alanları yalnızca formdan gelince yazılır; diğer çağrılar (hızlı hekim değişimi vb.) silmez.
  if (payload && 'telefon2' in payload) {
    row.telefon2 = String(payload.telefon2 || '').trim();
    row.iletisim_kisi = String(payload.iletisimKisi || '').trim();
    row.hatirlatma_iletisim = Boolean(row.telefon2) && payload.hatirlatmaIletisim === true;
  }

  if (targetRow) {
    const oldName = targetRow.hasta_adi;
    const { data, error } = await supabase
      .from('hastalar')
      .update(row)
      .eq('id', targetRow.id)
      .select('*')
      .single();
    if (error) throw error;

    // İsim değiştiyse ilişkili tablolardaki hasta adını da güncelle (büyük/küçük harf duyarsız).
    // Hatalar yutulmaz: bir tablo güncellenemezse kullanıcı uyarılır ve kaydetmeyi tekrarlayabilir.
    if (oldName && oldName !== cleanName) {
      const eskiAd = escapeLikePattern(oldName);
      const basarisiz = [];
      for (const table of [
        'kayitlar', 'odemeler', 'tedavi_planlari', 'randevular', 'filmler', 'lab_isleri',
        'receteler', 'hasta_saglik', 'konsultasyonlar', 'wa_hatirlatma_loglari',
      ]) {
        const { error: renErr } = await supabase.from(table).update({ hasta: cleanName }).ilike('hasta', eskiAd);
        if (renErr) basarisiz.push(table);
      }
      const { error: gkErr } = await supabase
        .from('film_gelen_kutusu')
        .update({ suggested_patient: cleanName })
        .eq('durum', 'bekliyor')
        .ilike('suggested_patient', eskiAd);
      if (gkErr) basarisiz.push('film_gelen_kutusu');
      if (basarisiz.length > 0) {
        throw new Error(
          `Hasta adı "${cleanName}" olarak değişti, ancak şu kayıtlar eski adla kaldı: ${basarisiz.join(', ')}. ` +
            `Kartı önce eski adla ("${oldName}") kaydedin, sonra yeni adı tekrar deneyin.`
        );
      }
    }

    return {
      success: true,
      message: `"${cleanName}" hasta kartı güncellendi.`,
      profile: mapPatientRow(data),
    };
  }

  const { data, error } = await supabase.from('hastalar').insert(row).select('*').single();
  if (error) throw error;
  return {
    success: true,
    message: `"${cleanName}" hasta listesine eklendi.`,
    profile: mapPatientRow(data),
  };
}

// ---------------------------------------------------------------------------
// TEKLİF TAKİBİ (karar bekleyen hastalar) — hastalar.not_text içindeki gizli etiket
// ---------------------------------------------------------------------------

/**
 * Hastanın teklif takip kaydını günceller. patchOrUpdater: nesne (mevcut kayda birleştirilir),
 * fonksiyon (mevcut → yeni) veya null (kaydı tamamen siler). ekAlanlar: aynı anda yazılacak hasta sütunları.
 */
export async function updatePatientTeklifTakip(hastaAdi, patchOrUpdater, ekAlanlar = {}) {
  const name = String(hastaAdi || '').trim();
  if (!name) throw new Error('Hasta adı belirtilmelidir.');
  let row = await findPatientRowByName(name);
  if (!row) {
    await ensurePatientExists(name).catch(() => {});
    row = await findPatientRowByName(name);
  }
  if (!row?.id) throw new Error(`"${name}" hasta kaydı bulunamadı.`);

  const { cleanNote, teklif: current } = parseTeklifTakip(row.not_text);
  let next;
  if (typeof patchOrUpdater === 'function') next = patchOrUpdater(current);
  else if (patchOrUpdater === null) next = null;
  else next = { ...(current || {}), ...(patchOrUpdater || {}) };
  const normalized = normalizeTeklif(next);

  const { data, error } = await supabase
    .from('hastalar')
    .update({ ...ekAlanlar, not_text: buildNoteWithTeklifTakip(cleanNote, normalized) })
    .eq('id', row.id)
    .select('*')
    .single();
  if (error) throw error;
  return {
    success: true,
    teklifTakip: normalized,
    profile: mapPatientRow(data),
    kartMesaji: teklifKartMesaji(mapTeklifFiyat(row), mapTeklifFiyat(data)),
  };
}

const tlMetni = (n) => `${(Number(n) || 0).toLocaleString('tr-TR')} ₺`;

/** Kabul / geri almada veritabanının ödeme kartına yaptığı işlem (supabase_teklif_fiyati.sql). */
function teklifKartMesaji(once, sonra) {
  if (sonra?.odemeId && sonra.odemeId !== once?.odemeId) return `${tlMetni(sonra.fiyat)} ödeme kartına işlendi.`;
  const secimGeriAlindi = Boolean(once?.secilen) && sonra?.secenekler.length > 0 && !sonra.secilen;
  if (once?.odemeId && sonra && !sonra.odemeId && (once.fiyat === sonra.fiyat || secimGeriAlindi)) return 'Ödeme kartına işlenen tutar geri alındı.';
  return '';
}

const TEKLIF_KARAR_MESAJ = {
  bekliyor: 'Hasta "Karar Bekliyor" olarak işaretlendi.',
  kabul: 'Teklif kabul edildi olarak kaydedildi.',
  red: 'Teklif reddedildi olarak kaydedildi.',
};

function bekleyenTeklif(base, acikTarih, todayIso) {
  if (base.durum === 'bekliyor') return acikTarih ? { ...base, teklifTarihi: acikTarih } : base;
  // Kabul sonrası yeni teklif: sıfırdan başlar. Red → tekrar bekleme: haber geçmişi korunur, gün sayacı yeniden başlar.
  const temel = base.durum === 'kabul' ? { haberSayisi: 0 } : base;
  return { ...temel, durum: 'bekliyor', teklifTarihi: acikTarih || todayIso, kararTarihi: '', redNedeni: '' };
}

/**
 * Hastaya verilen fiyatı yazar ve hastayı "Karar Bekliyor" yapar. Tutar borç değildir; kabulde veritabanı
 * onu ödeme kartına işler. Kabul edilmiş teklifte yeni fiyat YENİ tekliftir: önceki kart satırı yerinde kalır.
 * fiyatlar: [{ kod, fiyat, liste, eksik, adet, tutar }] — tek planda kod boştur; iki seçenekte A ve B birlikte verilir.
 */
export async function setTeklifFiyati({ hasta, fiyatlar = [] }) {
  const satirlar = fiyatlariOku(fiyatlar);
  if (satirlar.length === 0 || satirlar.length !== fiyatlar.length) {
    throw new Error(fiyatlar.length > 1 ? 'İki seçeneğin de fiyatını girin.' : 'Lütfen hastaya verilen fiyatı giriniz.');
  }
  const tek = satirlar.length === 1 ? satirlar[0] : null;
  const res = await updatePatientTeklifTakip(
    hasta,
    (cur) => bekleyenTeklif(cur || { haberSayisi: 0 }, '', toIsoDateLocal(new Date())),
    {
      teklif_fiyati: tek ? tek.fiyat : null,
      teklif_liste_toplami: tek ? tek.liste : null,
      teklif_secenekler: satirlar,
      teklif_secilen: null,
      teklif_odeme_id: null,
    }
  );
  return {
    success: true,
    message: `Hastaya verilen fiyat kaydedildi: ${satirlar
      .map((s) => (s.kod ? `${secenekEtiketi(s.kod)} ${tlMetni(s.fiyat)}` : tlMetni(s.fiyat)))
      .join(', ')}. Hasta kabul edene kadar borç sayılmaz.`,
    teklifTakip: res.teklifTakip,
  };
}

/** Plan kalemlerinin liste ücretini günceller (fiyat penceresi). */
export async function setPlanListeUcretleri(kalemler = []) {
  await Promise.all(
    kalemler.map(async ({ id, adet, birimUcret }) => {
      const birim = Math.max(0, Number(birimUcret) || 0);
      const { error } = await supabase
        .from('tedavi_planlari')
        .update({ birim_ucret: birim, toplam_ucret: roundCurrency(Math.max(1, Number(adet) || 1) * birim) })
        .eq('id', id);
      if (error) throw error;
    })
  );
}

const SECIM_GEREKLI_MESAJI = 'Hastaya iki seçenek sunuldu; hangisini kabul ettiğini tedavi planından işaretleyin.';

/** Hastanın yapılacak plan kalemlerinde iki seçenek birden var mı? */
async function planSecenekleri(hasta) {
  const { data, error } = await supabase
    .from('tedavi_planlari')
    .select('hasta, durum, secenek')
    .ilike('hasta', escapeLikePattern(String(hasta || '').trim()))
    .in('durum', ACTIVE_PLAN_STATUSES)
    .neq('secenek', '');
  if (error) throw error;
  const key = String(hasta || '').trim().toLocaleLowerCase('tr-TR');
  return aktifSecenekler((data || []).filter((r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === key));
}

/** Hasta iki seçenekten birini henüz seçmedi mi? Kabulden önce hangisi olduğu sorulmalıdır. */
async function secimBekliyorMu(row) {
  const fiyat = mapTeklifFiyat(row);
  if (fiyat?.secilen) return false;
  if (fiyat && !fiyat.fiyat) return true;
  return (await planSecenekleri(row.hasta_adi)).length > 1;
}

/** Kabulde yazılacak hasta sütunları: seçilen seçeneğin fiyatı tek fiyat olur. Seçenek yoksa boş nesne. */
async function kabulAlanlari(hasta, secenek) {
  const row = await findPatientRowByName(String(hasta || '').trim());
  if (!row) return {};
  // Kabul edilmiş tek fiyatın tarihini düzeltmek yeni seçim değildir
  if (parseTeklifTakip(row.not_text).teklif?.durum === 'kabul' && Number(row.teklif_fiyati) > 0) return {};
  if (!(await secimBekliyorMu(row))) return {};
  const fiyatlar = fiyatlariOku(row.teklif_secenekler).filter((s) => s.kod);
  if (fiyatlar.length === 0 && parseTeklifTakip(row.not_text).teklif?.durum === 'kabul') return {};
  if (fiyatlar.length === 0) throw new Error('Planda iki seçenek var. Önce ikisine de fiyat verin.');
  const secilen = fiyatlar.find((s) => s.kod === secenek);
  if (!secilen) throw new Error('Hastanın kabul ettiği seçeneği belirtin.');
  return { teklif_secilen: secilen.kod, teklif_fiyati: secilen.fiyat, teklif_liste_toplami: secilen.liste };
}

/** Kabul edilmiş ama kartta satırı olmayan teklif tutarını ödeme kartına işler. */
export async function teklifiKartaIsle(hasta) {
  const row = await findPatientRowByName(String(hasta || '').trim());
  const teklif = row ? parseTeklifTakip(row.not_text).teklif : null;
  const fiyat = mapTeklifFiyat(row);
  if (teklif?.durum !== 'kabul' || !fiyat) throw new Error('Kabul edilmiş bir teklif bulunamadı.');
  const { payment } = await addPayment({
    hasta: row.hasta_adi,
    tarih: teklif.kararTarihi || toIsoDateLocal(new Date()),
    toplamTutar: fiyat.fiyat,
    tutar: 0,
    odemeYontemi: 'Nakit',
    aciklama: 'Kabul edilen teklif',
  });
  const { error } = await supabase.from('hastalar').update({ teklif_odeme_id: payment.id }).eq('id', row.id);
  if (error) throw error;
  return { success: true, message: `${tlMetni(fiyat.fiyat)} ödeme kartına işlendi.` };
}

/** Karar durumunu değiştirir: bekliyor | kabul | red | null (takipten çıkar). */
export async function setTeklifKarar({
  hasta,
  durum,
  tarih = '',
  teklifTarihi = '',
  redNedeni = '',
  planlariOnayla = false,
  secenek = '',
}) {
  const todayIso = toIsoDateLocal(new Date());
  const gun = ISO_DATE_RE.test(String(tarih || '')) ? tarih : todayIso;
  // 'bekliyor' için tarih alanı teklifTarihi (yoksa tarih) olarak okunur; boşsa mevcut / bugün.
  const acikTeklifTarihi = [teklifTarihi, tarih].find((t) => ISO_DATE_RE.test(String(t || ''))) || '';
  if (durum === null || durum === '') {
    await updatePatientTeklifTakip(hasta, null);
    return { success: true, message: 'Teklif takibi kaldırıldı.', teklifTakip: null };
  }
  if (!['bekliyor', 'kabul', 'red'].includes(durum)) throw new Error('Geçersiz karar durumu.');
  let mevcutDurum = null;
  const ekAlanlar = durum === 'kabul' ? await kabulAlanlari(hasta, secenek) : {};
  const res = await updatePatientTeklifTakip(hasta, (cur) => {
    const base = cur || { haberSayisi: 0 };
    mevcutDurum = cur?.durum || null;
    if (durum === 'bekliyor') return bekleyenTeklif(base, acikTeklifTarihi, todayIso);
    return {
      ...base,
      durum,
      teklifTarihi: base.teklifTarihi || gun,
      kararTarihi: gun,
      redNedeni: durum === 'red' ? String(redNedeni || '').trim() : '',
    };
  }, ekAlanlar);
  let message = TEKLIF_KARAR_MESAJ[durum];
  if (ekAlanlar.teklif_secilen) message = `${secenekEtiketi(ekAlanlar.teklif_secilen)} kabul edildi.`;
  else if (mevcutDurum === durum) message = 'Teklif bilgileri güncellendi.';
  if (res.kartMesaji) message += ` ${res.kartMesaji}`;
  // İsteğe bağlı: kabulde "Planlandı" kalemleri "Onaylandı" yapılır (hata kararı bozmaz).
  if (durum === 'kabul' && planlariOnayla) {
    try {
      const { data, error } = await supabase
        .from('tedavi_planlari')
        .update({ durum: 'Onaylandı' })
        .eq('hasta', String(hasta || '').trim())
        .eq('durum', 'Planlandı')
        .select('id');
      if (error) throw error;
      if ((data || []).length > 0) message += ` ${data.length} plan kalemi onaylandı.`;
    } catch (err) {
      message += ` Planlar onaylanamadı: ${err?.message || err}`;
    }
  }
  return { success: true, message, teklifTakip: res.teklifTakip };
}

/** Bekleyen teklif varsa otomatik "kabul" sayar; hata ana işlemi bozmaz. */
async function autoKabulTeklifSafe(hasta, tarih) {
  try {
    const name = String(hasta || '').trim();
    if (!name || isKayitsizDisHasta(name)) return null;
    const row = await findPatientRowByName(name);
    if (!row) return null;
    const { teklif } = parseTeklifTakip(row.not_text);
    if (teklif?.durum !== 'bekliyor') return null;
    const gun = ISO_DATE_RE.test(String(tarih || '')) ? tarih : toIsoDateLocal(new Date());
    // Teklif tarihinden önceye girilen geçmiş kayıtlar kararı kapatmaz.
    if (teklif.teklifTarihi && gun < teklif.teklifTarihi) return null;
    // İki seçenek sunulduysa hangisinin kabul edildiği ödemeden / işlemden bilinemez
    if (await secimBekliyorMu(row)) return { durum: 'bekliyor', mesaj: SECIM_GEREKLI_MESAJI };
    const res = await updatePatientTeklifTakip(name, (cur) =>
      cur?.durum === 'bekliyor' ? { ...cur, durum: 'kabul', kararTarihi: gun, redNedeni: '' } : cur
    );
    return {
      durum: 'kabul',
      kararTarihi: gun,
      mesaj: ['Bekleyen teklif kabul edildi olarak işaretlendi.', res.kartMesaji].filter(Boolean).join(' '),
    };
  } catch {
    return null;
  }
}

function teklifHaberPatch(tip, tarih, not = '') {
  return (cur) => ({
    ...(cur || { durum: 'bekliyor', teklifTarihi: tarih }),
    sonHaberTarihi: tarih,
    sonHaberTipi: tip,
    sonHaberNotu: String(not || '').trim(),
    haberSayisi: (Number(cur?.haberSayisi) || 0) + 1,
  });
}

/** Teklif takip WhatsApp mesajını köprü kuyruğuna ekler. */
export async function queueTeklifWpMessage({ hasta, telefon, mesajMetni }) {
  const name = String(hasta || '').trim();
  const text = String(mesajMetni || '').trim();
  if (!name) throw new Error('Hasta adı belirtilmelidir.');
  if (!text) throw new Error('Gönderilecek mesaj boş.');
  const phone = waRequireValidPhone(telefon);
  const todayIso = toIsoDateLocal(new Date());
  // Köprü (reminderWorker) randevu_id'siz 'bekliyor' + 'baileys' satırları manuel kuyruktan gönderir.
  const { error } = await supabase.from('wa_hatirlatma_loglari').insert({
    randevu_id: null,
    hasta: name,
    telefon: phone.normalized,
    randevu_tarihi: todayIso,
    randevu_saati: '',
    doktor_adi: '',
    mesaj_metni: text,
    kanal: 'baileys',
    durum: 'bekliyor',
    tur: TEKLIF_TAKIP_TUR,
  });
  waThrowIfFailed(error);
  await updatePatientTeklifTakip(name, teklifHaberPatch('wp_oto', todayIso));
  return { success: true, message: `${name}: mesaj WhatsApp sırasına alındı.` };
}

/** Toplu kuyruklama: geçerli telefonluları sıraya alır, sonuç özetini döner. */
export async function queueTeklifWpMessagesBulk(items = []) {
  let ok = 0;
  const hatalar = [];
  for (const item of items) {
    try {
      await queueTeklifWpMessage(item);
      ok += 1;
    } catch (err) {
      hatalar.push(`${item?.hasta || '?'}: ${err?.message || err}`);
    }
  }
  const ayar = await getWaReminderSettings().catch(() => null);
  const bagli = Boolean(ayar && isBridgeOnline(ayar.kopruDurumu, ayar.kopruSonGorulme));
  const parts = [`${ok} hastaya mesaj WhatsApp sırasına alındı.`];
  if (ok > 0 && !bagli) parts.push('WhatsApp köprüsü şu an çevrimdışı; açılınca gönderilir.');
  if (hatalar.length) parts.push(`${hatalar.length} hasta atlandı.`);
  return { success: ok > 0 || hatalar.length === 0, ok, hatalar, message: parts.join(' ') };
}

/** Arandı / elden haber verildi veya wa.me ile manuel gönderildi kaydı. */
export async function markTeklifHaberVerildi({ hasta, tip = 'arama', tarih = '', not = '' }) {
  const gun = ISO_DATE_RE.test(String(tarih || '')) ? tarih : toIsoDateLocal(new Date());
  const t = tip === 'wp_manuel' ? 'wp_manuel' : tip === 'wp_oto' ? 'wp_oto' : 'arama';
  const res = await updatePatientTeklifTakip(hasta, teklifHaberPatch(t, gun, not));
  return {
    success: true,
    message: t === 'arama' ? 'Haber verildi olarak kaydedildi.' : 'WhatsApp mesajı kaydedildi.',
    teklifTakip: res.teklifTakip,
  };
}

/** Anasayfa: karar bekleyen hastalar (en uzun bekleyen en üstte). */
async function getKararBekleyenHastalar(todayIso) {
  const { data: rows, error } = await supabase
    .from('hastalar')
    .select('id, hasta_adi, telefon, telefon2, hatirlatma_iletisim, not_text, teklif_fiyati, teklif_secenekler, teklif_secilen')
    .like('not_text', '%[TeklifTakip:%');
  if (error) return [];
  const bekleyen = (rows || [])
    .map((r) => ({ row: r, teklif: parseTeklifTakip(r.not_text).teklif }))
    .filter((x) => x.teklif?.durum === 'bekliyor');
  if (bekleyen.length === 0) return [];

  const names = bekleyen.map((x) => String(x.row.hasta_adi || '').trim()).filter(Boolean);
  const [{ data: plans }, { data: pays }] = await Promise.all([
    supabase.from('tedavi_planlari').select('hasta, toplam_ucret, secenek, durum').in('hasta', names).in('durum', ACTIVE_PLAN_STATUSES),
    supabase.from('odemeler').select('*').in('hasta', names),
  ]).catch(() => [{ data: [] }, { data: [] }]);
  const keyOf = (n) => String(n || '').trim().toLocaleLowerCase('tr-TR');
  const planlar = (plans || []).map(mapTreatmentPlanRow);
  const kartTotals = new Map();
  (pays || []).forEach((p) => {
    if (p.orto_tur) return;
    const { toplamTutar } = unpackPaymentRowFields(p);
    kartTotals.set(keyOf(p.hasta), (kartTotals.get(keyOf(p.hasta)) || 0) + toplamTutar);
  });

  return bekleyen
    .map(({ row, teklif }) => {
      const key = keyOf(row.hasta_adi);
      const plan = bekleyenPlanToplami(planlar.filter((p) => keyOf(p.hasta) === key));
      const teklifFiyat = mapTeklifFiyat(row);
      const verilenler = teklifTutarlari(teklifFiyat);
      return {
        hastaAdi: String(row.hasta_adi || '').trim(),
        telefon: row.telefon || '',
        telefon2: row.telefon2 || '',
        hatirlatmaIletisim: row.hatirlatma_iletisim === true,
        teklifTakip: teklif,
        teklifFiyat,
        bekleyenTutarlar: verilenler.length ? verilenler : [plan > 0 ? plan : Math.max(0, roundCurrency(kartTotals.get(key) || 0))],
        gecenGun: teklifGunFarki(teklif.teklifTarihi, todayIso),
      };
    })
    .sort((a, b) => b.gecenGun - a.gecenGun || a.hastaAdi.localeCompare(b.hastaAdi, 'tr-TR'));
}

export async function deletePatient(hastaAdi) {
  const target = String(hastaAdi || '').trim();
  if (!target) throw new Error('Silinecek hasta adı belirtilmelidir.');
  const targetLower = target.toLocaleLowerCase('tr-TR');

  const results = await Promise.all([
    fetchAllRows(() => supabase.from('filmler').select('id, hasta, storage_path, thumb_path').order('id')),
    fetchAllRows(() => supabase.from('kayitlar').select('id, hasta').order('id')),
    fetchAllRows(() => supabase.from('odemeler').select('id, hasta').order('id')),
    fetchAllRows(() => supabase.from('tedavi_planlari').select('id, hasta').order('id')),
    fetchAllRows(() => supabase.from('randevular').select('id, hasta').order('id')),
    fetchAllRows(() => supabase.from('hastalar').select('id, hasta_adi').order('id')),
    fetchAllRows(() => supabase.from('receteler').select('id, hasta').order('id')),
  ]);
  const readErr = results.find((r) => r.error)?.error;
  if (readErr) throw readErr;
  const [{ data: fRows }, { data: kRows }, { data: oRows }, { data: tpRows }, { data: rRows }, { data: hRows }, { data: recRows }] = results;

  const matchName = (val) => String(val || '').trim().toLocaleLowerCase('tr-TR') === targetLower;

  const filmsToDel = (fRows || []).filter((r) => matchName(r.hasta));
  // Dosyalar (asıl film + küçük resim) satırlardan önce silinir: silinemezse yolları kaybolmasın,
  // hasta kartı yerinde kalsın ve işlem tekrar denenebilsin.
  const storagePaths = filmsToDel.flatMap((f) => [f.storage_path, f.thumb_path]).filter(Boolean);
  for (let i = 0; i < storagePaths.length; i += 100) {
    const { error } = await supabase.storage.from('hasta-filmleri').remove(storagePaths.slice(i, i + 100));
    if (error) {
      throw new Error(`Film dosyaları silinemedi, hasta silinmedi. Tekrar deneyin. (${error.message || error})`);
    }
  }
  const filmIds = filmsToDel.map((f) => f.id);
  if (filmIds.length > 0) {
    const { error } = await supabase.from('filmler').delete().in('id', filmIds);
    if (error) throw error;
  }

  // Ada bağlı yan kayıtlar (büyük/küçük harf duyarsız tam eşleşme)
  const adDeseni = escapeLikePattern(target);
  for (const table of ['lab_isleri', 'wa_hatirlatma_loglari', 'konsultasyonlar']) {
    const { error } = await supabase.from(table).delete().ilike('hasta', adDeseni);
    if (error) throw error;
  }

  for (const [table, rows] of [
    ['tedavi_planlari', tpRows],
    ['odemeler', oRows],
    ['kayitlar', kRows],
    ['randevular', rRows],
    ['receteler', recRows],
  ]) {
    const ids = (rows || []).filter((r) => matchName(r.hasta)).map((r) => r.id);
    if (ids.length > 0) {
      const { error } = await supabase.from(table).delete().in('id', ids);
      if (error) throw error;
    }
  }

  // Sağlık bilgisi hasta kartından önce silinir: hata olursa kart listede kalır ve silme tekrarlanabilir
  await saveHastaSaglik(target, { etiketler: [], kullandigiIlaclar: [], alerjikIlaclar: [], not: '' });

  const patientIds = (hRows || []).filter((r) => matchName(r.hasta_adi)).map((r) => r.id);
  if (patientIds.length > 0) {
    const { error } = await supabase.from('hastalar').delete().in('id', patientIds);
    if (error) throw error;
  }

  // Sağlık geçmişi ve değişiklik taleplerindeki kopyalar istemciden silinemez; sunucu fonksiyonu siler
  const { error: izErr } = await supabase.rpc('hasta_izlerini_sil', { p_hasta: target });
  if (izErr) {
    const eksik = izErr.code === 'PGRST202' || izErr.code === '42883';
    return {
      success: true,
      uyari: true,
      message:
        `"${target}" silindi ancak sağlık bilgisi geçmişi silinemedi: ` +
        (eksik ? 'supabase_kritik_duzeltmeler.sql henüz çalıştırılmamış.' : izErr.message),
    };
  }

  return { success: true, message: `"${target}" ve tüm kayıtları silindi.` };
}

// ---------------------------------------------------------------------------
// KAYITLAR & AYLIK VERİ
// ---------------------------------------------------------------------------

export async function getAppData(year, month) {
  const now = new Date();
  const y = Number(year) || now.getFullYear();
  const m = Number(month) || now.getMonth() + 1;
  const prefix = `${y}-${String(m).padStart(2, '0')}`;

  const [tarife, doctors, { data: recRows, error: recErr }, { data: payRows, error: payErr }, patients] =
    await Promise.all([
      ensureDefaultTarife(),
      getDoctors(),
      fetchAllRows(() =>
        supabase.from(kayitOkumaTablosu()).select('*').like('tarih', `${prefix}%`).order('id')
      ),
      fetchAllRows(() =>
        supabase.from('odemeler').select('*').like('tarih', `${prefix}%`).order('id')
      ),
      readUniquePatients(),
    ]);

  if (recErr) throw recErr;
  if (payErr) throw payErr;

  const records = sortRecordsChronological(
    (recRows || []).map(mapRecordRow).filter((rec) => !isNonClinicalRecord(rec))
  );
  const payments = (payRows || []).map(mapPaymentRow);

  let totalPrim = 0;
  let totalUcret = 0;
  let totalCount = 0;
  const byProcedureMap = {};

  records.forEach((rec) => {
    totalPrim += rec.toplamPrim;
    totalUcret += rec.toplamUcret;
    totalCount += rec.adet;
    if (!byProcedureMap[rec.islem]) {
      byProcedureMap[rec.islem] = { islem: rec.islem, adet: 0, toplamPrim: 0, toplamUcret: 0 };
    }
    byProcedureMap[rec.islem].adet += rec.adet;
    byProcedureMap[rec.islem].toplamPrim += rec.toplamPrim;
    byProcedureMap[rec.islem].toplamUcret += rec.toplamUcret;
  });

  const totalCollected = tahsilatToplami(payments);
  const byProcedure = Object.values(byProcedureMap).sort(
    (a, b) => b.toplamPrim - a.toplamPrim || b.toplamUcret - a.toplamUcret
  );

  return {
    year: y,
    month: m,
    tarife,
    doctors,
    records,
    payments,
    summary: {
      totalPrim,
      totalUcret,
      totalCollected,
      totalCount,
      recordRows: records.length,
      byProcedure,
    },
    patients,
  };
}

async function syncRecordToAppointment(rec, durationMinutes = 30) {
  if (!rec || !rec.tarih || rec.tarih === 'Belirsiz') return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.tarih)) return;
  if (String(rec.not || '').includes('[Anamnez]')) return;

  const hastaLower = String(rec.hasta || '').trim().toLocaleLowerCase('tr-TR');
  const { data: dayAppts } = await supabase
    .from('randevular')
    .select('*')
    .eq('tarih', rec.tarih);

  // Ameliyatla birlikte eklenen dikiş kaydı aynı saattedir: düzenlenince ameliyat randevusuna dokunmaz
  const suturDuzenleme = rec.isUpdate && isSutur(rec.islem);
  const appts = (dayAppts || []).filter((a) => !suturDuzenleme || isSutur(a.islem));
  if (suturDuzenleme && appts.length === 0) return;
  // İmmediat implantla eklenen çekimin kendi satırı yoktur: düzenlenince implant randevusuna dokunmaz
  if (rec.isUpdate) {
    const eskiIslem = rec.oldIslem || rec.islem;
    const eskiSaat = parseTimeRange(rec.oldSaat || rec.saat || '').start;
    const saattekiler = appts.filter(
      (a) =>
        String(a.hasta || '').trim().toLocaleLowerCase('tr-TR') === hastaLower &&
        String(a.baslangic_saati || '').trim() === eskiSaat
    );
    if (
      saattekiler.some((a) => immediatCekimi(eskiIslem, a.islem)) &&
      !saattekiler.some((a) => ayniIslem(a.islem, eskiIslem))
    ) {
      return;
    }
  }

  if (!rec.saat) {
    // Saatsiz kayıt randevu oluşturmaz; yalnızca önceden saati olan kaydın randevusu silinir
    if (rec.isUpdate && rec.oldSaat) {
      const oldRange = parseTimeRange(rec.oldSaat || '');
      const adaylar = [...appts].reverse().filter((a) => {
        const dh = String(a.hasta || '').trim().toLocaleLowerCase('tr-TR');
        const ds = String(a.baslangic_saati || '').trim();
        const dStatus = String(a.durum || '').trim();
        return dh === hastaLower && dStatus === 'Tamamlandı' && (!oldRange.start || ds === oldRange.start);
      });
      // Aynı saatte başka işlem de varsa yalnızca bu kaydın satırı silinir
      const toDelete =
        adaylar.find((a) => ayniIslem(a.islem, rec.oldIslem || rec.islem)) ||
        (adaylar.length === 1 ? adaylar[0] : undefined);
      if (toDelete) {
        await supabase.from('randevular').delete().eq('id', toDelete.id);
      }
    }
    return;
  }

  const range = parseTimeRange(rec.saat);
  if (!range.start || !/^\d{2}:\d{2}$/.test(range.start)) return;
  const start = range.start;
  const end = range.end || addMinutesToTime(start, durationMinutes);
  const oldParsed = parseTimeRange(rec.oldSaat || '');

  const patientAppts = appts.filter(
    (a) => String(a.hasta || '').trim().toLocaleLowerCase('tr-TR') === hastaLower
  );
  const slotMatches = (a) => {
    const rs = String(a.baslangic_saati || '').trim();
    return rs === start || !rs || (oldParsed.start && rs === oldParsed.start);
  };
  const match = kaydinRandevusu(rec, patientAppts.filter(slotMatches));

  // Diş seçilmeden planlanan implant / başlık sayısı, yapılan sayıyla güncellenir
  const adetli = isImplantPlacementProcedure(rec.islem) || isIyilesmeBasligi(rec.islem);
  const adet = adetli ? rec.randevuAdet || rec.adet : 0;

  if (match) {
    const etiketli = parseNoteMetadata(match.not_text).adet > 0 || (adetli && rec.randevuAdet);
    await supabase
      .from('randevular')
      .update({
        ...(etiketli ? { not_text: setAdetTag(match.not_text, adet) } : {}),
        baslangic_saati: start,
        bitis_saati: end,
        // Güncellemede hekim kaldırıldıysa randevudaki eski hekim korunmaz
        doktor_id: rec.isUpdate ? rec.doktorId || null : rec.doktorId || match.doktor_id || null,
        dis_no: rec.disNo || '',
        islem: rec.islem || '',
        durum: 'Tamamlandı',
      })
      .eq('id', match.id);
  } else {
    await supabase.from('randevular').insert({
      tarih: rec.tarih,
      baslangic_saati: start,
      bitis_saati: end,
      hasta: rec.hasta,
      doktor_id: rec.doktorId || null,
      dis_no: rec.disNo || '',
      islem: rec.islem || '',
      durum: 'Tamamlandı',
      not_text: rec.not || '',
    });
  }
}

/** Kaydın tarihi veya hastası değiştiyse eski "Tamamlandı" randevusu silinir; yenisi zaten yazılmıştır. */
async function eskiRandevuyuSil(rec, eskiTarih) {
  const kucuk = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR');
  if (eskiTarih === rec.tarih && kucuk(rec.oldHasta) === kucuk(rec.hasta)) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eskiTarih || '')) return;
  const [{ data: satirlar }, { data: kayitlar, error }] = await Promise.all([
    supabase.from('randevular').select('*').eq('tarih', eskiTarih),
    supabase.from('kayitlar').select('id, hasta, islem, saat').eq('tarih', eskiTarih),
  ]);
  if (error) return;
  const kalan = eskiGundeKalanRandevu(rec, satirlar || [], kayitlar || []);
  if (kalan) await supabase.from('randevular').delete().eq('id', kalan.id);
}

/** Düzenlenen kaydı randevu listesine işler. yeni / eski: kaydın düzenleme sonrası ve öncesi veritabanı satırı. */
async function duzenlenenKaydiRandevuyaIsle(yeni, eski) {
  const rec = {
    ...mapRecordRow(yeni),
    oldSaat: eski?.saat || '',
    oldIslem: eski?.islem || '',
    oldHasta: eski?.hasta || yeni.hasta,
    isUpdate: true,
  };
  await syncRecordToAppointment(rec);
  await eskiRandevuyuSil(rec, eski?.tarih);
  return rec;
}

async function fetchPatientRecordsByName(hastaAdi) {
  const target = String(hastaAdi || '').trim();
  if (!target) return [];
  const targetLower = target.toLocaleLowerCase('tr-TR');
  const { data: kRows, error } = await fetchAllRows(() =>
    supabase.from(kayitOkumaTablosu()).select('*').ilike('hasta', escapeLikePattern(target)).order('id')
  );
  if (error) throw error;
  return (kRows || [])
    .filter((r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === targetLower)
    .map(mapRecordRow);
}

const PRIM_ONAY_MESAJI = 'Geçmiş tarihli kayıt olduğu için primi yönetici onayına gönderildi.';

/** Prim istendi ama veritabanı 0 ₺ yazdıysa prim, yönetici onayı bekleyen bir talebe dönüşmüştür. */
const primOnayaDustu = (istenen, yazilan) => Number(istenen) > 0 && !(Number(yazilan) > 0);

/** Hasta kayıtları; onay bekleyen prim işlenmiş sayılır ki aynı kanalın dolgusuna ikinci prim yazılmasın. */
async function kanalDenetimiKayitlari(hasta) {
  const [records, { data: talepler, error }] = await Promise.all([
    fetchPatientRecordsByName(hasta),
    supabase
      .from('degisiklik_talepleri')
      .select('kayit_id, yeni_deger')
      .eq('durum', 'bekliyor')
      .eq('islem', 'guncelle')
      .ilike('eski_deger->>hasta', escapeLikePattern(String(hasta || '').trim())),
  ]);
  if (error) throw error;
  const bekleyen = new Map(
    (talepler || []).filter((t) => Number(t.yeni_deger?.birim_prim) > 0).map((t) => [t.kayit_id, t.yeni_deger])
  );
  if (bekleyen.size === 0) return records;
  return records.map((r) => {
    const t = bekleyen.get(r.id);
    if (!t || r.birimPrim > 0) return r;
    const birimPrim = Number(t.birim_prim);
    return { ...r, birimPrim, toplamPrim: roundCurrency(birimPrim * r.adet) };
  });
}

async function validateKanalUstuDolguContext({
  hasta,
  disNo,
  islem,
  excludeRecordId = null,
  primsiz = false,
  anamnez = false,
  requirePrimSplitCheck = true,
}) {
  if (!isKanalUstuDolguProcedure(islem)) return null;
  const patientRecords = await kanalDenetimiKayitlari(hasta);
  const evalResult = evaluateKanalUstuDolgu(disNo, patientRecords, { excludeRecordId });
  const errMsg = getKanalUstuDolguValidationError(evalResult, {
    allowMixedPrim: !requirePrimSplitCheck || primsiz || anamnez,
  });
  if (errMsg) throw new Error(errMsg);
  return evalResult;
}

export async function checkKanalUstuDolguEligibility(hasta, disNo, { excludeRecordId = null } = {}) {
  const patientRecords = await kanalDenetimiKayitlari(hasta);
  return evaluateKanalUstuDolgu(disNo, patientRecords, { excludeRecordId });
}

// ---------------------------------------------------------------------------
// Sonradan eklenen diş: aynı işlemin mevcut kaydına katılır, ayrı satır açılmaz
// ---------------------------------------------------------------------------
const trKucuk = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR');

/** Mevcut kaydın ve yeni dişlerin birleşimi; birleşemezse null. Sabit protezde sonuç tek köprü olmalı. */
function birlesikDisler(islem, mevcutDisNo, yeniDisler) {
  const mevcut = tekTekDisler(islem, mevcutDisNo);
  if (mevcut.length === 0) return null;
  const disler = sortTeethFdi([...new Set([...mevcut, ...yeniDisler])]);
  const protez = classifyProtezIslem(islem);
  const sabit =
    (protez?.kind === 'butun' || protez?.kind === 'asama') && (protez.aile === 'sabit' || protez.aile === 'implant');
  return sabit && groupContiguousBridgeTeeth(disler).length !== 1 ? null : disler;
}

// RLS'nin süzdüğü güncelleme 0 satır döner (ör. doktor hekimsiz / geçmiş kayıt): null → ayrı satır açılır
async function kaydaDisYaz(id, patch) {
  const { data, error } = await supabase.from('kayitlar').update(patch).eq('id', id).select('*');
  if (error) throw error;
  return data?.length ? mapRecordRow(data[0]) : null;
}

/** satir (kayitlar satırı) tarihi belirsiz bir anamnez bulgusuysa dişlerini mevcut anamnez kaydına ekler. */
async function anamnezKaydinaEkle(mevcutlar, satir) {
  const yeni = tekTekDisler(satir.islem, satir.dis_no);
  const meta = parseNoteMetadata(satir.not_text);
  if (yeni.length === 0 || !meta.isAnamnez || !meta.isTarihBelirsiz) return null;
  for (const r of mevcutlar) {
    const m = parseNoteMetadata(r.not);
    const ayni =
      m.isAnamnez &&
      m.isTarihBelirsiz &&
      !m.revisedTo &&
      trKucuk(r.islem) === trKucuk(satir.islem) &&
      m.implantBrand === meta.implantBrand &&
      r.teslimDurumu === satir.teslim_durumu &&
      m.cleanNote === meta.cleanNote;
    const disler = ayni && birlesikDisler(satir.islem, r.disNo, yeni);
    if (!disler) continue;
    const guncel = await kaydaDisYaz(r.id, { dis_no: disler.join(', '), adet: disler.length });
    if (guncel) return Object.assign(r, guncel);
  }
  return null;
}

/** Aynı gün / hekim / işlem / tutar / not taşıyan klinik kayda yeni dişleri ekler; yoksa null. */
async function klinikKaydaEkle(satir) {
  const yeni = tekTekDisler(satir.islem, satir.dis_no);
  if (yeni.length === 0 || satir.adet !== yeni.length) return null;

  // Bu saatte aynı işlem için bekleyen randevu varsa kayıt ona bağlanır (ayrı satır)
  const { start } = parseTimeRange(satir.saat);
  if (start) {
    const { data: gun } = await supabase.from('randevular').select('*').eq('tarih', satir.tarih);
    const bekleyen = (gun || []).some(
      (a) =>
        trKucuk(a.hasta) === trKucuk(satir.hasta) &&
        trKucuk(a.islem) === trKucuk(satir.islem) &&
        String(a.baslangic_saati || '').trim() === start &&
        String(a.durum || '').trim() !== 'Tamamlandı'
    );
    if (bekleyen) return null;
  }

  for (const r of await fetchPatientRecordsByName(satir.hasta)) {
    const mevcut = tekTekDisler(r.islem, r.disNo);
    const ayni =
      r.tarih === satir.tarih &&
      (r.doktorId || null) === satir.doktor_id &&
      trKucuk(r.islem) === trKucuk(satir.islem) &&
      r.birimPrim === satir.birim_prim &&
      r.birimUcret === satir.birim_ucret &&
      r.teslimDurumu === satir.teslim_durumu &&
      r.simantasyonDurumu === satir.simantasyon_durumu &&
      r.not === satir.not_text &&
      r.adet === mevcut.length &&
      // Aynı dişe ikinci kez yapılan iş ayrı satırdır (adet ve prim kaybolmasın)
      !yeni.some((t) => mevcut.includes(t));
    const disler = ayni && birlesikDisler(satir.islem, r.disNo, yeni);
    if (!disler) continue;
    const guncel = await kaydaDisYaz(r.id, {
      dis_no: disler.join(', '),
      adet: disler.length,
      toplam_prim: roundCurrency(disler.length * satir.birim_prim),
      toplam_ucret: roundCurrency(disler.length * satir.birim_ucret),
    });
    if (guncel) return guncel;
  }
  return null;
}

// Birleşen kaydın randevusuna yeni dişler yazılır; yeni randevu açılmaz
async function randevuDislerineEkle(rec) {
  const { start } = parseTimeRange(rec.saat || '');
  if (!start) return;
  const { data: gun } = await supabase.from('randevular').select('*').eq('tarih', rec.tarih);
  const match = (gun || []).find(
    (a) =>
      trKucuk(a.hasta) === trKucuk(rec.hasta) &&
      trKucuk(a.islem) === trKucuk(rec.islem) &&
      String(a.baslangic_saati || '').trim() === start
  );
  if (!match) return;
  const disler = sortTeethFdi([...new Set([...parseRecordTeeth(match.dis_no), ...parseRecordTeeth(rec.disNo)])]);
  const etiketli = parseNoteMetadata(match.not_text).adet > 0;
  await supabase
    .from('randevular')
    .update({
      dis_no: disler.join(', '),
      ...(etiketli ? { not_text: setAdetTag(match.not_text, disler.length) } : {}),
    })
    .eq('id', match.id);
}

/** "Dikiş atıldı mı?" → Hayır: işlemin notuna yazılır */
const dikisNotu = (not, dikis) =>
  dikis?.answer === 'Hayır' ? [String(not || '').trim(), DIKIS_ATILMADI].filter(Boolean).join(' · ') : String(not || '').trim();

/**
 * "Dikiş atıldı mı?" → Evet: işlemin hemen arkasına, aynı saatle, dikişi atan hekim adına "Sütür Atma" kaydı.
 * Ana işlem zaten yazıldığı için hata fırlatmaz (tekrar kaydedilip işlem çiftlenmesin); hata metni döner.
 */
async function suturKaydiEkle({ dikis, tarih, saat, hasta, disNo }) {
  if (dikis?.answer !== 'Evet') return '';
  const { error } = await supabase.from('kayitlar').insert({
    tarih,
    saat: saat || '',
    hasta,
    doktor_id: dikis.doktorId || null,
    dis_no: disNo || '',
    islem: SUTUR_ISLEM,
    kategori: detectProcedureMeta(SUTUR_ISLEM).kategori,
    adet: 1,
    birim_prim: 0,
    toplam_prim: 0,
    birim_ucret: 0,
    toplam_ucret: 0,
    not_text: '',
    teslim_durumu: '',
    simantasyon_durumu: '',
  });
  return error ? `Dikiş kaydı eklenemedi, Hızlı Ekle'den "${SUTUR_ISLEM}" girin (${error.message}).` : '';
}

/**
 * İmmediat implantta "Çekimi kim yaptı?": işlemle aynı saatte, çeken hekim adına primli "Çekim" kaydı.
 * Ücret implantın içindedir. Çekimi zaten kayıtlı dişe ikinci kayıt (ve prim) açılmaz.
 * Ana işlem zaten yazıldığı için hata fırlatmaz: { message, hata }.
 */
async function cekimKaydiEkle({ cekimDoktorId, tarih, saat, hasta, disNo, adet }) {
  if (!cekimDoktorId) return { message: '', hata: '' };
  if (cekimDoktorId === BASKA_HEKIM) {
    return { message: 'Çekim kaydını dişi çeken hekim kendi hesabından ya da yönetici girmeli.', hata: '' };
  }
  try {
    const kalan = cekimiKayitsizDisler(await guncelHastaKayitlari(hasta), disNo);
    const disli = parseRecordTeeth(disNo).length > 0;
    if (disli && kalan.length === 0) return { message: 'Çekim zaten kayıtlı, yeniden eklenmedi.', hata: '' };
    const res = await addRecord({
      tarih,
      saat,
      hasta,
      doktorId: cekimDoktorId,
      disNo: kalan.join(', '),
      islem: CEKIM_ISLEM,
      adet: kalan.length || adet || 1,
      birimUcret: 0,
      birlestir: false,
      randevusuz: true,
    });
    const prim = Number(res.record?.toplamPrim) || 0;
    return {
      message: `Çekim kaydı eklendi${res.primOnayda ? `. ${PRIM_ONAY_MESAJI}` : ` (prim ${prim} ₺).`}`,
      hata: '',
    };
  } catch (err) {
    const hata = `Çekim kaydı eklenemedi, Hızlı Ekle'den "${CEKIM_ISLEM}" girin (${err?.message || 'bilinmeyen hata'}).`;
    return { message: hata, hata };
  }
}

/**
 * "İyileşme başlığı takıldı mı?" → Evet: başlık takılan dişler implant satırına işaretlenir (ayrı işlem kaydı açılmaz).
 * Ana işlem zaten yazıldığı için hata fırlatmaz; hata metni döner.
 */
async function baslikIsaretle({ baslik, kayitId, disNo }) {
  const rows = baslikTakilanDisler(disNo, baslik).map((dis) => ({
    kayit_id: kayitId,
    dis_no: dis,
    iyilesme_basligi: true,
    updated_at: new Date().toISOString(),
  }));
  if (rows.length === 0) return '';
  const { error } = await supabase.from('implantlar').upsert(rows, { onConflict: 'kayit_id,dis_no' });
  return error
    ? `İyileşme başlığı işaretlenemedi, Cerrahi Takibi'nde "Ölçüleri Gir" ile işaretleyin (${cerrahiHatasi(error).message}).`
    : '';
}

/** Kayıt düzenlenirken yanıt değişti: takılan dişler işaretlenir, artık takılı olmayanların işareti kalkar (ölçüleri durur). */
async function baslikGuncelle({ baslik, kayitId, disNo }) {
  if (!baslik?.answer) return '';
  const { data, error } = await supabase
    .from('implantlar')
    .select('id, dis_no')
    .eq('kayit_id', kayitId)
    .eq('iyilesme_basligi', true);
  const takilan = baslikTakilanDisler(disNo, baslik);
  const kalkan = (data || []).filter((r) => !takilan.includes(r.dis_no)).map((r) => r.id);
  let hata = error;
  if (!hata && kalkan.length > 0) {
    ({ error: hata } = await supabase
      .from('implantlar')
      .update({ iyilesme_basligi: false, updated_at: new Date().toISOString() })
      .in('id', kalkan));
  }
  if (hata) return `İyileşme başlığı güncellenemedi, kaydı yeniden düzenleyin (${cerrahiHatasi(hata).message}).`;
  return baslikIsaretle({ baslik, kayitId, disNo });
}

// ---------------------------------------------------------------------------
// Birlikte ilerleyen protez: implant üstü adımla aynı seansta ilerleyen kesilmiş diş ("[Birlikte: 44]").
// Ücret ve prim farklı olduğu için kesilmiş dişin kaydı ayrı yazılır; vaka ve lab işi tektir.
// ---------------------------------------------------------------------------
const guncelHastaKayitlari = async (hasta) =>
  (await fetchPatientRecordsByName(hasta)).filter((r) => !parseNoteMetadata(r.not).revisedTo);

/** "Kesilmiş diş de dahil mi?" sorusunun dişleri: { disler, varsayilan } (varsayilan null: yanıt beklenir) */
export async function getBirlikteAdaylari({ hasta, islem, disNo }) {
  const ad = String(hasta || '').trim();
  if (!ad || isKayitsizDisHasta(ad) || !birlikteSorulur(islem) || parseRecordTeeth(disNo).length === 0) {
    return { disler: [], varsayilan: [] };
  }
  return birlikteAdaylari({ records: await guncelHastaKayitlari(ad), islem, disNo });
}

/** Lab sayfasında sonraki aşamaya geçilen işin dişleri (birlikte ilerleyen kesilmiş diş dahil). */
export async function getLabSonrakiDisNo(item) {
  if (!item?.hasta || !item.disNo) return item?.disNo || '';
  const { disNo, birlikte } = labIsiDisleri({ records: await guncelHastaKayitlari(item.hasta), item });
  return birlikte.length ? sortTeethFdi([...parseRecordTeeth(disNo), ...birlikte]).join(', ') : disNo;
}

/**
 * Notunda "[Birlikte: …]" olan implant üstü adımın ardından kesilmiş dişlerin aynı adımını kaydeder.
 * Ana işlem zaten yazıldığı için hata fırlatmaz (tekrar kaydedilip işlem çiftlenmesin); hata metni döner.
 */
async function birlikteKayitEkle({ not, hasta, islem, disNo, tarih, saat, doktorId, primsiz, teslimDurumu, teslimFormu, simantasyonDurumu }) {
  const kayitlar = [];
  const disler = birlikteSorulur(islem) ? parseBirlikteDisler(not) : [];
  if (disler.length === 0) return { kayitlar, prim: 0, message: '' };
  let primOnayda = false;
  try {
    const records = await guncelHastaKayitlari(hasta);
    for (const b of birlikteIslemleri({ records, islem, disler })) {
      const bDisler = parseRecordTeeth(b.disNo);
      const varMi = records.some(
        (r) => r.tarih === tarih && ayniIslem(r.islem, b.islem) && parseRecordTeeth(r.disNo).some((t) => bDisler.includes(t))
      );
      if (varMi) continue;
      const etiket = primsiz && teslimDurumu === 'Teslim Edildi' ? buildNoteWithTags({ isPrimsiz: true }) : '';
      const res = await addRecord({
        tarih,
        saat,
        hasta,
        doktorId,
        disNo: b.disNo,
        islem: b.islem,
        adet: bDisler.length,
        not: setBirlikteTag(etiket, parseRecordTeeth(disNo)),
        skipNoteFormat: true,
        primsiz,
        teslimDurumu,
        teslimFormu,
        simantasyonDurumu,
        labAction: 'none',
        birlestir: false,
        yalnizAyniIslem: true,
      });
      kayitlar.push(...[res.record, res.followUpRecord].filter(Boolean));
      primOnayda = primOnayda || Boolean(res.primOnayda);
    }
  } catch (err) {
    return {
      kayitlar,
      prim: 0,
      hata: true,
      message: `Diş ${disler.join(', ')} için birlikte kayıt eklenemedi, Hızlı Ekle'den ayrıca girin (${err?.message || 'bilinmeyen hata'}).`,
    };
  }
  const prim = kayitlar.reduce((s, r) => s + (Number(r.toplamPrim) || 0), 0);
  return {
    kayitlar,
    prim,
    message: kayitlar.length
      ? `Birlikte kaydedildi: ${kayitlar.map((r) => `diş ${r.disNo} ${r.islem}`).join(' + ')}${prim > 0 ? ` (prim ${prim} ₺)` : ''}.${
          primOnayda ? ` ${PRIM_ONAY_MESAJI}` : ''
        }`
      : '',
  };
}

export async function addRecord(payload) {
  const isUnknownDate = String(payload?.tarih || '').trim() === 'Belirsiz';
  const tarih = isUnknownDate ? 'Belirsiz' : String(payload?.tarih || '').trim();
  const hasta = String(payload?.hasta || '').trim();
  const anamnez = Boolean(payload?.anamnez);
  // Otomatik oluşturulan notlar (skipNoteFormat) olduğu gibi yazılır; kullanıcı notu imla düzeltmesinden geçer
  let not = payload?.skipNoteFormat
    ? String(payload?.not || '').trim()
    : formatClinicalNote(payload?.not);
  // Geçmiş arşiv kaydı: primsiz, saatsiz; lab, randevu, tedavi planı ve teklif otomasyonlarına girmez
  const arsiv = !anamnez && Boolean(payload?.arsiv || parseNoteMetadata(not).isArsiv);
  const primsiz = arsiv || Boolean(payload?.primsiz);
  // Anamnez (mevcut ağız durumu) kayıtları hekime bağlanmaz
  const doktorId = anamnez ? null : String(payload?.doktorId || '').trim() || null;
  const disNo = String(payload?.disNo || '').trim();
  const islem = String(payload?.islem || '').trim();
  const adet = Number(payload?.adet);
  // Saat girilmemiş bugünkü işlemler randevu listesine düşsün diye o anki slota yerleştirilir;
  // geçmiş bir tarihte saat boş kalır (eski günlere sahte randevu düşmez)
  let saat = tarih === 'Belirsiz' || arsiv ? '' : String(payload?.saat || '').trim();
  if (!saat && !anamnez && !arsiv && tarih === toIsoDateLocal(new Date())) {
    const start = getNearest15MinSlot(new Date());
    saat = `${start} - ${addMinutesToTime(start, 30)}`;
  }
  let teslimDurumu = String(payload?.teslimDurumu || '').trim();
  const simantasyonDurumu = String(payload?.simantasyonDurumu || '').trim();
  // Teslim formu: 'Verildi' | 'Verilmedi' | '' (sorulmadıysa etiket yazılmaz)
  const teslimFormu = arsiv ? '' : String(payload?.teslimFormu || '').trim();
  // Desimante protez gibi otomatik laba giden işlemler (geçmiş / anamnez / arşiv kaydı hariç)
  const labAction =
    anamnez || arsiv
      ? ''
      : String(payload?.labAction || '').trim() || (isUnknownDate ? '' : getAutoLabAction(islem));

  if (anamnez) {
    not = not ? `[Anamnez] ${not}` : '[Anamnez]';
  } else if (arsiv) {
    const m = parseNoteMetadata(not);
    not = buildNoteWithTags({ ...m, not, isPrimsiz: true, isArsiv: true });
  }

  if (!isUnknownDate && !/^\d{4}-\d{2}-\d{2}$/.test(tarih)) {
    throw new Error('Geçerli bir tarih seçiniz (YYYY-AA-GG).');
  }
  if (!hasta) throw new Error('Hasta Adı veya Protokol No boş bırakılamaz.');
  if (!islem) throw new Error('Lütfen bir işlem seçiniz.');
  if (!adet || adet < 1 || !Number.isFinite(adet)) throw new Error('Adet en az 1 olmalıdır.');

  const dikis = !anamnez && !arsiv && !isUnknownDate && dikisSorulur(islem) ? payload?.dikis : null;
  if (dikis?.answer === 'Evet' && !dikis.doktorId) throw new Error('Dikişi atan hekimi seçiniz.');
  not = dikisNotu(not, dikis);
  const baslik = !anamnez && !isUnknownDate && baslikSorulur(islem) ? payload?.baslik : null;
  const cekimDoktorId = !anamnez && !arsiv && !isUnknownDate && cekimSorulur(islem) ? payload?.cekimDoktorId : '';

  await assertKanalAraSeansAyniGun({ hasta, tarih, disNo, islem, anamnez });

  const donemPrimsiz = await primsizDonemdeMi(doktorId, tarih);
  const kanalUstuEval = await validateKanalUstuDolguContext({
    hasta,
    disNo,
    islem,
    primsiz: primsiz || donemPrimsiz,
    anamnez,
  });

  const tarifeList = await ensureDefaultTarife();
  const meta = detectProcedureMeta(islem, tarifeList);

  // Dentin provasında "Teslim Edildi": dentin kaydı primsiz/ücretsiz, teslim aşaması ayrı kayıt olarak hemen ardından eklenir
  const followUpIslem =
    !anamnez && meta.deliveryFollowUp && teslimDurumu === 'Teslim Edildi' ? meta.deliveryFollowUp : '';
  // Teslim edilmediyse dentin kaydı "Teslim Edilmedi (Beklemede)" ibaresiyle kalır
  let followUpSiman = '';
  if (meta.deliveryFollowUp) {
    followUpSiman = simantasyonDurumu;
    if (followUpIslem) teslimDurumu = '';
  }
  // Teslim formu etiketi teslim edilen kayda yazılır (dentin akışında ayrı eklenen teslim kaydına)
  if (!anamnez && !followUpIslem && teslimDurumu === 'Teslim Edildi' && teslimFormu) {
    not = setTeslimFormuTag(not, teslimFormu);
  }

  let birimPrim = 0;
  if (primsiz || donemPrimsiz || anamnez || !doktorId || kanalUstuEval?.primBlocked) {
    birimPrim = 0;
  } else if (meta.isProtezStage) {
    if (meta.isDeliveryStage && teslimDurumu === 'Teslim Edildi') {
      const unit = getProcedureUnitPrim(islem, tarifeList);
      birimPrim = unit !== null ? unit : 0;
    } else if (meta.isDeliveryStage && teslimDurumu !== 'Teslim Edildi') {
      birimPrim = 0;
    } else {
      birimPrim = 0;
    }
  } else if (meta.isEndo) {
    if (meta.isEndoPaid) {
      const unit = getProcedureUnitPrim(islem, tarifeList);
      birimPrim = unit !== null ? unit : 0;
      if (islem.toLocaleLowerCase('tr-TR').includes('kanal dolumu')) {
        teslimDurumu = 'Kanal Tamamlandı';
      }
    } else {
      birimPrim = 0;
    }
  } else {
    const unit = getToothBasedUnitPrim(islem, disNo, adet, tarifeList);
    birimPrim = unit !== null ? unit : 0;
  }

  // Hasta ücreti (tarifeden veya kullanıcının girdiği değerden)
  let birimUcret = 0;
  const hasPayloadFee =
    payload?.birimUcret !== undefined && payload?.birimUcret !== '' && !Number.isNaN(Number(payload.birimUcret));
  if (!anamnez && !followUpIslem) {
    if (hasPayloadFee) {
      birimUcret = Math.max(0, Number(payload.birimUcret));
    } else {
      birimUcret = getProcedureDefaultFee(islem, tarifeList);
    }
  }

  const toplamPrim = roundCurrency(adet * birimPrim);
  const toplamUcret = roundCurrency(adet * birimUcret);

  const satir = {
    tarih,
    saat,
    hasta,
    doktor_id: doktorId,
    dis_no: disNo,
    islem,
    kategori: meta.kategori,
    adet,
    birim_prim: birimPrim,
    toplam_prim: toplamPrim,
    birim_ucret: birimUcret,
    toplam_ucret: toplamUcret,
    not_text: not,
    teslim_durumu: teslimDurumu,
    simantasyon_durumu: meta.deliveryFollowUp ? '' : simantasyonDurumu,
  };

  // Lab / dentin otomasyonu olan ve seans bazlı işlemler birleştirilmez
  const birlesebilir =
    payload?.birlestir !== false && !followUpIslem && !labAction && !isSessionOnlyProcedure(islem, tarifeList);
  let birlesen = null;
  if (birlesebilir) {
    birlesen = anamnez
      ? await anamnezKaydinaEkle(await fetchPatientRecordsByName(hasta), satir)
      : await klinikKaydaEkle(satir);
  }

  let savedRecord = birlesen;
  if (!birlesen) {
    const { data: inserted, error } = await supabase.from('kayitlar').insert(satir).select('*').single();
    if (error) throw error;
    savedRecord = mapRecordRow(inserted);
  }

  await ensurePatientExists(hasta, { doktorId: doktorId || '' });
  if (arsiv || payload?.randevusuz) {
    // Arşiv kaydı ve immediat implantın çekimi randevu listesine işlenmez
  } else if (!birlesen) {
    await syncRecordToAppointment(
      {
        ...savedRecord,
        randevuAdet: payload?.randevuAdet,
        randevuId: payload?.randevuId,
        yalnizAyniIslem: Boolean(payload?.yalnizAyniIslem),
      },
      30
    );
  } else if (!anamnez) await randevuDislerineEkle(savedRecord);
  const dikisHata = await suturKaydiEkle({ dikis, tarih, saat: savedRecord.saat, hasta, disNo });
  const cekim = await cekimKaydiEkle({ cekimDoktorId, tarih, saat: savedRecord.saat, hasta, disNo, adet });
  const baslikHata = await baslikIsaretle({ baslik, kayitId: savedRecord.id, disNo });
  let followUpRecord = null;
  if (followUpIslem) {
    followUpRecord = await insertDeliveryFollowUpRecord({
      islem: followUpIslem,
      tarih,
      saat,
      hasta,
      doktorId,
      disNo,
      adet,
      // Hekimsiz teslimde prim insertDeliveryFollowUpRecord içinde engellenir
      withPrim: !primsiz && !kanalUstuEval?.primBlocked,
      birimUcret: hasPayloadFee ? Math.max(0, Number(payload.birimUcret)) : arsiv ? 0 : null,
      simantasyonDurumu: followUpSiman,
      teslimFormu,
      arsiv,
      tarifeList,
    });
  }
  const labResult = await applyLabAutomationSafe({
    hasta,
    doktorId,
    islem,
    disNo: getLabDisNo(islem, disNo, not),
    tarih,
    action: labAction,
  });
  const kanalAdim = anamnez ? null : await ensureKanalOnAdimlariSafe({ hasta, disNo, islem });

  // Girilen işlem tedavi planındaki kalemleri (diş bazlı, kısmi / tam) otomatik tamamlar; hata kaydı bozmaz
  let planSync = null;
  if (!anamnez && !arsiv && payload?.skipPlanSync !== true && savedRecord?.id) {
    planSync = await syncTreatmentPlansOnRecordAddedSafe({
      hasta,
      islem,
      disNo,
      recordId: savedRecord.id,
      planItemId: payload?.planItemId,
      teslimDurumu,
    });
    if (followUpRecord?.id) {
      const fuSync = await syncTreatmentPlansOnRecordAddedSafe({
        hasta,
        islem: followUpRecord.islem,
        disNo,
        recordId: followUpRecord.id,
        teslimDurumu: 'Teslim Edildi',
      });
      planSync = fuSync?.count ? fuSync : planSync;
    }
  }

  const birlikte =
    anamnez || arsiv
      ? null
      : await birlikteKayitEkle({
          not,
          hasta,
          islem,
          disNo,
          tarih,
          saat: savedRecord.saat,
          doktorId: doktorId || '',
          primsiz,
          teslimDurumu: String(payload?.teslimDurumu || '').trim(),
          teslimFormu,
          simantasyonDurumu,
        });

  const baseMsg = birlesen
    ? `Diş ${disNo} mevcut "${islem}" kaydına eklendi (${savedRecord.disNo}).`
    : kanalUstuEval?.primBlocked && !primsiz && !anamnez
      ? 'Kanal Üstü Dolgu kaydedildi (kanal primi işlendiği için dolgu primi 0 ₺ uygulandı).'
      : followUpRecord
      ? `Dentin provası ve teslim kaydı (${followUpRecord.islem.split(' — ')[1] || 'Teslim'}) kaydedildi.`
      : 'İşlem başarıyla kaydedildi.';
  // Yeni tedavi işlemi: bekleyen teklif otomatik "kabul" sayılır.
  const teklifKabul =
    !anamnez && !arsiv && savedRecord?.id && !isUnknownDate && !isMuayeneProcedure(islem)
      ? await autoKabulTeklifSafe(hasta, tarih)
      : null;
  const primOnayda =
    primOnayaDustu(birlesen ? 0 : toplamPrim, savedRecord?.toplamPrim) || Boolean(followUpRecord?.primOnayda);
  const msg = [
    baseMsg,
    dikisHata || (dikis?.answer === 'Evet' ? 'Dikiş kaydı eklendi.' : ''),
    cekim.message,
    baslikHata,
    primOnayda ? PRIM_ONAY_MESAJI : '',
    birlikte?.message,
    labResult?.message,
    kanalAdim?.message,
    planSync?.message,
    teklifKabul?.mesaj || '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    success: true,
    message: msg,
    dikisHata,
    cekimHata: cekim.hata,
    baslikHata,
    birlikteHata: birlikte?.hata ? birlikte.message : '',
    birlikteKayitlar: birlikte?.kayitlar || [],
    primOnayda,
    teklifKabul,
    record: savedRecord,
    followUpRecord,
    lab: labResult,
    planSync,
  };
}

// ---------------------------------------------------------------------------
// Tedavi planı ↔ yapılan işlem: kayıt eklenince eşleşen aktif plan kalemleri diş bazlı tamamlanır.
// Kısmi (örn. 16, 26, 36 planlı, 16 yapıldı): mevcut kalem kalan dişlerle güncellenir, yapılan diş
// ayrı "Tamamlandı" kalemi olur. Plan şeması değişmez.
// ---------------------------------------------------------------------------
async function syncTreatmentPlansOnRecordAdded({ hasta, islem, disNo, recordId, planItemId = null, teslimDurumu = '' }) {
  const name = String(hasta || '').trim();
  if (!name || !recordId || isKayitsizDisHasta(name)) return { count: 0, message: '' };

  const { data, error } = await supabase
    .from('tedavi_planlari')
    .select('*')
    .ilike('hasta', escapeLikePattern(name))
    .in('durum', ['Planlandı', 'Onaylandı'])
    .order('id');
  if (error) throw error;
  const plans = (data || []).map(mapTreatmentPlanRow);
  if (plans.length === 0) return { count: 0, message: '' };

  const remainingRec = new Set(parseRecordTeeth(disNo));
  const explicitId = planItemId !== undefined && planItemId !== null && planItemId !== '' ? String(planItemId) : '';
  const explicitPlan = explicitId ? plans.find((p) => String(p.id) === explicitId) : null;
  let done = 0;

  const completeOne = async (plan, { force }) => {
    const planTeeth = getPlanKapanisDisleri(plan);
    if (planTeeth.length === 0) {
      // Dişsiz plan (örn. Detpol): açıkça seçildiyse ya da işlem adı birebir aynıysa tamamlanır
      const exact =
        String(plan.islem || '').trim().toLocaleLowerCase('tr-TR') ===
        String(islem || '').trim().toLocaleLowerCase('tr-TR');
      if (!force && !exact) return false;
      const { error: upErr } = await supabase
        .from('tedavi_planlari')
        .update({ durum: 'Tamamlandı', tamamlanan_kayit_id: recordId })
        .eq('id', plan.id);
      if (upErr) throw upErr;
      return true;
    }
    const matched = planTeeth.filter((t) => remainingRec.has(t));
    if (matched.length === 0) return false;
    matched.forEach((t) => remainingRec.delete(t));
    const matchedSet = new Set(matched);
    const remaining = planTeeth.filter((t) => !matchedSet.has(t));
    if (remaining.length === 0) {
      const { error: upErr } = await supabase
        .from('tedavi_planlari')
        .update({ durum: 'Tamamlandı', tamamlanan_kayit_id: recordId })
        .eq('id', plan.id);
      if (upErr) throw upErr;
      return true;
    }
    const unit = Number(plan.birimUcret) || 0;
    // Önce yapılan dişler "Tamamlandı" kalemi olarak eklenir, sonra açık kalem küçültülür. Küçültme
    // başarısız olursa eklenen kalem geri silinir: hiçbir adımda dişler plandan kaybolmaz.
    const { data: tamamlanan, error: insErr } = await supabase
      .from('tedavi_planlari')
      .insert({
        hasta: plan.hasta || name,
        doktor_id: plan.doktorId || null,
        tarih: plan.tarih || toIsoDateLocal(new Date()),
        dis_no: matched.join(', '),
        islem: plan.islem,
        adet: matched.length,
        birim_ucret: unit,
        toplam_ucret: matched.length * unit,
        durum: 'Tamamlandı',
        secenek: plan.secenek || '',
        not_text: plan.not || '',
        tamamlanan_kayit_id: recordId,
      })
      .select('id')
      .single();
    if (insErr) throw insErr;
    const { error: upErr } = await supabase
      .from('tedavi_planlari')
      .update({
        dis_no: remaining.join(', '),
        adet: remaining.length,
        toplam_ucret: remaining.length * unit,
      })
      .eq('id', plan.id);
    if (upErr) {
      await supabase.from('tedavi_planlari').delete().eq('id', tamamlanan.id);
      throw upErr;
    }
    return true;
  };

  let handledExplicit = false;
  if (explicitPlan) handledExplicit = await completeOne(explicitPlan, { force: true });
  if (handledExplicit) done += 1;

  if (!handledExplicit) {
    for (const plan of plans) {
      if (explicitPlan && plan.id === explicitPlan.id) continue;
      if (!doesRecordMatchPlanProcedure(islem, plan.islem, { teslimDurumu })) continue;
      if (await completeOne(plan, { force: false })) done += 1;
    }
  }

  return {
    count: done,
    message: done > 0 ? `Tedavi planında ${done} kalem tamamlandı olarak güncellendi.` : '',
  };
}

async function syncTreatmentPlansOnRecordAddedSafe(args) {
  try {
    return await syncTreatmentPlansOnRecordAdded(args);
  } catch (err) {
    console.warn('Tedavi planı otomatik tamamlanamadı:', err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Kanal adım takibi: dolum girilince eksik kanal başlangıcı tarihi belirsiz, hekimsiz, 0 ₺ kayıt
// olarak eklenir. Normal ve RT ayrı sayılır. Kanal tedavisinin tamamlanması için başlangıç + dolum
// yeterlidir; ara seans zorunlu değildir ve asla otomatik eklenmez.
// Diş başına: dolum sayısı kadar başlangıç bulunmalı; eksik olan eklenir.
// ---------------------------------------------------------------------------
const KANAL_ON_ADIMLAR = {
  normal: ['Kanal Başlangıcı'],
  rt: ['Kanal Başlangıcı (RT)'],
};

function kanalAdimTuru(islem) {
  const l = String(islem || '').toLocaleLowerCase('tr-TR');
  const tur = l.includes('(rt)') ? 'rt' : 'normal';
  if (l.includes('kanal dolumu')) return { tur, adim: 'dolum' };
  if (l.includes('kanal başlangıcı')) return { tur, adim: 'baslangic' };
  if (l.includes('kanal ara seansı')) return { tur, adim: 'sekillendirme' };
  return null;
}

export function isKanalDolumuIslem(islem) {
  return kanalAdimTuru(islem)?.adim === 'dolum';
}

export async function ensureKanalOnAdimlari({ hasta, disNo, islem }) {
  if (isKayitsizDisHasta(hasta)) return 0; // ortak kart: kayıtlar farklı kişilere ait
  const dolum = kanalAdimTuru(islem);
  if (!dolum || dolum.adim !== 'dolum') return 0;
  const teeth = parseRecordTeeth(disNo);
  if (!hasta || teeth.length === 0) return 0;
  const records = (await fetchPatientRecordsByName(hasta)).filter((r) => {
    const m = parseNoteMetadata(r.not);
    return !m.isAnamnez && !m.revisedTo && kanalAdimTuru(r.islem)?.tur === dolum.tur;
  });
  const [baslangicIslem] = KANAL_ON_ADIMLAR[dolum.tur];
  const rows = [];
  for (const tooth of teeth) {
    const say = { dolum: 0, baslangic: 0, sekillendirme: 0 };
    records.forEach((r) => {
      if (parseRecordTeeth(r.disNo).includes(tooth)) say[kanalAdimTuru(r.islem).adim] += 1;
    });
    const eksik = [];
    if (say.baslangic < say.dolum) eksik.push(baslangicIslem);
    eksik.forEach((adimIslem) =>
      rows.push({
        tarih: 'Belirsiz',
        saat: '',
        hasta,
        doktor_id: null,
        dis_no: String(tooth),
        islem: adimIslem,
        kategori: detectProcedureMeta(adimIslem).kategori,
        adet: 1,
        birim_prim: 0,
        toplam_prim: 0,
        birim_ucret: 0,
        toplam_ucret: 0,
        not_text: buildNoteWithTags({ not: 'Kanal dolumuyla otomatik eklendi', isTarihBelirsiz: true }),
        teslim_durumu: '',
        simantasyon_durumu: '',
      })
    );
  }
  if (rows.length === 0) return 0;
  const { error } = await supabase.from('kayitlar').insert(rows);
  if (error) throw error;
  return rows.length;
}

/**
 * Aynı gün kuralı (normal ve RT ayrı): aynı hasta + aynı diş + aynı gün için Kanal Ara Seansı,
 * kendi türündeki Kanal Başlangıcı veya Kanal Dolumu ile birlikte bulunamaz. İki yönlü kontrol edilir
 * (ara seans eklenirken başlangıç/dolum varsa, başlangıç/dolum eklenirken ara seans varsa hata).
 * Kayıtsız / dış hasta kartı, tarihi belirsiz, anamnez ve revize edilmiş kayıtlar kurala girmez.
 */
async function assertKanalAraSeansAyniGun({
  hasta,
  tarih,
  disNo,
  islem,
  excludeRecordIds = [],
  anamnez = false,
  revised = false,
}) {
  if (anamnez || revised) return;
  const yeni = kanalAdimTuru(islem);
  if (!yeni) return;
  const gun = String(tarih || '').trim();
  const ad = String(hasta || '').trim();
  if (!gun || gun === 'Belirsiz' || !ad || isKayitsizDisHasta(ad)) return;
  const teeth = parseRecordTeeth(disNo);
  if (teeth.length === 0) return;
  const haric = new Set((excludeRecordIds || []).filter(Boolean).map(String));
  const cakisan = new Set();
  for (const r of await fetchPatientRecordsByName(ad)) {
    if (haric.has(String(r.id)) || String(r.tarih || '').trim() !== gun) continue;
    const m = parseNoteMetadata(r.not);
    if (m.isAnamnez || m.revisedTo || m.isTarihBelirsiz) continue;
    const mevcut = kanalAdimTuru(r.islem);
    if (!mevcut || mevcut.tur !== yeni.tur || mevcut.adim === yeni.adim) continue;
    if (mevcut.adim !== 'sekillendirme' && yeni.adim !== 'sekillendirme') continue;
    parseRecordTeeth(r.disNo)
      .filter((t) => teeth.includes(t))
      .forEach((t) => cakisan.add(t));
  }
  if (cakisan.size === 0) return;
  const rt = yeni.tur === 'rt' ? ' (RT)' : '';
  throw new Error(
    `Aynı gün aynı dişe (${sortTeethFdi([...cakisan]).join(', ')}) Kanal Ara Seansı${rt} ile Kanal Başlangıcı${rt}/Dolumu${rt} birlikte girilemez. Önce ara seansı silin veya başka bir güne alın.`
  );
}

// Kanal ve protez ön adımları; hata kaydı engellemez, mesaj olarak döner
async function ensureKanalOnAdimlariSafe(args) {
  const mesajlar = [];
  let count = 0;
  let hata = false;
  try {
    const n = await ensureKanalOnAdimlari(args);
    if (n) mesajlar.push(`${n} kanal adımı (başlangıç) tarihi belirsiz ve hekimsiz eklendi.`);
    count += n;
  } catch (err) {
    hata = true;
    mesajlar.push(`Kanal adımları eklenemedi: ${err.message || err}`);
  }
  try {
    const n = await ensureProtezOnAdimlari(args);
    if (n) mesajlar.push(`${n} önceki protez adımı tarihi belirsiz ve hekimsiz eklendi.`);
    count += n;
  } catch (err) {
    hata = true;
    mesajlar.push(`Önceki protez adımları eklenemedi: ${err.message || err}`);
  }
  return mesajlar.length ? { count, error: hata, message: mesajlar.join(' ') } : null;
}

// ---------------------------------------------------------------------------
// Protez adım takibi: bir protez aşaması girilince, o vakada kaydı olmayan önceki aşamalar
// (geçici ve mock-up hariç) tarihi belirsiz, hekimsiz, 0 ₺ kayıt olarak eklenir.
// ---------------------------------------------------------------------------
function protezOnAdimSatiri(hasta, it) {
  return {
    tarih: 'Belirsiz',
    saat: '',
    hasta,
    doktor_id: null,
    dis_no: it.disNo,
    islem: it.islem,
    kategori: detectProcedureMeta(it.islem).kategori,
    adet: 1,
    birim_prim: 0,
    toplam_prim: 0,
    birim_ucret: 0,
    toplam_ucret: 0,
    not_text: buildNoteWithTags({ not: 'Protez adımıyla otomatik eklendi', isTarihBelirsiz: true }),
    teslim_durumu: '',
    simantasyon_durumu: '',
  };
}

async function protezOnAdimEksikleriHasta(hasta) {
  return protezOnAdimEksikleri(await guncelHastaKayitlari(hasta));
}

export async function ensureProtezOnAdimlari({ hasta, islem }) {
  // Ortak "Dış Hasta (Kayıtsız)" kartında kayıtlar farklı kişilere aittir: adım tamamlanmaz
  if (!hasta || isKayitsizDisHasta(hasta) || classifyProtezIslem(islem)?.kind !== 'asama') return 0;
  const eksik = await protezOnAdimEksikleriHasta(hasta);
  if (eksik.length === 0) return 0;
  const { error } = await supabase.from('kayitlar').insert(eksik.map((it) => protezOnAdimSatiri(hasta, it)));
  if (error) throw error;
  return eksik.length;
}

/**
 * Dentin provasında "Teslim Edildi" yanıtıyla teslim aşamasını ayrı kayıt olarak ekler.
 * Teslim primi ve hasta ücreti bu kayıtta görünür; aynı saatte, dentin kaydından sonra oluşturulur.
 */
async function insertDeliveryFollowUpRecord({
  islem,
  tarih,
  saat,
  hasta,
  doktorId,
  disNo,
  adet,
  withPrim,
  birimUcret = null,
  simantasyonDurumu = '',
  teslimFormu = '',
  arsiv = false,
  tarifeList,
}) {
  const qty = Math.max(1, Number(adet) || 1);
  // Hekimsiz veya arşiv teslim kaydına asla prim yazılmaz
  const effectiveWithPrim = Boolean(withPrim && doktorId && !arsiv) && !(await primsizDonemdeMi(doktorId, tarih));
  const rawUnit = effectiveWithPrim ? getProcedureUnitPrim(islem, tarifeList) : 0;
  const unitPrim = Math.max(0, Number(rawUnit) || 0);
  const unitFee =
    birimUcret !== null && birimUcret !== undefined
      ? Math.max(0, Number(birimUcret) || 0)
      : getProcedureDefaultFee(islem, tarifeList);
  const { data, error } = await supabase
    .from('kayitlar')
    .insert({
      tarih,
      saat: arsiv ? '' : saat,
      hasta,
      doktor_id: doktorId || null,
      dis_no: disNo || '',
      islem,
      kategori: detectProcedureMeta(islem, tarifeList).kategori,
      adet: qty,
      birim_prim: unitPrim,
      toplam_prim: roundCurrency(qty * unitPrim),
      birim_ucret: unitFee,
      toplam_ucret: qty * unitFee,
      not_text: buildNoteWithTags({
        not: 'Dentin provası sonrası teslim edildi',
        // Yalnızca hekimsiz olduğu için primsiz kalan kayıt etiketlenmez (hekim atanınca prim alabilsin)
        isPrimsiz: !withPrim || arsiv,
        isArsiv: arsiv,
        teslimFormu: arsiv ? '' : teslimFormu,
      }),
      teslim_durumu: 'Teslim Edildi',
      simantasyon_durumu: simantasyonDurumu || '',
    })
    .select('*')
    .single();
  if (error) throw error;
  const rec = mapRecordRow(data);
  if (!arsiv) await syncRecordToAppointment({ ...rec, yalnizAyniIslem: true }, 30);
  return { ...rec, primOnayda: primOnayaDustu(unitPrim, rec.toplamPrim) };
}

// Anamnez kayıtları hekime bağlanmaz (mevcut ağız durumu); doktorId yalnızca hasta kartı oluşturulurken kullanılır
export async function addAnamnezRecords(hastaAdi, items = [], doktorId = '') {
  const hasta = String(hastaAdi || '').trim();
  if (!hasta) throw new Error('Hasta adı eksik.');
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Kaydedilecek anamnez bulgusu bulunmuyor.');
  }

  const validDate = toIsoDateLocal(new Date());
  const rows = items.map((it) => ({
    tarih: validDate,
    saat: '',
    hasta,
    doktor_id: null,
    dis_no: String(it.disNo || '').trim(),
    islem: String(it.islem || '').trim(),
    kategori: detectProcedureMeta(it.islem).kategori,
    adet: Math.max(1, Number(it.adet) || 1),
    birim_prim: 0,
    toplam_prim: 0,
    birim_ucret: 0,
    toplam_ucret: 0,
    not_text: buildNoteWithTags({
      not: it.not || '',
      isAnamnez: true,
      isTarihBelirsiz: true,
      implantBrand: it.implantBrand || '',
    }),
    teslim_durumu: it.teslimDurumu || '',
    simantasyon_durumu: '',
  }));

  const mevcutlar = await fetchPatientRecordsByName(hasta);
  const yeniSatirlar = [];
  let birlesen = 0;
  for (const row of rows) {
    if (await anamnezKaydinaEkle(mevcutlar, row)) birlesen += 1;
    else yeniSatirlar.push(row);
  }
  if (yeniSatirlar.length) {
    const { error } = await supabase.from('kayitlar').insert(yeniSatirlar);
    if (error) throw error;
  }

  await ensurePatientExists(hasta, { doktorId });
  const eklenen = yeniSatirlar.length;
  return {
    success: true,
    count: rows.length,
    message: !birlesen
      ? `${eklenen} anamnez kaydı eklendi (0 ₺).`
      : eklenen
        ? `${eklenen} yeni anamnez kaydı eklendi, ${birlesen} bulgu mevcut kayda birleştirildi (0 ₺).`
        : `${birlesen} bulgu mevcut anamnez kaydına eklendi (0 ₺).`,
  };
}

/**
 * Protez vakası geçmişini tamamlar (primsiz, laba işlenmez, randevuya yansımaz):
 * - convert: anamnez kaydını klinik kaydına çevirir (tarih verilir, [Anamnez]/[Tarih Belirsiz] kalkar,
 *   istenirse işlem adı aşamalı ada çevrilir, ör. "Porselen Kron / Köprü" → "… — Glaze / Bitim … (Teslim)").
 * - add: geçmiş tarihli yeni aşama kayıtları ekler.
 * items: { recordId?, islem, tarih, disNo?, teslim? }
 */
export async function saveGecmisProtezAdimlari({ hasta, doktorId = '', convert = [], add = [] } = {}) {
  const hastaAdi = String(hasta || '').trim();
  if (!hastaAdi) throw new Error('Hasta adı eksik.');
  const todayIso = toIsoDateLocal(new Date());
  const checkDate = (t) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t || ''))) throw new Error('Lütfen her adım için tarih seçiniz.');
    if (t > todayIso) throw new Error('Geçmiş adımın tarihi bugünden ileri olamaz.');
  };
  [...convert, ...add].forEach((it) => checkDate(it.tarih));

  for (const it of convert) {
    const id = String(it.recordId || '').trim();
    if (!id) continue;
    const { data: row, error } = await supabase.from('kayitlar').select('*').eq('id', id).single();
    if (error) throw error;
    const meta = parseNoteMetadata(row.not_text || '');
    const islem = String(it.islem || row.islem || '').trim();
    const patch = {
      tarih: it.tarih,
      islem,
      kategori: detectProcedureMeta(islem).kategori,
      not_text: buildNoteWithTags({
        not: meta.cleanNote,
        isPrimsiz: true,
        implantBrand: meta.implantBrand,
        teslimFormu: meta.teslimFormu,
        revisedTo: meta.revisedTo,
      }),
    };
    if (it.teslim) patch.teslim_durumu = 'Teslim Edildi';
    const { error: upErr } = await supabase.from('kayitlar').update(patch).eq('id', id);
    if (upErr) throw upErr;
  }

  if (add.length) {
    const rows = add.map((it) => {
      const islem = String(it.islem || '').trim();
      return {
        tarih: it.tarih,
        saat: '',
        hasta: hastaAdi,
        doktor_id: doktorId || null,
        dis_no: String(it.disNo || '').trim(),
        islem,
        kategori: detectProcedureMeta(islem).kategori,
        adet: 1,
        birim_prim: 0,
        toplam_prim: 0,
        birim_ucret: 0,
        toplam_ucret: 0,
        not_text: buildNoteWithTags({ not: 'Geçmişe dönük eklendi', isPrimsiz: true }),
        teslim_durumu: it.teslim ? 'Teslim Edildi' : '',
        simantasyon_durumu: '',
      };
    });
    const { error } = await supabase.from('kayitlar').insert(rows);
    if (error) throw error;
  }

  const n = convert.length + add.length;
  // Tarihi girilmeyen önceki aşamalar tarihsiz / hekimsiz olarak tamamlanır
  const asamaIslem = [...convert, ...add].map((it) => it.islem).find((i) => classifyProtezIslem(i)?.kind === 'asama');
  let onAdim = 0;
  try {
    onAdim = asamaIslem ? await ensureProtezOnAdimlari({ hasta: hastaAdi, islem: asamaIslem }) : 0;
  } catch {
    /* ön adımlar sonraki protez kaydında yeniden denenir */
  }
  return {
    success: true,
    message: `${n} geçmiş adım kaydedildi (primsiz, laba işlenmedi).${
      onAdim ? ` Tarihi bilinmeyen ${onAdim} önceki adım tarihsiz eklendi.` : ''
    }`,
  };
}

/** Anamnez işleminin klinik adı: "(Anamnez)" eki atılır; bütün protez teslim aşamasına döner. */
function klinikIslemAdi(anamnezIslem) {
  const islem = String(anamnezIslem || '').replace(/\s*\(Anamnez\)\s*$/i, '').trim();
  const protez = classifyProtezIslem(islem);
  const teslim =
    protez?.kind === 'butun' ? buildDonusumAdimlari({ material: protez.material }).find((r) => r.teslim) : null;
  return teslim ? { islem: teslim.islem, teslim: true } : { islem, teslim: false };
}

/**
 * Anamnez kaydındaki dişlerin klinikte yapılanlarını tarih grubu başına ayrı klinik kaydına çevirir
 * (primsiz, 0 ₺, randevuya ve laba yansımaz). Seçilmeyen dişler anamnez kaydında kalır; hepsi
 * seçildiyse ilk grup mevcut kaydın kendisidir. İmplant ölçüleri dişiyle birlikte taşınır.
 * groups: [{ teeth: number[], tarih: 'YYYY-AA-GG' | 'Belirsiz', doktorId? }]
 */
export async function splitAnamnezToClinic({ recordId, hasta, groups = [] } = {}) {
  if (!recordId) throw new Error('Kayıt bilgisi eksik.');
  if (!groups.length) throw new Error('En az bir tarih grubu ekleyiniz.');
  const todayIso = toIsoDateLocal(new Date());
  for (const g of groups) {
    if (g.tarih === 'Belirsiz') continue;
    if (!ISO_DATE_RE.test(String(g.tarih || ''))) throw new Error('Lütfen her grup için tarih seçiniz.');
    if (g.tarih > todayIso) throw new Error('Tarih bugünden ileri olamaz.');
  }

  const { data: row, error } = await supabase.from('kayitlar').select('*').eq('id', recordId).single();
  if (error) throw error;
  const meta = parseNoteMetadata(row.not_text || '');
  if (!meta.isAnamnez) throw new Error('Bu kayıt artık anamnez kaydı değil.');
  if (hasta && trKucuk(row.hasta) !== trKucuk(hasta)) throw new Error('Kayıt bu hastaya ait değil.');

  const disler = tekTekDisler(row.islem, row.dis_no);
  const secilen = new Set();
  if (disler.length) {
    for (const g of groups) {
      if (!g.teeth?.length) throw new Error('Her grupta en az bir diş olmalıdır.');
      for (const t of g.teeth) {
        if (!disler.includes(t)) throw new Error(`Diş ${t} bu kayıtta yok.`);
        if (secilen.has(t)) throw new Error(`Diş ${t} birden fazla grupta.`);
        secilen.add(t);
      }
    }
  } else if (groups.length !== 1) {
    throw new Error('Dişsiz kayıt tek tarihle kaydedilir.');
  }
  const kalan = sortTeethFdi(disler.filter((t) => !secilen.has(t)));

  const klinik = klinikIslemAdi(row.islem);
  const yamalar = groups.map((g) => ({
    tarih: g.tarih,
    saat: '',
    doktor_id: g.doktorId || null,
    dis_no: disler.length ? sortTeethFdi(g.teeth).join(', ') : row.dis_no,
    islem: klinik.islem,
    kategori: detectProcedureMeta(klinik.islem).kategori,
    adet: disler.length ? g.teeth.length : row.adet || 1,
    birim_prim: 0,
    toplam_prim: 0,
    birim_ucret: 0,
    toplam_ucret: 0,
    not_text: buildNoteWithTags({
      not: meta.cleanNote,
      isPrimsiz: true,
      isTarihBelirsiz: g.tarih === 'Belirsiz',
      implantBrand: meta.implantBrand,
      teslimFormu: meta.teslimFormu,
      revisedTo: meta.revisedTo,
    }),
    teslim_durumu: klinik.teslim ? 'Teslim Edildi' : row.teslim_durumu || '',
  }));

  // Tüm dişler seçildiyse ilk grup mevcut kaydı dönüştürür (kayıt kimliği korunur)
  const eklenecek = kalan.length ? yamalar : yamalar.slice(1);
  const mevcutYama = kalan.length ? { dis_no: kalan.join(', '), adet: kalan.length } : yamalar[0];

  let yeniKayitlar = [];
  if (eklenecek.length) {
    const { data, error: insErr } = await supabase
      .from('kayitlar')
      .insert(eklenecek.map((y) => ({ ...y, hasta: row.hasta, simantasyon_durumu: row.simantasyon_durumu || '' })))
      .select('id, dis_no');
    if (insErr) throw insErr;
    yeniKayitlar = data || [];
  }
  try {
    const { data, error: upErr } = await supabase.from('kayitlar').update(mevcutYama).eq('id', recordId).select('id');
    if (upErr) throw upErr;
    if (!data || data.length === 0) throw new Error(YETKI_YOK_MESAJI);
    if (isImplantPlacementProcedure(row.islem)) {
      for (const yeni of yeniKayitlar) {
        const { error: mvErr } = await supabase
          .from('implantlar')
          .update({ kayit_id: yeni.id, updated_at: new Date().toISOString() })
          .eq('kayit_id', recordId)
          .in('dis_no', parseRecordTeeth(yeni.dis_no).map(String));
        // Cerrahi tabloları kurulmamışsa taşınacak ölçü de yoktur
        if (mvErr && !isMissingColumnOrTableError(mvErr, 'implantlar')) throw mvErr;
      }
    }
  } catch (e) {
    // Yarım kalan bölme geri alınır: ölçüler ve dişler eski kayda döner, yeni satırlar silinir
    const ids = yeniKayitlar.map((y) => y.id);
    if (ids.length) {
      await supabase.from('implantlar').update({ kayit_id: recordId }).in('kayit_id', ids);
      await supabase.from('kayitlar').delete().in('id', ids);
    }
    const eski = Object.fromEntries(Object.keys(mevcutYama).map((k) => [k, row[k]]));
    await supabase.from('kayitlar').update(eski).eq('id', recordId);
    throw e;
  }

  let onAdim = 0;
  if (klinik.teslim) {
    try {
      onAdim = await ensureProtezOnAdimlari({ hasta: row.hasta, islem: klinik.islem });
    } catch {
      /* ön adımlar sonraki protez kaydında yeniden denenir */
    }
  }
  const ozet = disler.length ? `${secilen.size} diş` : 'Kayıt';
  return {
    success: true,
    message: `${ozet} klinik kaydına çevrildi (primsiz).${kalan.length ? ` ${kalan.length} diş anamnezde kaldı.` : ''}${
      onAdim ? ` Tarihi bilinmeyen ${onAdim} önceki adım tarihsiz eklendi.` : ''
    }`,
  };
}

/**
 * Hareketli protez vakasının ayarlarını vakanın tüm kayıtlarının notuna etiket olarak yazar:
 * - teeth: destek dişleri (HBP / çıtçıt) → "[Destek: ...]" (boş liste etiketi kaldırır)
 * - bitis: serbest son bitiş dişi { sag: 6|7, sol: 6|7 } → "[Bitiş: 6]" / "[Bitiş: R6, L7]" (7/7 etiket yazmaz)
 * Verilmeyen (undefined) alan değişmez. Prim / ücret / tarih değişmez.
 */
export async function saveProtezDestekDisleri({ recordIds = [], teeth = undefined, bitis = undefined } = {}) {
  const ids = [...new Set(recordIds.filter(Boolean))];
  if (ids.length === 0) throw new Error('Vakada kayıt bulunamadı.');
  if (teeth === undefined && bitis === undefined) return { success: true, message: 'Değişiklik yok.' };
  const { data: rows, error } = await supabase.from('kayitlar').select('id, not_text').in('id', ids);
  if (error) throw error;
  for (const row of rows || []) {
    let yeni = row.not_text || '';
    if (teeth !== undefined) yeni = setDestekTag(yeni, teeth || []);
    if (bitis !== undefined) yeni = setProtezBitisTag(yeni, bitis);
    if (yeni === (row.not_text || '')) continue;
    const { data, error: upErr } = await supabase.from('kayitlar').update({ not_text: yeni }).eq('id', row.id).select('id');
    if (upErr) throw upErr;
    if (!data || data.length === 0) throw new Error(YETKI_YOK_MESAJI);
  }
  const parcalar = [];
  if (teeth !== undefined) {
    const list = (teeth || []).map(Number);
    parcalar.push(list.length ? `Destek dişleri kaydedildi: ${sortTeethFdi(list).join(', ')}.` : 'Destek dişleri kaldırıldı.');
  }
  if (bitis !== undefined) {
    const sag = bitis?.sag === 6 ? 6 : 7;
    const sol = bitis?.sol === 6 ? 6 : 7;
    parcalar.push(
      sag === 7 && sol === 7
        ? 'Protez bitişi: 7 numarada (varsayılan).'
        : sag === sol
          ? `Protez bitişi: ${sag} numarada.`
          : `Protez bitişi: sağ ${sag}, sol ${sol} numarada.`
    );
  }
  return { success: true, message: parcalar.join(' ') };
}

/**
 * Vaka çizelgesinde tarihi girilmemiş olaya tarih verir:
 * - recordId: klinik kaydı (anamnez olmayan) — tarih yazılır, [Tarih Belirsiz] etiketi kalkar; prim / ücret değişmez.
 * - labId: lab kaydının veriliş / geliş tarihi ("Belirsiz" yerine).
 */
export async function setProtezOlayTarihi({ recordId = '', labId = '', tarih = '', doktorId = '' } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(tarih || ''))) throw new Error('Lütfen tarih seçiniz.');
  if (tarih > toIsoDateLocal(new Date())) throw new Error('Tarih bugünden ileri olamaz.');
  if (recordId) {
    const { data: row, error } = await supabase.from('kayitlar').select('*').eq('id', recordId).single();
    if (error) throw error;
    const meta = parseNoteMetadata(row.not_text || '');
    const { error: upErr } = await supabase
      .from('kayitlar')
      .update({
        tarih,
        ...(doktorId ? { doktor_id: doktorId } : {}),
        not_text: buildNoteWithTags({
          not: meta.cleanNote,
          isPrimsiz: meta.isPrimsiz,
          isAnamnez: meta.isAnamnez,
          implantBrand: meta.implantBrand,
          teslimFormu: meta.teslimFormu,
          revisedTo: meta.revisedTo,
          adet: meta.adet,
        }),
      })
      .eq('id', recordId);
    if (upErr) throw upErr;
    return { success: true, message: 'Kayıt güncellendi.' };
  }
  if (labId) {
    const { error } = await supabase.from('lab_isleri').update({ tarih }).eq('id', labId);
    if (error) throw error;
    return { success: true, message: 'Lab tarihi girildi.' };
  }
  throw new Error('Tarihi girilecek kayıt bulunamadı.');
}

export async function updateRecord(payload) {
  const id = String(payload?.id || '').trim();
  if (!id) throw new Error('Güncellenecek kayıt ID bilgisi eksik.');

  const tarihRaw = String(payload?.tarih || '').trim();
  const tarih = tarihRaw === 'Belirsiz' ? 'Belirsiz' : tarihRaw;
  const hasta = String(payload?.hasta || '').trim();
  // Toplu düzenleme gibi iç çağrılar mevcut notu olduğu gibi yeniden yazar (skipNoteFormat)
  const not = payload?.skipNoteFormat
    ? String(payload?.not || '').trim()
    : formatClinicalNote(payload?.not);
  // Anamnez kayıtları hekime bağlanmaz (doktor hesabı RLS gereği kendi kaydını hekimsiz yapamaz; onda hekim korunur)
  const doktorId =
    parseNoteMetadata(not).isAnamnez && !isDoctorRole() ? null : String(payload?.doktorId || '').trim() || null;
  const disNo = String(payload?.disNo || '').trim();
  const islem = String(payload?.islem || '').trim();
  const adet = Number(payload?.adet);
  const birimPrim = Number(payload?.birimPrim);
  const birimUcret = Math.max(0, Number(payload?.birimUcret || 0));
  const teslimDurumu = String(payload?.teslimDurumu || '').trim();
  const simantasyonDurumu = String(payload?.simantasyonDurumu || '').trim();
  const saat = tarih === 'Belirsiz' ? '' : String(payload?.saat || '').trim();

  if (tarih !== 'Belirsiz' && !/^\d{4}-\d{2}-\d{2}$/.test(tarih)) {
    throw new Error('Geçerli bir tarih seçiniz (YYYY-AA-GG) veya Belirsiz işaretleyiniz.');
  }
  if (!hasta) throw new Error('Hasta Adı boş bırakılamaz.');
  if (!islem) throw new Error('İşlem adı boş bırakılamaz.');
  if (!adet || adet < 1 || !Number.isFinite(adet)) throw new Error('Adet en az 1 olmalıdır.');
  if (Number.isNaN(birimPrim) || birimPrim < 0) throw new Error('Geçerli bir birim prim tutarı giriniz.');

  const notMeta = parseNoteMetadata(not);
  await assertKanalAraSeansAyniGun({
    hasta,
    tarih,
    disNo,
    islem,
    excludeRecordIds: [id],
    anamnez: notMeta.isAnamnez,
    revised: Boolean(notMeta.revisedTo),
  });
  const kanalUstuEval = await validateKanalUstuDolguContext({
    hasta,
    disNo,
    islem,
    excludeRecordId: id,
    primsiz: notMeta.isPrimsiz || birimPrim === 0,
    anamnez: notMeta.isAnamnez,
  });
  // Hekimsiz, primsiz veya anamnez kayda prim yazılmaz
  let effectiveBirimPrim =
    kanalUstuEval?.primBlocked || !doktorId || notMeta.isPrimsiz || notMeta.isAnamnez ? 0 : birimPrim;

  const { data: oldRow } = await supabase
    .from('kayitlar')
    .select('tarih, saat, hasta, islem, dis_no, teslim_durumu')
    .eq('id', id)
    .single();

  // Dentin provası düzenlenirken "Teslim Edildi" seçildiyse teslim kaydı (yoksa) hemen ardından eklenir
  const labAction = notMeta.isAnamnez ? '' : String(payload?.labAction || '').trim();
  const deliveryFollowUp = notMeta.isAnamnez ? '' : detectProcedureMeta(islem).deliveryFollowUp;
  let createFollowUp = false;
  let followUpWarning = '';
  let existingFollowUp = null;
  if (deliveryFollowUp) {
    existingFollowUp = await findDeliveryFollowUpRecord({ hasta, tarih, followUpIslem: deliveryFollowUp, excludeId: id });
    const wasDelivered = String(oldRow?.teslim_durumu || '').trim() === 'Teslim Edildi' || Boolean(existingFollowUp);
    if (teslimDurumu === 'Teslim Edildi') {
      createFollowUp = !wasDelivered;
    } else if (existingFollowUp) {
      followUpWarning = ` Not: Bu dentin provasına ait "${deliveryFollowUp.split(' — ')[1] || 'Teslim'}" kaydı duruyor; gerekiyorsa onu ayrıca silin.`;
    }
  }
  // Teslim ayrı kayıtta tutuluyorsa dentin kaydında teslim ibaresi tekrarlanmaz
  // (eski, teslim kaydı olmayan dentin kayıtları olduğu gibi kalır)
  const storedTeslim =
    deliveryFollowUp && teslimDurumu === 'Teslim Edildi' && (createFollowUp || existingFollowUp)
      ? ''
      : teslimDurumu;
  if (createFollowUp) effectiveBirimPrim = 0;
  // Teslim formu etiketi yalnızca teslim edilen kayıtta durur; teslim geri alındıysa etiket silinir
  const teslimFormuPayload = String(payload?.teslimFormu || '').trim();
  let storedNot = not;
  if (storedTeslim === 'Teslim Edildi') {
    if (teslimFormuPayload) storedNot = setTeslimFormuTag(not, teslimFormuPayload);
  } else {
    storedNot = setTeslimFormuTag(not, '');
  }
  const toplamPrim = roundCurrency(adet * effectiveBirimPrim);
  const toplamUcret = roundCurrency(adet * birimUcret);
  const kategori = detectProcedureMeta(islem).kategori;

  const { data: updated, error } = await supabase
    .from('kayitlar')
    .update({
      tarih,
      saat,
      hasta,
      doktor_id: doktorId,
      dis_no: disNo,
      islem,
      kategori,
      adet,
      birim_prim: effectiveBirimPrim,
      toplam_prim: toplamPrim,
      birim_ucret: birimUcret,
      toplam_ucret: toplamUcret,
      not_text: storedNot,
      teslim_durumu: storedTeslim,
      simantasyon_durumu: deliveryFollowUp && createFollowUp ? '' : simantasyonDurumu,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;

  await ensurePatientExists(hasta, { doktorId: doktorId || '' });
  const updatedRecord = await duzenlenenKaydiRandevuyaIsle(updated, oldRow);
  const baslikHata = baslikSorulur(islem) ? await baslikGuncelle({ baslik: payload?.baslik, kayitId: id, disNo }) : '';

  let followUpRecord = null;
  if (createFollowUp) {
    const tarifeList = await ensureDefaultTarife();
    followUpRecord = await insertDeliveryFollowUpRecord({
      islem: deliveryFollowUp,
      tarih,
      saat,
      hasta,
      doktorId,
      disNo,
      adet,
      // Hekimsiz teslimde prim insertDeliveryFollowUpRecord içinde engellenir
      withPrim: !notMeta.isPrimsiz && !notMeta.isArsiv,
      simantasyonDurumu,
      teslimFormu: notMeta.isArsiv ? '' : String(payload?.teslimFormu || '').trim(),
      arsiv: notMeta.isArsiv,
      ...(notMeta.isArsiv ? { birimUcret: 0 } : {}),
      tarifeList,
    });
  } else if (existingFollowUp && teslimDurumu === 'Teslim Edildi' && String(payload?.teslimFormu || '').trim()) {
    // Dentin düzenlenirken teslim formu yanıtı mevcut teslim kaydına yazılır
    await supabase
      .from('kayitlar')
      .update({ not_text: setTeslimFormuTag(existingFollowUp.not_text, String(payload.teslimFormu).trim()) })
      .eq('id', existingFollowUp.id);
  }

  // Lab yanıtı yalnızca kullanıcı düzenlemede seçimi değiştirdiyse gönderilir
  // Normal teslim aşaması yeni "Teslim Edildi" yapıldıysa bekleyen/gelen lab işleri kapanır
  const newlyDeliveredStage =
    !deliveryFollowUp &&
    !notMeta.isAnamnez &&
    !notMeta.isArsiv &&
    tarih !== 'Belirsiz' &&
    detectProcedureMeta(islem).isDeliveryStage &&
    teslimDurumu === 'Teslim Edildi' &&
    String(oldRow?.teslim_durumu || '').trim() !== 'Teslim Edildi';
  const labResult =
    deliveryFollowUp && labAction && labAction !== 'none' && (labAction !== 'done' || createFollowUp)
      ? await applyLabAutomationSafe({ hasta, doktorId, islem, disNo: getLabDisNo(islem, disNo, not), tarih, action: labAction })
      : newlyDeliveredStage
      ? await applyLabAutomationSafe({ hasta, doktorId, islem, disNo: getLabDisNo(islem, disNo, not), tarih, action: 'done' })
      : null;

  // İşlem kanal dolumuna çevrildiyse (ya da dolumun dişi değiştiyse) eksik ön adımlar eklenir
  const kanalAdim =
    !notMeta.isAnamnez &&
    !notMeta.revisedTo &&
    (isKanalDolumuIslem(islem) || classifyProtezIslem(islem)?.kind === 'asama') &&
    (oldRow?.islem !== islem || String(oldRow?.dis_no || '') !== disNo)
      ? await ensureKanalOnAdimlariSafe({ hasta, disNo, islem })
      : null;

  let message = followUpRecord
    ? `Kayıt güncellendi ve teslim kaydı (${deliveryFollowUp.split(' — ')[1] || 'Teslim'}) eklendi.`
    : 'Kayıt başarıyla güncellendi.';
  if (labResult?.message) message += ` ${labResult.message}`;
  if (kanalAdim?.message) message += ` ${kanalAdim.message}`;
  if (followUpWarning) message += followUpWarning;
  if (baslikHata) message += ` ${baslikHata}`;

  return {
    success: true,
    message,
    record: updatedRecord,
    followUpRecord,
    lab: labResult,
  };
}

/**
 * Toplu hızlı düzenleme: seçili kayıtlara ortak tarih / saat / hekim / işlem uygular.
 * changes: { tarih?: 'YYYY-AA-GG' | 'Belirsiz', saat?: string, doktorId?: string, islem?: string }
 *   (anahtar yoksa o alan değişmez). Her kayıt updateRecord ile tek tek kaydedilir (prim, randevu, kanal adımları).
 * - İşlem değişirse prim tarifeden yeniden hesaplanır (primsiz / anamnez / revize kayıtta 0), hasta ücreti
 *   işlemin varsayılan ücretine döner (tek kayıt düzenlemesindeki gibi).
 * - Anamnez kayıtlarına hekim ve saat yazılmaz.
 */
export async function bulkUpdateRecords(records = [], changes = {}) {
  const list = (records || []).filter((r) => r?.id);
  if (list.length === 0) throw new Error('Düzenlenecek kayıt seçilmedi.');
  const has = (k) => Object.prototype.hasOwnProperty.call(changes, k);
  if (has('tarih') && changes.tarih !== 'Belirsiz' && !/^\d{4}-\d{2}-\d{2}$/.test(String(changes.tarih || ''))) {
    throw new Error('Geçerli bir tarih seçiniz.');
  }
  if (has('islem') && !String(changes.islem || '').trim()) throw new Error('Lütfen bir işlem seçiniz.');
  if (!['tarih', 'saat', 'doktorId', 'islem'].some(has)) throw new Error('Değiştirilecek bir alan seçiniz.');
  const tarifeList = has('islem') ? await ensureDefaultTarife() : [];

  let ok = 0;
  const hatalar = [];
  const ekMesajlar = new Set();
  for (const rec of list) {
    try {
      const meta = parseNoteMetadata(rec.not);
      let tarih = rec.tarih;
      let saat = rec.saat || '';
      let belirsiz = rec.tarih === 'Belirsiz' || meta.isTarihBelirsiz;
      if (has('tarih')) {
        belirsiz = changes.tarih === 'Belirsiz';
        tarih = changes.tarih;
        if (belirsiz) saat = '';
      }
      if (has('saat') && !belirsiz && !meta.isAnamnez) saat = String(changes.saat || '').trim();
      const not = buildNoteWithTags({
        not: meta.cleanNote,
        isPrimsiz: meta.isPrimsiz,
        isAnamnez: meta.isAnamnez,
        isArsiv: meta.isArsiv,
        implantBrand: meta.implantBrand,
        isTarihBelirsiz: belirsiz,
        revisedTo: meta.revisedTo,
        teslimFormu: meta.teslimFormu,
      });
      const doktorId = meta.isAnamnez ? '' : has('doktorId') ? changes.doktorId || '' : rec.doktorId || '';

      let islem = rec.islem;
      let birimPrim = Number(rec.birimPrim) || 0;
      let birimUcret = Number(rec.birimUcret) || 0;
      let teslimDurumu = rec.teslimDurumu || '';
      let simantasyonDurumu = rec.simantasyonDurumu || '';
      const yeniIslem = has('islem') ? String(changes.islem).trim() : '';
      if (yeniIslem && yeniIslem !== rec.islem) {
        islem = yeniIslem;
        const m = detectProcedureMeta(islem, tarifeList);
        if (islem.toLocaleLowerCase('tr-TR').includes('kanal dolumu')) teslimDurumu = 'Kanal Tamamlandı';
        else if (!m.isDeliveryStage && !m.isResimantasyon && !m.isEndo) teslimDurumu = '';
        if (!m.needsSimanQuestion) simantasyonDurumu = '';
        if (meta.isPrimsiz || meta.isAnamnez || meta.revisedTo) birimPrim = 0;
        else if (m.isDeliveryStage && teslimDurumu !== 'Teslim Edildi') birimPrim = 0;
        else {
          const unit = getToothBasedUnitPrim(islem, rec.disNo, getSelectedToothCount(rec.disNo) || 1, tarifeList);
          birimPrim = unit !== null ? unit : 0;
        }
        birimUcret = meta.isAnamnez || meta.revisedTo ? 0 : getProcedureDefaultFee(islem, tarifeList);
      }

      const res = await updateRecord({
        id: rec.id,
        tarih,
        saat,
        hasta: rec.hasta,
        doktorId,
        disNo: rec.disNo || '',
        islem,
        adet: Math.max(1, Number(rec.adet) || 1),
        birimPrim,
        birimUcret,
        not,
        skipNoteFormat: true,
        teslimDurumu,
        simantasyonDurumu,
        labAction: '',
        teslimFormu: '',
      });
      const kanal = String(res?.message || '').match(/\d+ kanal adımı[^.]*\./);
      if (kanal) ekMesajlar.add('Eksik kanal adımları eklendi.');
      ok += 1;
    } catch (err) {
      hatalar.push(`${rec.islem}${rec.disNo ? ` (${rec.disNo})` : ''}: ${err.message || err}`);
    }
  }
  return {
    success: hatalar.length === 0,
    count: ok,
    errors: hatalar,
    message:
      `${ok} kayıt güncellendi.` +
      (ekMesajlar.size ? ` ${[...ekMesajlar].join(' ')}` : '') +
      (hatalar.length ? ` ${hatalar.length} kayıt güncellenemedi.` : ''),
  };
}

/** Dentin provasıyla aynı gün eklenmiş teslim aşaması kaydını bulur */
async function findDeliveryFollowUpRecord({ hasta, tarih, followUpIslem, excludeId = null }) {
  if (!hasta || !tarih || !followUpIslem) return null;
  const { data } = await supabase
    .from(kayitOkumaTablosu())
    .select('id, islem, tarih, not_text')
    .ilike('hasta', escapeLikePattern(hasta))
    .eq('tarih', tarih)
    .eq('islem', followUpIslem);
  return (data || []).find((r) => String(r.id) !== String(excludeId)) || null;
}

export async function reviseRecord(payload) {
  const oldRecord = payload?.oldRecord;
  if (!oldRecord?.id) throw new Error('Revize edilecek kayıt bulunamadı.');

  const newIslem = String(payload?.newIslem || '').trim();
  const newTarih = String(payload?.newTarih || '').trim();
  const newSaat = String(payload?.newSaat || '').trim();
  const newBirimPrim = Number(payload?.newBirimPrim);
  const newBirimUcret = Math.max(0, Number(payload?.newBirimUcret ?? oldRecord.birimUcret ?? 0));
  const newDoktorId = String(payload?.doktorId ?? oldRecord.doktorId ?? '').trim() || null;
  const adet = Math.max(1, Number(oldRecord.adet) || 1);

  if (!newIslem) throw new Error('Lütfen yeni işlemi seçiniz.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(newTarih)) throw new Error('Lütfen geçerli bir yeni tarih seçiniz.');
  if (Number.isNaN(newBirimPrim) || newBirimPrim < 0) throw new Error('Geçerli bir yeni prim tutarı giriniz.');

  // Revize edilen eski kayıt kurala girmez; yeni kayıt yeni tarihte kontrol edilir
  await assertKanalAraSeansAyniGun({
    hasta: oldRecord.hasta,
    tarih: newTarih,
    disNo: oldRecord.disNo,
    islem: newIslem,
    excludeRecordIds: [oldRecord.id],
  });

  const kanalUstuEval = await validateKanalUstuDolguContext({
    hasta: oldRecord.hasta,
    disNo: oldRecord.disNo,
    islem: newIslem,
    excludeRecordId: oldRecord.id,
    primsiz: newBirimPrim === 0,
    anamnez: false,
  });
  const effectiveNewBirimPrim =
    kanalUstuEval?.primBlocked || (await primsizDonemdeMi(newDoktorId, newTarih)) ? 0 : newBirimPrim;

  const oldMeta = parseNoteMetadata(oldRecord.not);
  const oldUpdatedNot = buildNoteWithTags({
    not: oldMeta.cleanNote,
    isPrimsiz: oldMeta.isPrimsiz,
    isArsiv: oldMeta.isArsiv,
    implantBrand: oldMeta.implantBrand,
    isTarihBelirsiz: oldMeta.isTarihBelirsiz,
    teslimFormu: oldMeta.teslimFormu,
    revisedTo: newIslem,
  });

  // Sıfırlanan satır geri yüklenebilsin diye önce veritabanındaki hâli okunur
  const { data: eskiSatir, error: eskiErr } = await supabase
    .from('kayitlar')
    .select('birim_prim, toplam_prim, birim_ucret, toplam_ucret, not_text')
    .eq('id', oldRecord.id)
    .single();
  if (eskiErr) throw eskiErr;

  const { data: updRows, error: updErr } = await supabase
    .from('kayitlar')
    .update({
      birim_prim: 0,
      toplam_prim: 0,
      birim_ucret: 0,
      toplam_ucret: 0,
      not_text: oldUpdatedNot,
    })
    .eq('id', oldRecord.id)
    .select('id');
  if (updErr) throw updErr;
  // Yetki yoksa eski kayıt sıfırlanmaz; yeni kayıt eklenirse prim iki kez yazılırdı
  if (!updRows?.length) throw new Error(YETKI_YOK_MESAJI);

  const oldDateStr = formatDateTR(oldRecord.tarih, oldRecord.not);
  const newNot = `Önceki işlem (${oldRecord.islem} - ${oldDateStr}) dönüştürüldü`;
  const newTeslim = newIslem.toLocaleLowerCase('tr-TR').includes('kanal dolumu') ? 'Kanal Tamamlandı' : '';

  const { data: inserted, error: insErr } = await supabase
    .from('kayitlar')
    .insert({
      tarih: newTarih,
      saat: newSaat,
      hasta: oldRecord.hasta,
      doktor_id: newDoktorId,
      dis_no: oldRecord.disNo || '',
      islem: newIslem,
      kategori: detectProcedureMeta(newIslem).kategori,
      adet,
      birim_prim: effectiveNewBirimPrim,
      toplam_prim: adet * effectiveNewBirimPrim,
      birim_ucret: newBirimUcret,
      toplam_ucret: adet * newBirimUcret,
      not_text: newNot,
      teslim_durumu: newTeslim,
      simantasyon_durumu: '',
    })
    .select('*')
    .single();
  if (insErr) {
    const { error: geriErr } = await supabase.from('kayitlar').update(eskiSatir).eq('id', oldRecord.id);
    if (geriErr) {
      throw new Error(
        `Yeni işlem kaydedilemedi ve eski kaydın tutarları geri yüklenemedi. "${oldRecord.islem}" kaydının prim ve ücretini kontrol edin. (${insErr.message})`
      );
    }
    throw insErr;
  }

  const savedNewRecord = mapRecordRow(inserted);
  await syncRecordToAppointment(savedNewRecord, 30);
  const kanalAdim = await ensureKanalOnAdimlariSafe({
    hasta: oldRecord.hasta,
    disNo: oldRecord.disNo || '',
    islem: newIslem,
  });

  return {
    success: true,
    message: [
      `İşlem "${newIslem}" olarak revize edildi.`,
      primOnayaDustu(effectiveNewBirimPrim, savedNewRecord.toplamPrim) ? PRIM_ONAY_MESAJI : '',
      kanalAdim?.message,
    ].filter(Boolean).join(' '),
    record: savedNewRecord,
  };
}

/** Toplu silme: seçili kayıtları tek tek siler (yetkisi olmayan / bulunamayan kayıt hata listesine yazılır). */
export async function bulkDeleteRecords(records = []) {
  const list = (records || []).filter((r) => r?.id);
  if (list.length === 0) throw new Error('Silinecek kayıt seçilmedi.');
  let ok = 0;
  const hatalar = [];
  for (const rec of list) {
    try {
      await deleteByIdChecked('kayitlar', rec.id);
      ok += 1;
    } catch (err) {
      hatalar.push(`${rec.islem}${rec.disNo ? ` (${rec.disNo})` : ''}: ${err.message || err}`);
    }
  }
  return {
    success: hatalar.length === 0,
    count: ok,
    errors: hatalar,
    message: `${ok} kayıt silindi.` + (hatalar.length ? ` ${hatalar.length} kayıt silinemedi.` : ''),
  };
}

export async function deleteRecord(id) {
  if (!id) throw new Error('Silinecek kayıt ID bilgisi eksik.');
  await deleteByIdChecked('kayitlar', id);
  return { success: true, message: 'Kayıt başarıyla silindi.' };
}

// ---------------------------------------------------------------------------
// DEĞİŞİKLİK TALEPLERİ (doktorun geçmiş kayıt düzenleme / silme talebi)
// ---------------------------------------------------------------------------

const TALEP_ALAN_ETIKETLERI = {
  tarih: 'Tarih',
  saat: 'Saat',
  hasta: 'Hasta',
  dis_no: 'Diş No',
  islem: 'İşlem',
  kategori: 'Kategori',
  adet: 'Adet',
  birim_prim: 'Birim Prim',
  toplam_prim: 'Toplam Prim',
  birim_ucret: 'Birim Ücret',
  toplam_ucret: 'Toplam Ücret',
  not_text: 'Not',
  teslim_durumu: 'Teslim Durumu',
  simantasyon_durumu: 'Simantasyon',
};

export function getChangeRequestFieldLabel(key) {
  return TALEP_ALAN_ETIKETLERI[key] || key;
}

// Düzenleme formundaki değerlerden yalnızca DEĞİŞEN alanları çıkarır.
function buildRecordChangePatch(record, payload) {
  const tarih = String(payload?.tarih || '').trim();
  const adet = Number(payload?.adet) || 0;
  const birimPrim = Number(payload?.birimPrim) || 0;
  const birimUcret = Math.max(0, Number(payload?.birimUcret || 0));
  const islem = String(payload?.islem || '').trim();
  const next = {
    tarih,
    saat: tarih === 'Belirsiz' ? '' : String(payload?.saat || '').trim(),
    hasta: String(payload?.hasta || '').trim(),
    dis_no: String(payload?.disNo || '').trim(),
    islem,
    kategori: detectProcedureMeta(islem).kategori,
    adet,
    birim_prim: birimPrim,
    toplam_prim: roundCurrency(adet * birimPrim),
    birim_ucret: birimUcret,
    toplam_ucret: adet * birimUcret,
    not_text: String(payload?.not || '').trim(),
    teslim_durumu: String(payload?.teslimDurumu || '').trim(),
    simantasyon_durumu: String(payload?.simantasyonDurumu || '').trim(),
  };
  const current = {
    tarih: record.tarih || '',
    saat: record.saat || '',
    hasta: record.hasta || '',
    dis_no: record.disNo || '',
    islem: record.islem || '',
    kategori: record.kategori || '',
    adet: Number(record.adet) || 0,
    birim_prim: Number(record.birimPrim) || 0,
    toplam_prim: Number(record.toplamPrim) || 0,
    birim_ucret: Number(record.birimUcret) || 0,
    toplam_ucret: Number(record.toplamUcret) || 0,
    not_text: record.not || '',
    teslim_durumu: record.teslimDurumu || '',
    simantasyon_durumu: record.simantasyonDurumu || '',
  };
  const patch = {};
  Object.keys(next).forEach((k) => {
    if (String(next[k]) !== String(current[k])) patch[k] = next[k];
  });
  // Kategori yalnızca işlemle birlikte değişir
  if (!('islem' in patch)) delete patch.kategori;
  return patch;
}

export async function createRecordChangeRequest({ record, payload = null, islem = 'guncelle', aciklama = '' }) {
  if (!record?.id) throw new Error('Kayıt bilgisi eksik.');
  let yeniDeger = null;
  if (islem === 'guncelle') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(payload?.tarih || '')) && String(payload?.tarih || '') !== 'Belirsiz') {
      throw new Error('Geçerli bir tarih seçiniz.');
    }
    yeniDeger = buildRecordChangePatch(record, payload);
    if (Object.keys(yeniDeger).length === 0) throw new Error('Kayıtta değişiklik yapılmadı.');
  }
  const { error } = await supabase.from('degisiklik_talepleri').insert({
    kayit_id: record.id,
    islem,
    yeni_deger: yeniDeger,
    aciklama: String(aciklama || '').trim(),
  });
  if (error) {
    if (error.code === '23505') throw new Error('Bu kayıt için zaten onay bekleyen bir talebiniz var.');
    throw error;
  }
  return {
    success: true,
    message:
      islem === 'sil'
        ? 'Silme talebi yöneticinin onayına gönderildi.'
        : 'Değişiklik talebi yöneticinin onayına gönderildi.',
  };
}

function mapChangeRequestRow(row) {
  return {
    id: row.id,
    doktorId: row.doktor_id || '',
    kayitId: row.kayit_id,
    islem: row.islem,
    eskiDeger: row.eski_deger || {},
    yeniDeger: row.yeni_deger || {},
    aciklama: row.aciklama || '',
    durum: row.durum,
    yoneticiNotu: row.yonetici_notu || '',
    kararTarihi: row.karar_tarihi || '',
    createdAt: row.created_at || '',
  };
}

export async function getChangeRequests({ durum = '' } = {}) {
  let query = supabase.from('degisiklik_talepleri').select('*').order('created_at', { ascending: false }).limit(200);
  if (durum) query = query.eq('durum', durum);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map(mapChangeRequestRow);
}

export async function getPendingChangeRequestCount() {
  const { count, error } = await supabase
    .from('degisiklik_talepleri')
    .select('id', { count: 'exact', head: true })
    .eq('durum', 'bekliyor');
  if (error) throw error;
  return count || 0;
}

export async function cancelChangeRequest(id) {
  const { data, error } = await supabase
    .from('degisiklik_talepleri')
    .update({ durum: 'iptal' })
    .eq('id', id)
    .eq('durum', 'bekliyor')
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Talep iptal edilemedi (zaten sonuçlanmış olabilir).');
  return { success: true, message: 'Talep iptal edildi.' };
}

// Randevu satırında da duran kayıt alanları: talep bunlardan birini değiştirdiyse randevu da güncellenir
const RANDEVU_ALANLARI = ['tarih', 'saat', 'hasta', 'islem', 'dis_no'];

export async function decideChangeRequest(id, onay, not = '') {
  let eski = null;
  if (onay) {
    const { data: talep, error: talepErr } = await supabase
      .from('degisiklik_talepleri')
      .select('kayit_id, islem, yeni_deger')
      .eq('id', id)
      .single();
    if (talepErr) throw talepErr;
    if (talep.islem === 'guncelle' && RANDEVU_ALANLARI.some((k) => k in (talep.yeni_deger || {}))) {
      const { data, error: kayitErr } = await supabase
        .from('kayitlar')
        .select('*')
        .eq('id', talep.kayit_id)
        .maybeSingle();
      if (kayitErr) throw kayitErr;
      eski = data;
    }
  }
  const { error } = await supabase.rpc('degisiklik_talebi_karar', {
    p_talep_id: id,
    p_onay: Boolean(onay),
    p_not: String(not || ''),
  });
  if (error) throw error;
  if (eski) {
    const { data: yeni } = await supabase.from('kayitlar').select('*').eq('id', eski.id).maybeSingle();
    if (yeni) await duzenlenenKaydiRandevuyaIsle(yeni, eski);
  }
  return { success: true, message: onay ? 'Talep onaylandı ve kayda işlendi.' : 'Talep reddedildi.' };
}

// ---------------------------------------------------------------------------
// DOKTOR GİRİŞ HESAPLARI (yalnızca yönetici; sunucu tarafı: Edge Function "doktor-hesap")
// ---------------------------------------------------------------------------

async function callDoctorAccountFn(body) {
  const { data, error } = await supabase.functions.invoke('doktor-hesap', { body });
  if (error) {
    let message = error.message || 'Hesap işlemi başarısız oldu.';
    try {
      const ctx = await error.context?.json?.();
      if (ctx?.error) message = ctx.error;
    } catch {
      /* gövde okunamadı */
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function listDoctorAccounts() {
  const res = await callDoctorAccountFn({ action: 'list' });
  return res?.accounts || [];
}

export async function createDoctorAccount({ doktorId, email, password }) {
  return callDoctorAccountFn({ action: 'create', doktor_id: doktorId, email, password });
}

export async function setDoctorAccountPassword({ authUserId, password }) {
  return callDoctorAccountFn({ action: 'set_password', auth_user_id: authUserId, password });
}

export async function setDoctorAccountActive({ authUserId, aktif }) {
  return callDoctorAccountFn({ action: 'set_active', auth_user_id: authUserId, aktif: Boolean(aktif) });
}

export async function deleteDoctorAccount({ authUserId }) {
  return callDoctorAccountFn({ action: 'delete', auth_user_id: authUserId });
}

// ---------------------------------------------------------------------------
// ÖDEMELER (HASTA ÖDEME KARTI / CARİ & TAHSİLAT)
// ---------------------------------------------------------------------------

function parsePaymentFields(payload, defaultTarih = '') {
  // Ödemeler hekime bağlanmaz (klinik kararı); doktor_id her zaman boş yazılır.
  const doktorId = null;
  // Günü bilinmeyen satır boş tarihle yazılır: kartta en üste gelir, hiçbir ayın tahsilatına girmez.
  const tarihBelirsiz = Boolean(payload?.tarihBelirsiz);
  const tarih = tarihBelirsiz ? '' : String(payload?.tarih || '').trim() || defaultTarih;
  const rawToplam =
    payload?.toplamTutar === '' || payload?.toplamTutar === undefined || payload?.toplamTutar === null
      ? 0
      : Number(payload.toplamTutar);
  const rawTutar =
    payload?.tutar === '' || payload?.tutar === undefined || payload?.tutar === null
      ? 0
      : Number(payload.tutar);
  const toplamTutar = roundCurrency(rawToplam);
  const tutar = roundCurrency(rawTutar);
  const odemeYontemi = String(payload?.odemeYontemi || 'Nakit').trim() || 'Nakit';
  const aciklama = packAciklamaWithFallbackToplam(payload?.aciklama || '', 0);

  // Tarihi tam bilinmeyen ödemeler: `tarih` aralığın başlangıcı, `tarihBitis` sonu.
  let tarihBitis = tarihBelirsiz ? '' : String(payload?.tarihBitis || '').trim();

  if (!tarihBelirsiz && !/^\d{4}-\d{2}-\d{2}$/.test(tarih)) {
    throw new Error('Geçerli bir ödeme tarihi seçiniz.');
  }
  if (tarihBitis) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tarihBitis)) {
      throw new Error('Geçerli bir bitiş tarihi seçiniz.');
    }
    if (tarihBitis < tarih) {
      throw new Error('Bitiş tarihi başlangıç tarihinden önce olamaz.');
    }
    if (tarihBitis === tarih) tarihBitis = '';
  }
  // Eksi toplam: vazgeçilen tedavi / indirim (kart toplamını düşürür).
  if (Number.isNaN(rawToplam) || !Number.isFinite(rawToplam)) {
    throw new Error('Geçerli bir toplam tutar giriniz.');
  }
  if (Number.isNaN(rawTutar) || tutar < 0) {
    throw new Error('Ödenen tutar 0 veya daha büyük olmalıdır.');
  }
  if (toplamTutar === 0 && tutar <= 0) {
    throw new Error('Lütfen en az bir tutar (Toplam veya Ödenen) giriniz.');
  }

  return { doktorId, tarih, tarihBitis, toplamTutar, tutar, odemeYontemi, aciklama };
}

function isMissingTarihBitisError(error) {
  return isMissingColumnOrTableError(error, 'tarih_bitis');
}

function tarihBitisMissingError() {
  return new Error(
    'Veritabanında "tarih_bitis" sütunu yok. Tarih aralıklı ödeme için supabase_odeme_karti_v2.sql çalıştırılmalı.'
  );
}

export async function addPayment(payload) {
  const hasta = String(payload?.hasta || '').trim();
  if (!hasta) throw new Error('Hasta adı boş bırakılamaz.');
  const { doktorId, tarih, tarihBitis, toplamTutar, tutar, odemeYontemi, aciklama } = parsePaymentFields(
    payload,
    toIsoDateLocal(new Date())
  );

  const basePayload = {
    hasta,
    doktor_id: doktorId,
    tarih,
    tutar,
    odeme_yontemi: odemeYontemi,
    aciklama,
  };
  // Sütun henüz yoksa aralıksız kayıtlar eski şemayla da kaydedilebilsin.
  if (tarihBitis) basePayload.tarih_bitis = tarihBitis;
  if (payload?.ortoTur) basePayload.orto_tur = payload.ortoTur;

  let { data, error } = await supabase
    .from('odemeler')
    .insert({ ...basePayload, toplam_tutar: toplamTutar })
    .select('*')
    .single();

  if (error && isMissingTarihBitisError(error)) throw tarihBitisMissingError();

  if (error && isMissingColumnOrTableError(error, 'toplam_tutar')) {
    const fallbackRes = await supabase
      .from('odemeler')
      .insert({
        ...basePayload,
        aciklama: packAciklamaWithFallbackToplam(aciklama, toplamTutar),
      })
      .select('*')
      .single();
    data = fallbackRes.data;
    error = fallbackRes.error;
  }

  if (error) throw error;

  await ensurePatientExists(hasta).catch(() => {});
  // Gerçek tahsilat: bekleyen teklif otomatik "kabul" sayılır (günü bilinmeyen eski ödeme teklifi kapatmaz).
  const teklifKabul = tarih && tutar > 0 && payload?.ortoTur !== 'orto_devir' ? await autoKabulTeklifSafe(hasta, tarih) : null;

  let message;
  if (toplamTutar < 0) {
    message = `Kart toplamı ${Math.abs(toplamTutar)} ₺ düşürüldü.`;
  } else if (toplamTutar > 0 && tutar > 0) {
    message = `Toplam ${toplamTutar} ₺ ve ${tutar} ₺ ödeme kartı satırı kaydedildi.`;
  } else if (toplamTutar > 0) {
    message = `Toplam tutar (${toplamTutar} ₺) ödeme kartına eklendi.`;
  } else {
    message = `${tutar} ₺ ödeme kaydedildi.`;
  }

  if (teklifKabul) message += ` ${teklifKabul.mesaj}`;

  return {
    success: true,
    message,
    payment: mapPaymentRow(data),
    teklifKabul,
  };
}

export async function updatePayment(id, payload) {
  if (!id) throw new Error('Güncellenecek ödeme kartı satırı ID eksik.');
  const { doktorId, tarih, tarihBitis, toplamTutar, tutar, odemeYontemi, aciklama } =
    parsePaymentFields(payload);

  const basePayload = {
    doktor_id: doktorId,
    // Ortak hesapta satır başka üyeye aktarılabilir.
    ...(String(payload?.hasta || '').trim() ? { hasta: String(payload.hasta).trim() } : {}),
    tarih,
    tarih_bitis: tarihBitis,
    tutar,
    odeme_yontemi: odemeYontemi,
    aciklama,
    ...(payload?.ortoTur !== undefined ? { orto_tur: payload.ortoTur } : {}),
  };

  let { data, error } = await supabase
    .from('odemeler')
    .update({ ...basePayload, toplam_tutar: toplamTutar })
    .eq('id', id)
    .select('*')
    .single();

  if (error && isMissingTarihBitisError(error)) {
    if (tarihBitis) throw tarihBitisMissingError();
    delete basePayload.tarih_bitis;
    ({ data, error } = await supabase
      .from('odemeler')
      .update({ ...basePayload, toplam_tutar: toplamTutar })
      .eq('id', id)
      .select('*')
      .single());
  }

  if (error && isMissingColumnOrTableError(error, 'toplam_tutar')) {
    const fallbackRes = await supabase
      .from('odemeler')
      .update({
        ...basePayload,
        aciklama: packAciklamaWithFallbackToplam(aciklama, toplamTutar),
      })
      .eq('id', id)
      .select('*')
      .single();
    data = fallbackRes.data;
    error = fallbackRes.error;
  }

  if (error) throw error;
  return {
    success: true,
    message: 'Ödeme kartı satırı güncellendi.',
    payment: mapPaymentRow(data),
  };
}

export async function deletePayment(id) {
  if (!id) throw new Error('Silinecek ödeme ID eksik.');
  await deleteByIdChecked('odemeler', id);
  return { success: true, message: 'Ödeme kaydı silindi.' };
}

// ---------------------------------------------------------------------------
// TEDAVİ PLANLARI
// ---------------------------------------------------------------------------

const ACTIVE_PLAN_STATUSES = ['Planlandı', 'Onaylandı'];

async function getPlanMergeTarife() {
  try {
    return await ensureDefaultTarife();
  } catch {
    return [];
  }
}

/** Hastanın aktif (Planlandı / Onaylandı) plan kalemleri — birleştirme adayları */
async function fetchActivePlanRowsForMerge(hasta) {
  const target = String(hasta || '').trim();
  if (!target) return [];
  const targetLower = target.toLocaleLowerCase('tr-TR');
  const { data, error } = await supabase
    .from('tedavi_planlari')
    .select('*')
    .ilike('hasta', escapeLikePattern(target))
    .in('durum', ACTIVE_PLAN_STATUSES)
    .order('created_at', { ascending: true })
    .order('id');
  if (error) throw error;
  return (data || [])
    .filter((r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === targetLower)
    .map(mapTreatmentPlanRow);
}

/** Plan kalemi (mapTreatmentPlanRow biçiminde) → birleştirme için karşılaştırılabilir taslak */
function planDraftFromRow(row) {
  return {
    id: row.id ?? null,
    hasta: row.hasta,
    doktorId: row.doktor_id || '',
    tarih: row.tarih || '',
    disNo: row.dis_no || '',
    islem: row.islem,
    adet: Number(row.adet) || 1,
    birimUcret: Number(row.birim_ucret) || 0,
    durum: row.durum || 'Planlandı',
    secenek: row.secenek || '',
    not: row.not_text || '',
    createdAt: row.created_at || new Date().toISOString(),
  };
}

/** İki plan kalemini birleştirir; mevcut kalemin DB güncelleme alanlarını döner. */
function mergePlanDrafts(existing, incoming, tarife) {
  const merged = mergeDisNoTexts(existing.disNo, incoming.disNo);
  const adet = computeMergedPlanAdet({
    islem: existing.islem,
    tarife,
    teethCount: merged.teethCount,
    adetler: [existing.adet, incoming.adet],
  });
  const birimUcret = Number(existing.birimUcret) || 0;
  return {
    ...existing,
    disNo: merged.disNo,
    adet,
    doktorId: existing.doktorId || incoming.doktorId || '',
    not: mergePlanNotes(existing.not, incoming.not),
    birimUcret,
    toplamUcret: adet * birimUcret,
  };
}

const planDraftToDbPatch = (d) => ({
  doktor_id: d.doktorId || null,
  dis_no: d.disNo,
  adet: d.adet,
  birim_ucret: d.birimUcret,
  toplam_ucret: d.adet * d.birimUcret,
  not_text: d.not,
});

/**
 * Yeni plan satırlarını (DB biçimi) önce kendi aralarında, sonra hastanın aynı gün + aynı işlemli
 * aktif kalemleriyle birleştirir. { updates: [{ id, draft }], inserts: [row] } döner.
 */
async function resolvePlanMerges(rows) {
  const tarife = await getPlanMergeTarife();
  const nowIso = new Date().toISOString();
  // 1) Gelen kalemler kendi aralarında
  const incoming = [];
  rows.forEach((row) => {
    const draft = { ...planDraftFromRow(row), createdAt: nowIso };
    const hit = incoming.find((d) => d.hasta === draft.hasta && canMergePlanItems(d, draft));
    if (hit) Object.assign(hit, mergePlanDrafts(hit, draft, tarife));
    else incoming.push(draft);
  });

  // 2) Veritabanındaki aktif kalemlerle
  const existingByHasta = new Map();
  const updates = new Map(); // id → draft
  const inserts = [];
  for (const draft of incoming) {
    const activeDurum = ACTIVE_PLAN_STATUSES.includes(draft.durum);
    let target = null;
    if (activeDurum) {
      if (!existingByHasta.has(draft.hasta)) {
        existingByHasta.set(draft.hasta, await fetchActivePlanRowsForMerge(draft.hasta));
      }
      const list = existingByHasta.get(draft.hasta);
      target = list.find((p) => canMergePlanItems(updates.get(p.id) || p, draft)) || null;
    }
    if (target) {
      const base = updates.get(target.id) || target;
      updates.set(target.id, mergePlanDrafts(base, draft, tarife));
    } else {
      inserts.push({
        hasta: draft.hasta,
        doktor_id: draft.doktorId || null,
        tarih: draft.tarih,
        dis_no: draft.disNo,
        islem: draft.islem,
        adet: draft.adet,
        birim_ucret: draft.birimUcret,
        toplam_ucret: draft.adet * draft.birimUcret,
        durum: draft.durum,
        secenek: draft.secenek,
        not_text: draft.not,
      });
    }
  }
  return { updates: [...updates.entries()].map(([id, draft]) => ({ id, draft })), inserts };
}

async function applyPlanMerges({ updates, inserts }) {
  const updated = [];
  for (const u of updates) {
    const { data, error } = await supabase
      .from('tedavi_planlari')
      .update(planDraftToDbPatch(u.draft))
      .eq('id', u.id)
      .select('*')
      .single();
    if (error) throw error;
    updated.push(mapTreatmentPlanRow(data));
  }
  let inserted = [];
  if (inserts.length > 0) {
    const { data, error } = await supabase.from('tedavi_planlari').insert(inserts).select('*');
    if (error) throw error;
    inserted = (data || []).map(mapTreatmentPlanRow);
  }
  return { updated, inserted };
}

/**
 * Daha önce bir seçenek kabul edilmişse yeni seçenekli plan sıfırdan başlar: seçim boşaltılınca veritabanı eski
 * etiketleri kapatır, kabul edilen seçeneğin kalemleri ortak olur (supabase_plan_secenekleri.sql).
 */
async function eskiSecenekleriKapat(hasta) {
  const row = await findPatientRowByName(hasta);
  if (!row?.teklif_secilen) return;
  const { error } = await supabase.from('hastalar').update({ teklif_secilen: null }).eq('id', row.id);
  if (error) throw error;
}

export async function addTreatmentPlanItem(payload) {
  const hasta = String(payload?.hasta || '').trim();
  const doktorId = String(payload?.doktorId || '').trim() || null;
  const tarih = String(payload?.tarih || '').trim();
  const disNo = String(payload?.disNo || '').trim();
  const islem = String(payload?.islem || '').trim();
  const adet = Math.max(1, Number(payload?.adet) || 1);
  const birimUcret = Math.max(0, Number(payload?.birimUcret) || 0);
  const durum = String(payload?.durum || 'Planlandı').trim();
  const secenek = String(payload?.secenek || '');
  const not = formatClinicalNote(payload?.not);

  if (!hasta) throw new Error('Hasta adı boş bırakılamaz.');
  if (!islem) throw new Error('Lütfen planlanacak işlemi seçiniz.');
  if (secenek) await eskiSecenekleriKapat(hasta);

  await validateKanalUstuDolguContext({
    hasta,
    disNo,
    islem,
    requirePrimSplitCheck: false,
  });

  // Aynı gün + aynı işlem aktif kalem varsa yeni satır açılmaz, mevcut kalem genişletilir
  const merges = await resolvePlanMerges([
    {
      hasta,
      doktor_id: doktorId,
      tarih,
      dis_no: disNo,
      islem,
      adet,
      birim_ucret: birimUcret,
      durum,
      secenek,
      not_text: not,
    },
  ]);
  const { updated, inserted } = await applyPlanMerges(merges);
  if (updated.length > 0) {
    return {
      success: true,
      merged: true,
      message: `"${islem}" aynı günkü plan kalemiyle birleştirildi.`,
      item: updated[0],
    };
  }
  return {
    success: true,
    message: `"${islem}" tedavi planına eklendi.`,
    item: inserted[0],
  };
}

export async function addTreatmentPlanItemsBatch(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Planlanacak işlem bulunamadı.');
  }

  const rows = items.map((payload) => {
    const hasta = String(payload?.hasta || '').trim();
    const doktorId = String(payload?.doktorId || '').trim() || null;
    const tarih = String(payload?.tarih || '').trim();
    const disNo = String(payload?.disNo || '').trim();
    const islem = String(payload?.islem || '').trim();
    const adet = Math.max(1, Number(payload?.adet) || 1);
    const birimUcret = Math.max(0, Number(payload?.birimUcret) || 0);
    const durum = String(payload?.durum || 'Planlandı').trim() || 'Planlandı';
    const not = formatClinicalNote(payload?.not);

    if (!hasta) throw new Error('Hasta adı boş bırakılamaz.');
    if (!islem) throw new Error('Lütfen planlanacak işlemi seçiniz.');

    return {
      hasta,
      doktor_id: doktorId,
      tarih,
      dis_no: disNo,
      islem,
      adet,
      birim_ucret: birimUcret,
      toplam_ucret: adet * birimUcret,
      durum,
      secenek: String(payload?.secenek || ''),
      not_text: not,
    };
  });
  if (rows.some((r) => r.secenek)) await eskiSecenekleriKapat(rows[0].hasta);

  for (const row of rows) {
    if (isKanalUstuDolguProcedure(row.islem)) {
      await validateKanalUstuDolguContext({
        hasta: row.hasta,
        disNo: row.dis_no,
        islem: row.islem,
        requirePrimSplitCheck: false,
      });
    }
  }

  // Aynı gün + aynı işlem: gelen kalemler kendi aralarında ve mevcut aktif kalemlerle birleştirilir
  const merges = await resolvePlanMerges(rows);
  const { updated, inserted } = await applyPlanMerges(merges);
  const mapped = [...updated, ...inserted];
  const parts = [];
  if (inserted.length) parts.push(`${inserted.length} kalem tedavi planına eklendi`);
  if (updated.length) parts.push(`${updated.length} kalem aynı günkü plan kalemiyle birleştirildi`);
  return {
    success: true,
    message: `${parts.join(', ') || 'Tedavi planı güncellendi'}.`,
    items: mapped,
  };
}

export async function updateTreatmentPlanItem(id, payload) {
  if (!id) throw new Error('Güncellenecek plan kalemi bulunamadı.');
  const hasta = String(payload?.hasta || '').trim();
  const doktorId = String(payload?.doktorId || '').trim() || null;
  const tarih = String(payload?.tarih || '').trim();
  const disNo = String(payload?.disNo || '').trim();
  const islem = String(payload?.islem || '').trim();
  const adet = Math.max(1, Number(payload?.adet) || 1);
  const birimUcret = Math.max(0, Number(payload?.birimUcret) || 0);
  const durum = String(payload?.durum || 'Planlandı').trim() || 'Planlandı';
  const not = formatClinicalNote(payload?.not);

  if (!islem) throw new Error('Lütfen planlanacak işlemi seçiniz.');

  if (isKanalUstuDolguProcedure(islem)) {
    await validateKanalUstuDolguContext({
      hasta,
      disNo,
      islem,
      requirePrimSplitCheck: false,
    });
  }

  if (payload?.secenek) await eskiSecenekleriKapat(hasta);
  const { data, error } = await supabase
    .from('tedavi_planlari')
    .update({
      doktor_id: doktorId,
      tarih,
      dis_no: disNo,
      islem,
      adet,
      birim_ucret: birimUcret,
      toplam_ucret: adet * birimUcret,
      durum,
      ...(payload?.secenek === undefined ? {} : { secenek: payload.secenek || '' }),
      ...(durum === 'İptal' ? {} : { secilmedi: false }),
      not_text: not,
    })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return mapTreatmentPlanRow(data);
}

export async function updateTreatmentPlanStatus(id, durum) {
  const { data, error } = await supabase
    .from('tedavi_planlari')
    .update(durum === 'İptal' ? { durum } : { durum, secilmedi: false })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return mapTreatmentPlanRow(data);
}

export async function deleteTreatmentPlanItem(id) {
  await deleteByIdChecked('tedavi_planlari', id);
  return { success: true, message: 'Plan kalemi silindi.' };
}

export async function completeTreatmentPlanItem(
  planItem,
  { doktorId, tarih, teslimDurumu: dentinTeslim = '', labAction = '', teslimFormu = '', dikis = null, cekimDoktorId = '', baslik = null } = {}
) {
  if (!planItem?.id) throw new Error('Plan kalemi bulunamadı.');
  // Ekran eski kalmış olabilir: başka yoldan tamamlanmış kalem için ikinci kayıt (ve prim) açılmaz
  const { data: guncelPlan, error: planErr } = await supabase
    .from('tedavi_planlari')
    .select('durum, tamamlanan_kayit_id')
    .eq('id', planItem.id)
    .maybeSingle();
  if (planErr) throw planErr;
  if (!guncelPlan) throw new Error('Plan kalemi bulunamadı (silinmiş olabilir). Listeyi yenileyin.');
  if (guncelPlan.durum === 'Tamamlandı') {
    throw new Error('Bu plan kalemi zaten tamamlanmış. Listeyi yenileyin.');
  }
  const tarifeList = await ensureDefaultTarife();
  const meta = detectProcedureMeta(planItem.islem, tarifeList);

  let teslimDurumu = '';
  if (meta.isDeliveryStage) teslimDurumu = 'Teslim Edildi';
  else if (meta.deliveryFollowUp) teslimDurumu = String(dentinTeslim || '').trim();
  else if (planItem.islem.toLocaleLowerCase('tr-TR').includes('kanal dolumu')) {
    teslimDurumu = 'Kanal Tamamlandı';
  }

  // Dentin provası teslim edildiyse: plandaki aynı malzemenin bekleyen teslim kalemi de tamamlanır,
  // ücreti teslim kaydına taşınır
  let followUpPlanItem = null;
  if (meta.deliveryFollowUp && teslimDurumu === 'Teslim Edildi') {
    const { data: planRows } = await supabase
      .from('tedavi_planlari')
      .select('*')
      .ilike('hasta', escapeLikePattern(String(planItem.hasta || '').trim()))
      .eq('islem', meta.deliveryFollowUp);
    followUpPlanItem =
      (planRows || [])
        .map(mapTreatmentPlanRow)
        .find((p) => p.id !== planItem.id && p.durum !== 'Tamamlandı' && p.durum !== 'İptal') || null;
  }

  // Birleştirilmiş işte kesilmiş diş de aynı adımla ilerler
  const birlikteDisler =
    (await getBirlikteAdaylari({ hasta: planItem.hasta, islem: planItem.islem, disNo: planItem.disNo })).varsayilan || [];
  const planNotu = planItem.not || 'Tedavi planından tamamlandı';

  const res = await addRecord({
    tarih: tarih || toIsoDateLocal(new Date()),
    saat: '',
    hasta: planItem.hasta,
    doktorId: doktorId || planItem.doktorId || '',
    disNo: planItem.disNo || '',
    islem: planItem.islem,
    adet: planItem.adet || 1,
    birimUcret:
      followUpPlanItem && Number(followUpPlanItem.birimUcret) > 0
        ? followUpPlanItem.birimUcret
        : planItem.birimUcret,
    not: birlikteDisler.length ? setBirlikteTag(planNotu, birlikteDisler) : planNotu,
    teslimDurumu,
    teslimFormu,
    labAction: meta.deliveryFollowUp ? labAction : '',
    dikis,
    cekimDoktorId,
    baslik,
    skipPlanSync: true,
  });

  // İşlem kaydı oluştu; plan kalemi kapanamazsa bir kez daha denenir. Yine olmazsa kullanıcı tekrar
  // "Tamamla" demesin diye (çift kayıt / çift prim) açıkça bildirilir.
  const planiKapat = async (id, kayitId) => {
    for (let deneme = 0; deneme < 2; deneme += 1) {
      const { error } = await supabase
        .from('tedavi_planlari')
        .update({ durum: 'Tamamlandı', tamamlanan_kayit_id: kayitId || null })
        .eq('id', id);
      if (!error) return null;
      if (deneme === 1) return error;
    }
    return null;
  };
  const kapatErr = await planiKapat(planItem.id, res.record?.id);
  const fuErr =
    followUpPlanItem && res.followUpRecord?.id ? await planiKapat(followUpPlanItem.id, res.followUpRecord.id) : null;
  if (kapatErr || fuErr) {
    throw Object.assign(
      new Error(
        `İşlem kaydedildi ama tedavi planı kalemi "Tamamlandı" yapılamadı (${(kapatErr || fuErr).message}). ` +
          'Tekrar tamamlamayın; plan kalemini düzenleyerek durumunu elle "Tamamlandı" yapın.'
      ),
      { kismi: true, result: res }
    );
  }

  return res;
}

// ---------------------------------------------------------------------------
// FİLMLER (STORAGE ADAPTER)
// ---------------------------------------------------------------------------

export { getSignedFilmUrls as getFilmSignedUrls };

export async function getFilms() {
  const [{ data, error }, patients] = await Promise.all([
    fetchAllRows(() => supabase.from('filmler').select('*').order('id')),
    readUniquePatients(),
  ]);
  if (error) throw error;

  const films = (data || [])
    .map(mapFilmRow)
    .sort((a, b) => {
      if (a.filmTarihi !== b.filmTarihi) return a.filmTarihi < b.filmTarihi ? -1 : 1;
      if (a.filmSaati !== b.filmSaati) return a.filmSaati < b.filmSaati ? -1 : 1;
      return a.yuklemeZamani < b.yuklemeZamani ? -1 : a.yuklemeZamani > b.yuklemeZamani ? 1 : 0;
    });

  return { films, patients };
}

async function uploadOptionalThumb(userId, blob, baseFileName) {
  try {
    const thumb = await createThumbnailJpeg(blob, 480, 0.72);
    if (!thumb?.blob) return '';
    const rand = Math.random().toString(36).slice(2, 7);
    const thumbRelPath = `${userId}/thumbs/${Date.now()}_${rand}_${baseFileName}`;
    const res = await uploadFilmFile({
      userId,
      storagePath: thumbRelPath,
      blob: thumb.blob,
      contentType: 'image/jpeg',
    });
    return res.storagePath || '';
  } catch {
    return '';
  }
}

export async function uploadFilm({
  hasta,
  doktorId = '',
  filmTarihi,
  filmSaati = '',
  filmTuru,
  disNo = '',
  not,
  blob,
  fileName,
  konsultasyonId = '',
}) {
  const cleanHasta = String(hasta || '').trim();
  const cleanDate = String(filmTarihi || '').trim();
  const rawTime = String(filmSaati || '').trim();
  const cleanTime = /^\d{2}:\d{2}/.test(rawTime) ? rawTime.slice(0, 5) : '';
  const cleanType = String(filmTuru || 'Panoramik').trim();
  const cleanDisNo = String(disNo || '').trim();
  const cleanNot = String(not || '').trim();
  const cleanDoktorId = String(doktorId || '').trim() || null;

  if (!cleanHasta) throw new Error('Hasta Adı boş bırakılamaz.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) throw new Error('Geçerli bir film tarihi seçiniz.');
  if (!blob) throw new Error('Lütfen bir film/radyografi görseli seçiniz.');

  // Konsültasyon kağıdı: belirtilmediyse hastanın en uygun konsültasyon kaydına otomatik bağla
  let linkedKons = null;
  if (cleanType === KONSULTASYON_KAGIDI) {
    linkedKons = String(konsultasyonId || '').trim()
      ? { id: String(konsultasyonId).trim() }
      : await findKonsultasyonForPaper(cleanHasta);
  }

  const user = await getCurrentUser();
  const safeBase = String(fileName || 'radyografi.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
  const safeFileName =
    safeBase.toLowerCase().endsWith('.jpg') || safeBase.toLowerCase().endsWith('.jpeg')
      ? safeBase
      : `${safeBase}.jpg`;
  const relativePath = `${getKlinikId(user.id)}/${Date.now()}_${safeFileName}`;

  const [uploadRes, thumbPath] = await Promise.all([
    uploadFilmFile({
      userId: getKlinikId(user.id),
      storagePath: relativePath,
      blob,
      contentType: 'image/jpeg',
    }),
    uploadOptionalThumb(getKlinikId(user.id), blob, safeFileName),
  ]);

  const { data: inserted, error: dbErr } = await supabase
    .from('filmler')
    .insert({
      hasta: cleanHasta,
      doktor_id: cleanDoktorId,
      film_tarihi: cleanDate,
      film_saati: cleanTime,
      film_turu: cleanType,
      dis_no: cleanDisNo,
      not_text: cleanNot,
      storage_provider: uploadRes.storageProvider,
      storage_path: uploadRes.storagePath,
      thumb_path: thumbPath,
      drive_file_id: uploadRes.driveFileId || '',
      ...(linkedKons ? { konsultasyon_id: linkedKons.id } : {}),
    })
    .select('*')
    .single();

  if (dbErr) {
    await deleteFilmFile({ storagePath: uploadRes.storagePath, thumbPath }).catch(() => {});
    throw dbErr;
  }

  await ensurePatientExists(cleanHasta, { doktorId: cleanDoktorId || '' });
  let message = 'Hasta filmi özel arşive kaydedildi.';
  if (cleanType === KONSULTASYON_KAGIDI) {
    message = linkedKons
      ? `Konsültasyon kağıdı yüklendi ve ${
          linkedKons.tarih ? `${formatDateTR(linkedKons.tarih)} tarihli ` : ''
        }${linkedKons.brans ? `${linkedKons.brans} ` : ''}konsültasyonuna işlendi.`
      : 'Konsültasyon kağıdı yüklendi. Hastanın kayıtlı konsültasyonu olmadığı için konsültasyon ekranında "bağlanmamış kağıt" olarak görünecek.';
  }
  return {
    success: true,
    message,
    film: mapFilmRow(inserted),
  };
}

// Hastanın konsültasyonları arasından kağıdın bağlanacağı kaydı seçer:
// henüz kağıdı olmayan en yeni konsültasyon; hepsinin kağıdı varsa en yenisi.
async function findKonsultasyonForPaper(hasta) {
  const name = String(hasta || '').trim();
  if (!name) return null;
  const { data, error } = await supabase
    .from('konsultasyonlar')
    .select('id, tarih, brans, created_at')
    .ilike('hasta', escapeLikePattern(name))
    .order('tarih', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(20);
  if (error || !data || data.length === 0) return null;
  const { data: papers } = await supabase
    .from('filmler')
    .select('konsultasyon_id')
    .in(
      'konsultasyon_id',
      data.map((k) => k.id)
    );
  const withPaper = new Set((papers || []).map((p) => p.konsultasyon_id));
  return data.find((k) => !withPaper.has(k.id)) || data[0];
}

export async function updateFilm(
  id,
  {
    hasta,
    doktorId = '',
    filmTarihi,
    filmSaati = '',
    filmTuru = 'Panoramik',
    disNo = '',
    not = '',
  } = {}
) {
  if (!id) throw new Error('Düzenlenecek film ID bilgisi eksik.');
  const cleanHasta = String(hasta || '').trim();
  const cleanDate = String(filmTarihi || '').trim();
  const rawTime = String(filmSaati || '').trim();
  const cleanTime = /^\d{2}:\d{2}/.test(rawTime) ? rawTime.slice(0, 5) : '';
  const cleanType = String(filmTuru || 'Panoramik').trim() || 'Panoramik';
  const cleanDisNo = String(disNo || '').trim();
  const cleanNot = String(not || '').trim();
  const cleanDoktorId = String(doktorId || '').trim() || null;

  if (!cleanHasta) throw new Error('Hasta Adı boş bırakılamaz.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) throw new Error('Geçerli bir film tarihi seçiniz.');

  // Konsültasyon kağıdı bağlantısı: tür değişirse kaldır; kağıda çevrildiyse ya da
  // hasta değiştiyse hastanın uygun konsültasyonuna yeniden bağla.
  let konsPatch = {};
  const { data: current } = await supabase
    .from('filmler')
    .select('konsultasyon_id, hasta')
    .eq('id', id)
    .maybeSingle();
  if (cleanType !== KONSULTASYON_KAGIDI) {
    if (current?.konsultasyon_id) konsPatch = { konsultasyon_id: null };
  } else if (!current?.konsultasyon_id || current.hasta !== cleanHasta) {
    const kons = await findKonsultasyonForPaper(cleanHasta);
    konsPatch = { konsultasyon_id: kons?.id || null };
  }

  const { data: updated, error } = await supabase
    .from('filmler')
    .update({
      hasta: cleanHasta,
      doktor_id: cleanDoktorId,
      film_tarihi: cleanDate,
      film_saati: cleanTime,
      film_turu: cleanType,
      dis_no: cleanDisNo,
      not_text: cleanNot,
      ...konsPatch,
    })
    .eq('id', id)
    .select('*')
    .maybeSingle();

  if (error) throw error;
  if (!updated) throw new Error(YETKI_YOK_MESAJI);

  await ensurePatientExists(cleanHasta, { doktorId: cleanDoktorId || '' });
  return {
    success: true,
    message: 'Film bilgileri güncellendi.',
    film: mapFilmRow(updated),
  };
}

export async function deleteFilm(id, storagePath, thumbPath = '') {
  if (!id) throw new Error('Silinecek film ID bilgisi eksik.');
  if (storagePath || thumbPath) {
    await deleteFilmFile({ storagePath, thumbPath }).catch(() => {});
  }
  await deleteByIdChecked('filmler', id);
  return { success: true, message: 'Film kaydı silindi.' };
}

export async function getPendingFilmInbox() {
  const { data, error } = await fetchAllRows(() =>
    supabase
      .from('film_gelen_kutusu')
      .select('*')
      .eq('durum', 'bekliyor')
      .order('film_tarihi', { ascending: false })
      .order('film_saati', { ascending: false })
      .order('created_at', { ascending: false })
  );
  if (error) throw error;
  return (data || []).map(mapPendingFilmRow);
}

export async function approvePendingFilm(
  inboxItem,
  {
    mode = 'new',
    existingHasta = '',
    newPatientProfile = {},
    filmTuru = '',
    disNo = '',
    filmTarihi = '',
    filmSaati = '',
    not = '',
    doktorId = '',
  } = {}
) {
  if (!inboxItem?.id) throw new Error('Onaylanacak film kaydı bulunamadı.');

  const cleanDoktorId = String(doktorId || '').trim() || null;
  let targetHasta = '';

  if (mode === 'existing') {
    targetHasta = String(existingHasta || '').trim();
    if (!targetHasta) throw new Error('Lütfen bağlanacak mevcut hastayı seçiniz.');
  } else {
    targetHasta = String(newPatientProfile?.hastaAdi || inboxItem.parsedName || '').trim();
    if (!targetHasta) throw new Error('Yeni hasta için Ad Soyad giriniz.');
    await savePatientProfile({
      hastaAdi: targetHasta,
      protokolNo: newPatientProfile?.protokolNo || '',
      telefon: newPatientProfile?.telefon || '',
      tcNo: newPatientProfile?.tcNo || '',
      dogumTarihi: newPatientProfile?.dogumTarihi || '',
      doktorId: cleanDoktorId || '',
      not: newPatientProfile?.not || '',
      doktorDegisimNotu: 'WhatsApp film onayı ile yeni hasta kaydı',
    });
  }

  const finalType = String(filmTuru || inboxItem.filmTuru || 'Panoramik').trim() || 'Panoramik';
  const finalDate =
    String(filmTarihi || inboxItem.filmTarihi || '').trim() || toIsoDateLocal(new Date());
  const rawTime = String(filmSaati ?? inboxItem.filmSaati ?? '').trim();
  const finalTime = /^\d{2}:\d{2}/.test(rawTime) ? rawTime.slice(0, 5) : '';
  const finalDisNo = String(disNo ?? inboxItem.disNo ?? '').trim();
  const baseNote = String(not ?? inboxItem.parsedNote ?? '').trim();
  const finalNote = baseNote;
  const linkedKons =
    finalType === KONSULTASYON_KAGIDI ? await findKonsultasyonForPaper(targetHasta) : null;

  const { data: insertedFilm, error: filmErr } = await supabase
    .from('filmler')
    .insert({
      hasta: targetHasta,
      doktor_id: cleanDoktorId,
      film_tarihi: finalDate,
      film_saati: finalTime,
      film_turu: finalType,
      dis_no: finalDisNo,
      not_text: finalNote,
      storage_provider: inboxItem.storageProvider || 'supabase',
      storage_path: inboxItem.storagePath,
      thumb_path: inboxItem.thumbPath || '',
      drive_file_id: '',
      ...(linkedKons ? { konsultasyon_id: linkedKons.id } : {}),
    })
    .select('*')
    .single();
  if (filmErr) throw filmErr;

  if (mode === 'existing') {
    await ensurePatientExists(targetHasta, { doktorId: cleanDoktorId || '' });
  }

  const { error: updErr } = await supabase
    .from('film_gelen_kutusu')
    .update({
      durum: 'onaylandi',
      linked_film_id: insertedFilm.id,
    })
    .eq('id', inboxItem.id);
  if (updErr) throw updErr;

  return {
    success: true,
    hastaAdi: targetHasta,
    film: mapFilmRow(insertedFilm),
    message: `Film "${targetHasta}" hastasına kaydedildi.`,
  };
}

export async function approvePendingFilmsBulk(
  pendingItems = [],
  existingPatients = [],
  onProgress = null
) {
  const sorted = [...(pendingItems || [])].sort((a, b) => {
    const dCmp = String(a.filmTarihi || '').localeCompare(String(b.filmTarihi || ''));
    if (dCmp !== 0) return dCmp;
    const tCmp = String(a.filmSaati || '').localeCompare(String(b.filmSaati || ''));
    if (tCmp !== 0) return tCmp;
    return String(a.createdAt || a.id || '').localeCompare(String(b.createdAt || b.id || ''));
  });

  const livePatients = [
    ...new Set((existingPatients || []).map((p) => String(p || '').trim()).filter(Boolean)),
  ];

  let approvedCount = 0;
  let mergedCount = 0;
  let createdCount = 0;
  let skippedCount = 0;
  let errorCount = 0;

  for (let i = 0; i < sorted.length; i += 1) {
    const item = sorted[i];
    const sourceText = item.parsedName || item.rawCaption || '';
    const matchRes = matchPatientName(sourceText, livePatients);
    const cleanName = String(matchRes?.parsed?.parsedName || item.parsedName || '').trim();

    // Aynı adlı birden fazla hasta varsa film elle onaylanır
    if (!cleanName || matchRes?.parsed?.isLikelyNoise || matchRes.ayniAdli) {
      skippedCount += 1;
      onProgress?.(i + 1, sorted.length);
      continue;
    }

    try {
      const isExisting = matchRes.action === 'auto_match' && Boolean(matchRes.matchedPatient);
      const targetHasta = isExisting ? matchRes.matchedPatient : cleanName;
      const noteText = String(item.parsedNote || matchRes?.parsed?.parsedNote || '').trim();

      await approvePendingFilm(item, {
        mode: isExisting ? 'existing' : 'new',
        existingHasta: targetHasta,
        newPatientProfile: { hastaAdi: targetHasta },
        filmTuru: item.filmTuru || matchRes?.parsed?.filmTuru || 'Panoramik',
        disNo: item.disNo || matchRes?.parsed?.disNo || '',
        filmTarihi: item.filmTarihi,
        filmSaati: item.filmSaati || '',
        not: noteText,
        doktorId: '', // Otomatik doktor atanmaz
      });

      if (isExisting) {
        mergedCount += 1;
      } else {
        createdCount += 1;
        if (!livePatients.some((p) => p.toLocaleLowerCase('tr-TR') === targetHasta.toLocaleLowerCase('tr-TR'))) {
          livePatients.push(targetHasta);
        }
      }
      approvedCount += 1;
    } catch {
      errorCount += 1;
    }
    onProgress?.(i + 1, sorted.length);
  }

  return {
    approvedCount,
    mergedCount,
    createdCount,
    skippedCount,
    errorCount,
  };
}

export async function rejectPendingFilm(inboxItem) {
  if (!inboxItem?.id) throw new Error('Reddedilecek film kaydı bulunamadı.');
  if (inboxItem.storagePath || inboxItem.thumbPath) {
    await deleteFilmFile({
      storagePath: inboxItem.storagePath,
      thumbPath: inboxItem.thumbPath || '',
    }).catch(() => {});
  }
  const { error } = await supabase
    .from('film_gelen_kutusu')
    .update({ durum: 'reddedildi' })
    .eq('id', inboxItem.id);
  if (error) throw error;
  return { success: true, message: 'Film gelen kutusundan kaldırıldı ve silindi.' };
}

export async function getProcessedWhatsAppMessageIds(ids = []) {
  const cleanIds = [...new Set((ids || []).map((id) => String(id || '').trim()).filter(Boolean))];
  if (cleanIds.length === 0) return new Set();

  const found = new Set();
  for (let i = 0; i < cleanIds.length; i += 100) {
    const chunk = cleanIds.slice(i, i + 100);
    const { data, error } = await supabase
      .from('film_gelen_kutusu')
      .select('wa_message_id')
      .in('wa_message_id', chunk);
    if (!error && Array.isArray(data)) {
      data.forEach((row) => {
        if (row.wa_message_id) found.add(row.wa_message_id);
      });
    }
  }
  return found;
}

export async function importWhatsAppFilmItem({
  waMessageId = '',
  waGroupName = 'WhatsApp ZIP İçe Aktarım',
  waSender = '',
  rawCaption = '',
  parsedName = '',
  parsedNote = '',
  hasta = '',
  filmTarihi,
  filmSaati = '',
  filmTuru = 'Panoramik',
  disNo = '',
  not = '',
  blob,
  fileName = 'film.jpg',
  destination = 'direct',
  suggestedPatient = '',
  matchConfidence = 0,
  matchCandidates = [],
}) {
  if (!blob) throw new Error('Görsel verisi bulunamadı.');
  const user = await getCurrentUser();
  const safeBase = String(fileName || 'film.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
  const safeFileName =
    safeBase.toLowerCase().endsWith('.jpg') || safeBase.toLowerCase().endsWith('.jpeg')
      ? safeBase
      : `${safeBase}.jpg`;
  const rand = Math.random().toString(36).slice(2, 7);
  const relativePath = `${getKlinikId(user.id)}/wa_zip_${Date.now()}_${rand}_${safeFileName}`;

  const [uploadRes, thumbPath] = await Promise.all([
    uploadFilmFile({
      userId: getKlinikId(user.id),
      storagePath: relativePath,
      blob,
      contentType: 'image/jpeg',
    }),
    uploadOptionalThumb(getKlinikId(user.id), blob, safeFileName),
  ]);

  const cleanDate = String(filmTarihi || '').trim() || toIsoDateLocal(new Date());
  const rawTime = String(filmSaati || '').trim();
  const cleanTime = /^\d{2}:\d{2}/.test(rawTime) ? rawTime.slice(0, 5) : '';
  const cleanType = String(filmTuru || 'Panoramik').trim() || 'Panoramik';
  const cleanDisNo = String(disNo || '').trim();
  const baseNote = String(not || '').trim();
  const cleanMsgId = String(waMessageId || '').trim();

  if (destination === 'direct') {
    const cleanHasta = String(hasta || parsedName || '').trim();
    if (!cleanHasta) {
      await deleteFilmFile({ storagePath: uploadRes.storagePath, thumbPath }).catch(() => {});
      throw new Error('Doğrudan kayıt için hasta adı gereklidir.');
    }
    const finalNote = baseNote;
    const linkedKons =
      cleanType === KONSULTASYON_KAGIDI ? await findKonsultasyonForPaper(cleanHasta) : null;

    const { data: insertedFilm, error: filmErr } = await supabase
      .from('filmler')
      .insert({
        hasta: cleanHasta,
        doktor_id: null,
        film_tarihi: cleanDate,
        film_saati: cleanTime,
        film_turu: cleanType,
        dis_no: cleanDisNo,
        not_text: finalNote,
        storage_provider: uploadRes.storageProvider,
        storage_path: uploadRes.storagePath,
        thumb_path: thumbPath,
        drive_file_id: '',
        ...(linkedKons ? { konsultasyon_id: linkedKons.id } : {}),
      })
      .select('*')
      .single();

    if (filmErr) {
      await deleteFilmFile({ storagePath: uploadRes.storagePath, thumbPath }).catch(() => {});
      throw filmErr;
    }

    await ensurePatientExists(cleanHasta, { doktorId: '' });

    await supabase.from('film_gelen_kutusu').insert({
      wa_message_id: cleanMsgId,
      wa_group_name: waGroupName,
      wa_sender: waSender,
      raw_caption: rawCaption,
      parsed_name: parsedName || cleanHasta,
      parsed_note: parsedNote || baseNote,
      film_turu: cleanType,
      dis_no: cleanDisNo,
      film_tarihi: cleanDate,
      film_saati: cleanTime,
      storage_provider: uploadRes.storageProvider,
      storage_path: uploadRes.storagePath,
      thumb_path: thumbPath,
      suggested_patient: cleanHasta,
      match_confidence: matchConfidence || 1,
      match_candidates: matchCandidates,
      durum: 'otomatik',
      linked_film_id: insertedFilm.id,
    });

    return { destination: 'direct', film: mapFilmRow(insertedFilm) };
  }

  const { data: inboxRow, error: inboxErr } = await supabase
    .from('film_gelen_kutusu')
    .insert({
      wa_message_id: cleanMsgId,
      wa_group_name: waGroupName,
      wa_sender: waSender,
      raw_caption: rawCaption,
      parsed_name: String(hasta || parsedName || '').trim(),
      parsed_note: baseNote || parsedNote,
      film_turu: cleanType,
      dis_no: cleanDisNo,
      film_tarihi: cleanDate,
      film_saati: cleanTime,
      storage_provider: uploadRes.storageProvider,
      storage_path: uploadRes.storagePath,
      thumb_path: thumbPath,
      suggested_patient: suggestedPatient || '',
      match_confidence: matchConfidence || 0,
      match_candidates: matchCandidates,
      durum: 'bekliyor',
    })
    .select('*')
    .single();

  if (inboxErr) {
    await deleteFilmFile({ storagePath: uploadRes.storagePath, thumbPath }).catch(() => {});
    throw inboxErr;
  }

  return { destination: 'queue', inboxItem: mapPendingFilmRow(inboxRow) };
}

export async function analyzeXrayImage({ storagePath, imageUrl, filmType = 'Panoramik' }) {
  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (sessionErr || !accessToken) {
    throw new Error('Oturum doğrulanamadı. Lütfen tekrar giriş yapın.');
  }

  let blob = null;
  if (storagePath) {
    const { data: fileBlob, error: dlErr } = await supabase.storage
      .from('hasta-filmleri')
      .download(storagePath);
    if (!dlErr && fileBlob) blob = fileBlob;
  }
  if (!blob && imageUrl) {
    const imgRes = await fetch(imageUrl);
    if (imgRes.ok) blob = await imgRes.blob();
  }
  if (!blob) throw new Error('Röntgen görseli indirilemedi.');

  const compressed = await compressImageToJpeg(blob, 'xray.jpg');
  const dataUrl = compressed?.dataUrl || '';
  const base64Match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!base64Match) throw new Error('Röntgen görseli Base64 biçimine dönüştürülemedi.');

  const apiBase = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const analyzeUrl = apiBase ? `${apiBase}/api/analyze-xray` : '/api/analyze-xray';
  const response = await fetch(analyzeUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      imageBase64: base64Match[2],
      mimeType: base64Match[1] || 'image/jpeg',
      filmType: filmType === 'Periapikal' ? 'Periapikal' : 'Panoramik',
    }),
  });

  let resJson = null;
  try {
    resJson = await response.json();
  } catch {
    resJson = null;
  }
  if (!response.ok) {
    throw new Error(resJson?.error || `AI röntgen analizi başarısız oldu (HTTP ${response.status}).`);
  }
  return resJson;
}

// ---------------------------------------------------------------------------
// RANDEVU & VARDİYA (DOKTOR BAZLI)
// ---------------------------------------------------------------------------

export async function getScheduleData(startDate, endDate) {
  const [{ data: vRows, error: vErr }, { data: rRows, error: rErr }, { data: kRows, error: kErr }] =
    await Promise.all([
      fetchAllRows(() =>
        supabase.from('vardiyalar').select('*').gte('tarih', startDate).lte('tarih', endDate).order('id')
      ),
      fetchAllRows(() =>
        supabase.from('randevular').select('*').gte('tarih', startDate).lte('tarih', endDate).order('id')
      ),
      fetchAllRows(() =>
        supabase.from(kayitOkumaTablosu()).select('*').gte('tarih', startDate).lte('tarih', endDate).order('id')
      ),
    ]);

  if (vErr) throw vErr;
  if (rErr) throw rErr;
  if (kErr) throw kErr;

  // shifts[tarih] = { [doktorKey]: { tarih, doktorId, doktorKey, vardiyaTipi, not } }
  const shifts = {};
  (vRows || []).forEach((v) => {
    if (!v.tarih) return;
    const dKey = v.doktor_key || v.doktor_id || 'genel';
    if (!shifts[v.tarih]) shifts[v.tarih] = {};
    shifts[v.tarih][dKey] = {
      id: v.id,
      tarih: v.tarih,
      doktorId: v.doktor_id || '',
      doktorKey: dKey,
      vardiyaTipi: v.vardiya_tipi || '',
      not: v.not_text || '',
    };
  });

  const appointments = (rRows || []).map(mapAppointmentRow).sort((a, b) => {
    if (a.tarih !== b.tarih) return a.tarih < b.tarih ? -1 : 1;
    if (a.baslangicSaati !== b.baslangicSaati) return a.baslangicSaati < b.baslangicSaati ? -1 : 1;
    return a.olusturmaZamani < b.olusturmaZamani ? -1 : 1;
  });

  const records = (kRows || [])
    .filter((k) => k.tarih && k.tarih !== 'Belirsiz')
    .map(mapRecordRow)
    .filter((rec) => !isNonClinicalRecord(rec));

  return { startDate, endDate, shifts, appointments, records };
}

export async function saveShift(tarih, vardiyaTipi, doktorId = '', not = '') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) {
    throw new Error('Geçerli bir tarih belirtiniz (YYYY-AA-GG).');
  }
  const tip = String(vardiyaTipi || '').trim();
  const cleanDocId = String(doktorId || '').trim() || null;
  const doktorKey = cleanDocId || 'genel';

  if (!tip) {
    const { error } = await supabase
      .from('vardiyalar')
      .delete()
      .eq('tarih', tarih)
      .eq('doktor_key', doktorKey);
    if (error) throw error;
    return {
      success: true,
      tarih,
      doktorId: cleanDocId || '',
      doktorKey,
      vardiyaTipi: '',
      not: '',
      message: 'Vardiya kaydı temizlendi.',
    };
  }

  const user = await getCurrentUser();
  const { error } = await supabase
    .from('vardiyalar')
    .upsert(
      {
        user_id: user.id,
        tarih,
        doktor_id: cleanDocId,
        doktor_key: doktorKey,
        vardiya_tipi: tip,
        not_text: String(not || '').trim(),
      },
      { onConflict: 'user_id,tarih,doktor_key' }
    );
  if (error) throw error;

  return {
    success: true,
    tarih,
    doktorId: cleanDocId || '',
    doktorKey,
    vardiyaTipi: tip,
    not: String(not || '').trim(),
    message: `${tarih} vardiyası "${tip}" olarak kaydedildi.`,
  };
}

/** Tamamlanmış randevunun bağlı kayıtları (aynı gün, aynı hasta, aynı başlangıç saati) — yalnızca id'ler */
async function randevuBagliKayitIdleri(appt) {
  if (!appt?.tarih) return [];
  const hastaLower = String(appt.hasta || '').trim().toLocaleLowerCase('tr-TR');
  const start = String(appt.baslangic_saati || '').trim();
  const { data } = await supabase.from('kayitlar').select('id, hasta, saat').eq('tarih', appt.tarih);
  return (data || [])
    .filter(
      (r) =>
        String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === hastaLower &&
        parseTimeRange(r.saat || '').start === start
    )
    .map((r) => r.id);
}

/** Kaydedilecek randevuyla aynı hekimde, aynı saatte çakışan başka hastaların randevuları. */
export async function findAppointmentConflicts(payload) {
  if (!payload?.doktorId || !payload?.tarih) return [];
  const { data, error } = await supabase
    .from('randevular')
    .select('*')
    .eq('tarih', payload.tarih)
    .eq('doktor_id', payload.doktorId);
  if (error) throw error;
  return cakisanRandevular(payload, (data || []).map(mapAppointmentRow));
}

export async function saveAppointment(payload) {
  const id = String(payload?.id || '').trim();
  const tarih = String(payload?.tarih || '').trim();
  const baslangic = String(payload?.baslangicSaati || '').trim();
  const bitis = String(payload?.bitisSaati || '').trim();
  const hasta = String(payload?.hasta || '').trim();
  const doktorId = String(payload?.doktorId || '').trim() || null;
  const disNo = String(payload?.disNo || '').trim();
  const islem = String(payload?.islem || '').trim();
  const durum = String(payload?.durum || 'Planlandı').trim();
  const not = formatClinicalNote(payload?.not);
  const labAction = durum === 'Tamamlandı' ? String(payload?.labAction || '').trim() : '';

  if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) throw new Error('Geçerli bir randevu tarihi seçiniz.');
  if (!baslangic) throw new Error('Başlangıç saati belirtilmelidir.');
  if (!hasta) throw new Error('Hasta Adı / Protokol No boş bırakılamaz.');
  if (!islem) throw new Error('Yapılacak / yapılan işlem boş bırakılamaz.');

  let kanalUstuEval = null;
  if (durum !== 'Gelmedi' && durum !== 'İptal') {
    kanalUstuEval = await validateKanalUstuDolguContext({
      hasta,
      disNo,
      islem,
      primsiz: hasPrimsizTag(not) || (durum === 'Tamamlandı' && (await primsizDonemdeMi(doktorId, tarih))),
      requirePrimSplitCheck: durum === 'Tamamlandı',
    });
  }

  let undoneRecCount = 0;
  let labUndo = null;
  let wasCompleted = false;
  let newApptId = '';
  if (id) {
    const { data: oldAppt } = await supabase
      .from('randevular')
      .select('tarih, baslangic_saati, bitis_saati, hasta, islem, durum')
      .eq('id', id)
      .single();

    // Tamamlanmış randevu "Gelmedi" / "İptal" yapılırsa tamamlanınca oluşan hasta kaydı
    // ve otomatik lab işi geri alınır.
    wasCompleted = oldAppt?.durum === 'Tamamlandı';
    // Tamamlanan randevu kayda dönüşür / bağlı kaydı güncellenir: kanal aynı gün kuralı kayıt yazılmadan denetlenir
    if (durum === 'Tamamlandı') {
      await assertKanalAraSeansAyniGun({
        hasta,
        tarih,
        disNo,
        islem,
        excludeRecordIds: wasCompleted ? await randevuBagliKayitIdleri(oldAppt) : [],
      });
    }
    if (oldAppt && oldAppt.durum === 'Tamamlandı' && (durum === 'Gelmedi' || durum === 'İptal')) {
      undoneRecCount = await deleteAppointmentLinkedRecords(oldAppt, id);
      labUndo = await undoLabAutomationForAppointment(oldAppt);
    }

    // "Tamamlandı"ya yeni çekilen randevunun durumunu, işlem kaydı eklendikten sonra
    // completeAppointmentWithPrim yazar; kayıt eklenemezse randevu tamamlanmış görünmez.
    const yazilacakDurum = durum === 'Tamamlandı' && !wasCompleted ? oldAppt?.durum || 'Planlandı' : durum;
    const { data: updatedRows, error } = await supabase
      .from('randevular')
      .update({
        tarih,
        baslangic_saati: baslangic,
        bitis_saati: bitis,
        hasta,
        doktor_id: doktorId,
        dis_no: disNo,
        islem,
        durum: yazilacakDurum,
        not_text: not,
      })
      .eq('id', id)
      .select('id');
    if (error) throw error;
    if (!updatedRows || updatedRows.length === 0) throw new Error(YETKI_YOK_MESAJI);

    if (oldAppt) {
      const oldHastaLower = String(oldAppt.hasta || '').trim().toLocaleLowerCase('tr-TR');
      const oldStart = String(oldAppt.baslangic_saati || '').trim();
      const newSaatRange = bitis ? `${baslangic} - ${bitis}` : baslangic;

      const [{ data: candRecs, error: candErr }, { data: slotAppts, error: slotErr }] = await Promise.all([
        supabase
          .from('kayitlar')
          .select('id, hasta, saat, islem, adet, birim_prim, not_text, teslim_durumu')
          .eq('tarih', oldAppt.tarih),
        supabase
          .from('randevular')
          .select('id, hasta')
          .eq('tarih', oldAppt.tarih)
          .eq('baslangic_saati', oldStart),
      ]);
      if (candErr) throw candErr;
      if (slotErr) throw slotErr;

      // Aynı randevunun öteki işlemlerinin kayıtları bu düzenlemeden etkilenmez
      const matchingRecs = randevuKayitlari(oldAppt, candRecs || [], {
        kardesVar: (slotAppts || []).some(
          (a) => String(a.id) !== id && String(a.hasta || '').trim().toLocaleLowerCase('tr-TR') === oldHastaLower
        ),
        tamamlanmis: wasCompleted,
        dikisSorulan: dikisSorulur(oldAppt.islem),
      });

      if (matchingRecs.length > 0) {
        const tarifeList = await ensureDefaultTarife();
        const newIslemLower = islem.toLocaleLowerCase('tr-TR');

        for (const r of matchingRecs) {
          let recEval = null;
          if (isKanalUstuDolguProcedure(islem) && durum !== 'Gelmedi' && durum !== 'İptal') {
            recEval = await validateKanalUstuDolguContext({
              hasta,
              disNo,
              islem,
              excludeRecordId: r.id,
              primsiz: hasPrimsizTag(r.not_text) || Number(r.birim_prim) === 0,
              requirePrimSplitCheck: !hasPrimsizTag(r.not_text) && Number(r.birim_prim) !== 0,
            });
          }

          const patch = {
            tarih,
            saat: newSaatRange,
            hasta,
            doktor_id: doktorId,
            dis_no: disNo,
            islem,
            kategori: detectProcedureMeta(islem, tarifeList).kategori,
          };
          // Ameliyatla eklenen dikiş / çekim kaydı randevuyla taşınır; işlemi, dişi ve yapan hekim değişmez
          if ((isSutur(r.islem) && !isSutur(oldAppt.islem)) || immediatCekimi(r.islem, oldAppt.islem)) {
            const { error: suturErr } = await supabase
              .from('kayitlar')
              .update({ tarih, saat: newSaatRange, hasta })
              .eq('id', r.id);
            if (suturErr) throw suturErr;
            continue;
          }
          const islemChanged =
            String(r.islem || '').trim().toLocaleLowerCase('tr-TR') !== newIslemLower;

          if (islemChanged) {
            const oldUnit = Number(r.birim_prim) || 0;
            let newUnit = oldUnit;
            if (oldUnit === 0 || hasPrimsizTag(r.not_text)) {
              newUnit = 0;
            } else {
              const pMeta = getSelectedProtezMeta(islem);
              if (pMeta?.isDeliveryStage && r.teslim_durumu !== 'Teslim Edildi') {
                newUnit = 0;
              } else {
                const unit = getToothBasedUnitPrim(islem, disNo, Math.max(1, Number(r.adet) || 1), tarifeList);
                if (unit !== null) newUnit = unit;
              }
            }
            const qty = Math.max(1, Number(r.adet) || 1);
            patch.birim_prim = newUnit;
            patch.toplam_prim = roundCurrency(qty * newUnit);
          }

          if (recEval?.primBlocked) {
            patch.birim_prim = 0;
            patch.toplam_prim = 0;
          }

          const { error: recUpdErr } = await supabase.from('kayitlar').update(patch).eq('id', r.id);
          if (recUpdErr) throw recUpdErr;
        }
      }
    }
  } else {
    if (durum === 'Tamamlandı') await assertKanalAraSeansAyniGun({ hasta, tarih, disNo, islem });
    const { data: insRow, error } = await supabase
      .from('randevular')
      .insert({
        tarih,
        baslangic_saati: baslangic,
        bitis_saati: bitis,
        hasta,
        doktor_id: doktorId,
        dis_no: disNo,
        islem,
        // Tamamlanma, işlem kaydı eklendikten sonra yazılır (completeAppointmentWithPrim)
        durum: durum === 'Tamamlandı' ? 'Planlandı' : durum,
        not_text: not,
      })
      .select('id')
      .single();
    if (error) throw error;
    newApptId = insRow?.id || '';
  }

  await ensurePatientExists(hasta, { doktorId: doktorId || '' });

  // Randevu bu kayıtta "Tamamlandı"ya çekildiyse "Geldi" ile aynı yoldan tamamlanır: primli işlemin
  // kaydı tarifedeki primle eklenir (önceden yalnızca primsiz işlemler kayda dönüşüyordu).
  if (durum === 'Tamamlandı' && !wasCompleted && (id || newApptId)) {
    let done;
    try {
      done = await completeAppointmentWithPrim(
        {
          id: id || newApptId,
          tarih,
          baslangicSaati: baslangic,
          bitisSaati: bitis,
          hasta,
          doktorId: doktorId || '',
          disNo,
          islem,
          not,
        },
        {
          withPrim: !hasPrimsizTag(not) && !kanalUstuEval?.primBlocked,
          labAction: labAction || getAutoLabAction(islem),
        }
      );
    } catch (err) {
      // Yeni açılan randevu geri alınır: kullanıcı tekrar kaydettiğinde ikinci randevu oluşmasın
      if (!id) await supabase.from('randevular').delete().eq('id', newApptId);
      throw err;
    }
    const baseMsg = id ? 'Randevu güncellendi.' : 'Randevu çizelgeye eklendi.';
    return { success: true, id: id || newApptId, message: `${baseMsg} ${done.message}`, lab: done.lab, undoneRecCount, labUndo };
  }

  if (durum === 'Tamamlandı') {
    const tarifeList = await ensureDefaultTarife();
    const unitPrim = getProcedureUnitPrim(islem, tarifeList);
    if (hasPrimsizTag(not) || unitPrim === 0 || kanalUstuEval?.primBlocked) {
      const saatRange = bitis ? `${baslangic} - ${bitis}` : baslangic;
      const hastaLower = hasta.toLocaleLowerCase('tr-TR');
      const islemLower = islem.toLocaleLowerCase('tr-TR');
      const unitFee = getProcedureDefaultFee(islem, tarifeList);
      const teethCount = parseNoteMetadata(not).adet || getSelectedToothCount(disNo);
      const adet =
        teethCount > 0 && !isSessionOnlyProcedure(islem, tarifeList) ? teethCount : 1;
      const toplamUcret = adet * unitFee;

      const { data: existingRecs } = await supabase
        .from('kayitlar')
        .select('id, hasta, islem, saat')
        .eq('tarih', tarih);

      const alreadyExists = (existingRecs || []).some((r) => {
        if (String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') !== hastaLower) return false;
        if (String(r.islem || '').trim().toLocaleLowerCase('tr-TR') !== islemLower) return false;
        const p = parseTimeRange(r.saat || '');
        return p.start === baslangic;
      });

      if (!alreadyExists) {
        await supabase.from('kayitlar').insert({
          tarih,
          saat: saatRange,
          hasta,
          doktor_id: doktorId,
          dis_no: disNo,
          islem,
          kategori: detectProcedureMeta(islem, tarifeList).kategori,
          adet,
          birim_prim: 0,
          toplam_prim: 0,
          birim_ucret: unitFee,
          toplam_ucret: toplamUcret,
          not_text: setAdetTag(stripPrimsizTag(not)),
          teslim_durumu: '',
          simantasyon_durumu: '',
        });
      }
    }
  }

  const effectiveLabAction =
    labAction || (durum === 'Tamamlandı' && !wasCompleted ? getAutoLabAction(islem) : '');
  const labResult = effectiveLabAction
    ? await applyLabAutomationSafe({ hasta, doktorId, islem, disNo, tarih, action: effectiveLabAction })
    : null;
  const baseMsg = id ? 'Randevu güncellendi.' : 'Randevu çizelgeye eklendi.';
  const undoMsg = [
    undoneRecCount > 0 ? `Bağlı ${undoneRecCount} işlem kaydı silindi.` : '',
    describeLabUndo(labUndo || {}),
  ]
    .filter(Boolean)
    .join(' ');
  return {
    success: true,
    id: id || newApptId,
    message: [baseMsg, undoMsg, labResult?.message || ''].filter(Boolean).join(' '),
    undoneRecCount,
    labUndo,
    lab: labResult,
  };
}

/** Aynı randevunun (gün, saat, hasta, hekim) henüz yapılmamış öteki işlemleri. */
export async function getPlanliKardesRandevular(appt) {
  if (!appt?.tarih || !appt?.baslangicSaati) return [];
  const { data, error } = await supabase
    .from('randevular')
    .select('*')
    .eq('tarih', appt.tarih)
    .eq('baslangic_saati', appt.baslangicSaati)
    .order('created_at')
    .order('id');
  if (error) throw error;
  return planliKardesler(appt, (data || []).map(mapAppointmentRow));
}

/**
 * Bir randevuyu bütün işlemleriyle kaydeder. payload: saveAppointment alanları +
 *   ekIslemler: [{ id, islem, disNo, not }] (id boşsa yeni satır) · silinecekler: [randevu id]
 * Ek işlemler "Tamamlandı" yazılmaz: yapılıp yapılmadıkları tek tek sorulur (prim ve lab soruları işleme özeldir).
 */
export async function saveAppointmentWithExtras({ ekIslemler = [], silinecekler = [], ...payload }) {
  const res = await saveAppointment(payload);
  const hatalar = [];
  for (const ek of ekIslemler) {
    try {
      await saveAppointment({
        ...payload,
        id: ek.id || '',
        islem: ek.islem,
        disNo: ek.disNo,
        not: ek.not,
        durum: payload.durum === 'Tamamlandı' ? 'Planlandı' : payload.durum,
        labAction: '',
      });
    } catch (err) {
      hatalar.push(`"${ek.islem}" kaydedilemedi: ${err.message || err}`);
    }
  }
  for (const id of silinecekler) {
    try {
      await deleteAppointment(id);
    } catch (err) {
      hatalar.push(`Çıkarılan işlem silinemedi: ${err.message || err}`);
    }
  }
  return {
    ...res,
    message:
      ekIslemler.length > 0 && hatalar.length === 0 ? `${res.message} (${ekIslemler.length + 1} işlem)` : res.message,
    ekHata: hatalar.join(' '),
  };
}

export async function completeAppointmentWithPrim(
  appt,
  { withPrim, labAction = '', teslimFormu = '', simantasyonDurumu = '', dikis: dikisYaniti = null, cekimDoktorId = '', baslik: baslikYaniti = null }
) {
  const dikis = dikisSorulur(appt?.islem) ? dikisYaniti : null;
  const baslik = baslikSorulur(appt?.islem) ? baslikYaniti : null;
  const simText = String(simantasyonDurumu || '').trim();
  if (!appt || !appt.id) throw new Error('Randevu bilgisi eksik.');
  const isRpt = isLabActionNotDelivered(labAction);

  // Randevu "Tamamlandı" yapılmadan önce (kayda dönüşeceği için) kanal aynı gün kuralı denetlenir
  await assertKanalAraSeansAyniGun({ hasta: appt.hasta, tarih: appt.tarih, disNo: appt.disNo, islem: appt.islem });

  const donemPrimsiz = await primsizDonemdeMi(appt.doktorId, appt.tarih);
  const kanalUstuEval = await validateKanalUstuDolguContext({
    hasta: appt.hasta,
    disNo: appt.disNo,
    islem: appt.islem,
    primsiz: !withPrim || donemPrimsiz || hasPrimsizTag(appt.not),
    requirePrimSplitCheck: Boolean(withPrim),
  });
  const tarifeList = await ensureDefaultTarife();
  const pMetaForRpt = getSelectedProtezMeta(appt.islem);
  // RPT: teslim aşaması tamamlanmadı → teslim primi işlenmez
  const rptBlocksPrim = isRpt && Boolean(pMetaForRpt?.isDeliveryStage);
  const effectiveWithPrim = Boolean(withPrim) && !kanalUstuEval?.primBlocked && !rptBlocksPrim;
  // Dentin provası "Teslim Edildi" yanıtıyla tamamlandıysa teslim aşaması ayrı kayıt olarak eklenir
  const deliveryFollowUp = detectProcedureMeta(appt.islem, tarifeList).deliveryFollowUp;
  const followUpIslem = deliveryFollowUp && labAction === 'done' ? deliveryFollowUp : '';
  const unitFee = deliveryFollowUp ? 0 : getProcedureDefaultFee(appt.islem, tarifeList);

  // Diş seçilmeden planlanan implantta sayı nottaki [Adet: N] etiketinden gelir
  const teethCount = parseNoteMetadata(appt.not).adet || getSelectedToothCount(appt.disNo);
  const adet =
    teethCount > 0 && !isSessionOnlyProcedure(appt.islem, tarifeList) ? teethCount : 1;
  const rawUnit = getToothBasedUnitPrim(appt.islem, appt.disNo, adet, tarifeList);
  const unitPrim = effectiveWithPrim && !donemPrimsiz && !deliveryFollowUp ? Math.max(0, Number(rawUnit) || 0) : 0;
  const toplamPrim = roundCurrency(adet * unitPrim);
  const toplamUcret = adet * unitFee;

  let teslimDurumu = '';
  if (appt.islem.toLocaleLowerCase('tr-TR').includes('kanal dolumu')) {
    teslimDurumu = 'Kanal Tamamlandı';
  } else {
    const pMeta = getSelectedProtezMeta(appt.islem);
    if (pMeta?.isDeliveryStage && !isRpt) teslimDurumu = 'Teslim Edildi';
    else if (deliveryFollowUp && !followUpIslem) teslimDurumu = 'Teslim Edilmedi (Beklemede)';
  }

  const saatRange = appt.bitisSaati
    ? `${appt.baslangicSaati} - ${appt.bitisSaati}`
    : appt.baslangicSaati;
  const hastaLower = String(appt.hasta || '').trim().toLocaleLowerCase('tr-TR');
  const islemLower = String(appt.islem || '').trim().toLocaleLowerCase('tr-TR');

  const { data: existingRecs, error: existingErr } = await supabase
    .from('kayitlar')
    .select('id, hasta, islem, saat')
    .eq('tarih', appt.tarih);
  if (existingErr) throw existingErr;

  const alreadyExists = (existingRecs || []).some((r) => {
    if (String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') !== hastaLower) return false;
    if (String(r.islem || '').trim().toLocaleLowerCase('tr-TR') !== islemLower) return false;
    const p = parseTimeRange(r.saat || '');
    return p.start === appt.baslangicSaati;
  });

  // Sıra önemli: önce işlem kaydı, sonra randevu durumu. Arada bağlantı koparsa randevu "Planlandı"
  // kalır ve "Geldi" tekrar denenebilir (var olan kayıt ikinci kez eklenmez).
  let insertedRecordId = null;
  let primOnayda = false;
  if (!alreadyExists) {
    const { data: insRow, error: insErr } = await supabase.from('kayitlar').insert({
      tarih: appt.tarih,
      saat: saatRange,
      hasta: appt.hasta,
      doktor_id: appt.doktorId || null,
      dis_no: appt.disNo || '',
      islem: appt.islem,
      kategori: detectProcedureMeta(appt.islem, tarifeList).kategori,
      adet,
      birim_prim: unitPrim,
      toplam_prim: toplamPrim,
      birim_ucret: unitFee,
      toplam_ucret: toplamUcret,
      not_text:
        teslimDurumu === 'Teslim Edildi' && teslimFormu
          ? setTeslimFormuTag(setAdetTag(stripPrimsizTag(appt.not)), teslimFormu)
          : dikisNotu(setAdetTag(stripPrimsizTag(appt.not)), dikis),
      teslim_durumu: teslimDurumu,
      // Dentin provasında siman bilgisi otomatik eklenen teslim kaydına yazılır
      simantasyon_durumu: deliveryFollowUp ? '' : simText,
    }).select('id, toplam_prim').single();
    if (insErr) throw /row-level security/i.test(insErr.message || '') ? new Error(YETKI_YOK_MESAJI) : insErr;
    insertedRecordId = insRow?.id ?? null;
    primOnayda = primOnayaDustu(toplamPrim, insRow?.toplam_prim);
  }
  const kaydiGeriAl = async () => {
    if (insertedRecordId) await supabase.from('kayitlar').delete().eq('id', insertedRecordId);
  };

  const { data: updRows, error: updErr } = await supabase
    .from('randevular')
    .update({ durum: 'Tamamlandı' })
    .eq('id', appt.id)
    .select('id');
  if (updErr || !updRows?.length) {
    await kaydiGeriAl();
    throw updErr || new Error(YETKI_YOK_MESAJI);
  }

  // Teslim kaydı, randevu tamamlandıktan sonra eklenir: çizelge eşitlemesi tamamlanmamış randevunun
  // işlemini teslim aşamasıyla değiştirir.
  let followUpRecord = null;
  if (!alreadyExists && followUpIslem) {
    try {
      followUpRecord = await insertDeliveryFollowUpRecord({
        islem: followUpIslem,
        tarih: appt.tarih,
        saat: saatRange,
        hasta: appt.hasta,
        doktorId: appt.doktorId || '',
        disNo: appt.disNo || '',
        adet,
        withPrim: effectiveWithPrim,
        teslimFormu,
        simantasyonDurumu: simText,
        tarifeList,
      });
    } catch (err) {
      await supabase.from('randevular').update({ durum: 'Planlandı' }).eq('id', appt.id);
      await kaydiGeriAl();
      throw err;
    }
  }
  const followUpPrim = Number(followUpRecord?.toplamPrim) || 0;

  await ensurePatientExists(appt.hasta, { doktorId: appt.doktorId || '' });
  const dikisHata = alreadyExists
    ? ''
    : await suturKaydiEkle({ dikis, tarih: appt.tarih, saat: saatRange, hasta: appt.hasta, disNo: appt.disNo });
  const cekim =
    insertedRecordId && cekimSorulur(appt.islem)
      ? await cekimKaydiEkle({ cekimDoktorId, tarih: appt.tarih, saat: saatRange, hasta: appt.hasta, disNo: appt.disNo, adet })
      : { message: '', hata: '' };
  const baslikHata = insertedRecordId
    ? await baslikIsaretle({ baslik, kayitId: insertedRecordId, disNo: appt.disNo })
    : '';
  const labResult = alreadyExists
    ? null
    : await applyLabAutomationSafe({
        hasta: appt.hasta,
        doktorId: appt.doktorId || '',
        islem: appt.islem,
        disNo: getLabDisNo(appt.islem, appt.disNo || '', appt.not),
        tarih: appt.tarih,
        action: labAction || getAutoLabAction(appt.islem),
      });

  // Hızlı Ekle (addRecord) ile aynı otomasyonlar: kanal / protez ön adımları, tedavi planı kalemlerinin
  // tamamlanması ve bekleyen teklifin kabulü. Hatalar kaydı bozmaz, yalnızca mesaja yansımaz.
  let kanalAdim = null;
  let planSync = null;
  let teklifKabul = null;
  if (insertedRecordId) {
    kanalAdim = await ensureKanalOnAdimlariSafe({ hasta: appt.hasta, disNo: appt.disNo || '', islem: appt.islem });
    planSync = await syncTreatmentPlansOnRecordAddedSafe({
      hasta: appt.hasta,
      islem: appt.islem,
      disNo: appt.disNo || '',
      recordId: insertedRecordId,
      teslimDurumu,
    });
    if (followUpRecord?.id) {
      const fuSync = await syncTreatmentPlansOnRecordAddedSafe({
        hasta: appt.hasta,
        islem: followUpRecord.islem,
        disNo: appt.disNo || '',
        recordId: followUpRecord.id,
        teslimDurumu: 'Teslim Edildi',
      });
      planSync = fuSync?.count ? fuSync : planSync;
    }
    teklifKabul =
      ISO_DATE_RE.test(appt.tarih || '') && !isMuayeneProcedure(appt.islem)
        ? await autoKabulTeklifSafe(appt.hasta, appt.tarih)
        : null;
  }
  const birlikte = insertedRecordId
    ? await birlikteKayitEkle({
        not: appt.not,
        hasta: appt.hasta,
        islem: appt.islem,
        disNo: appt.disNo || '',
        tarih: appt.tarih,
        saat: saatRange,
        doktorId: appt.doktorId || '',
        primsiz: !withPrim || rptBlocksPrim,
        teslimDurumu: followUpIslem ? 'Teslim Edildi' : teslimDurumu,
        teslimFormu,
        simantasyonDurumu: simText,
      })
    : null;
  const ekMesajlar = [
    dikisHata || (!alreadyExists && dikis?.answer === 'Evet' ? 'Dikiş kaydı eklendi.' : ''),
    cekim.message,
    baslikHata,
    birlikte?.message,
    labResult?.message,
    kanalAdim?.message,
    planSync?.message,
    teklifKabul?.mesaj || '',
  ]
    .filter(Boolean)
    .join(' ');
  const baseMsg = kanalUstuEval?.primBlocked
    ? `${appt.hasta} tamamlandı — kanal primi işlendiği için Kanal Üstü Dolgu primsiz (0 ₺) kaydedildi.`
    : followUpRecord
    ? `${appt.hasta}: dentin provası ve teslim kaydı eklendi${followUpRecord.primOnayda ? `. ${PRIM_ONAY_MESAJI}` : followUpPrim > 0 ? ` (teslim primi ${followUpPrim} ₺)` : ' (primsiz)'}.`
    : primOnayda
    ? `${appt.hasta} tamamlandı. ${PRIM_ONAY_MESAJI}`
    : effectiveWithPrim && toplamPrim > 0
    ? `${appt.hasta} tamamlandı ve ${toplamPrim} ₺ prim işlendi.`
    : `${appt.hasta} primsiz (0 ₺) olarak tamamlandı.`;
  return {
    success: true,
    toplamPrim: (primOnayda ? 0 : toplamPrim) + followUpPrim + (birlikte?.prim || 0),
    message: ekMesajlar ? `${baseMsg} ${ekMesajlar}` : baseMsg,
    dikisHata,
    cekimHata: cekim.hata,
    baslikHata,
    birlikteHata: birlikte?.hata ? birlikte.message : '',
    lab: labResult,
    planSync,
    teklifKabul,
  };
}

export async function deleteAppointment(id) {
  if (!id) throw new Error('Silinecek randevu ID eksik.');

  const { data: oldAppt } = await supabase
    .from('randevular')
    .select('tarih, baslangic_saati, bitis_saati, hasta, islem, durum')
    .eq('id', id)
    .single();

  await deleteByIdChecked('randevular', id);

  let deletedRecCount = 0;
  let labUndo = { deletedCount: 0, reopenedCount: 0 };
  if (oldAppt) {
    deletedRecCount = await deleteAppointmentLinkedRecords(oldAppt, id);
    if (deletedRecCount > 0) labUndo = await undoLabAutomationForAppointment(oldAppt);
  }

  const labMsg = describeLabUndo(labUndo);
  return {
    success: true,
    deletedRecCount,
    message:
      (deletedRecCount > 0
        ? `Randevu ve bağlı ${deletedRecCount} işlem kaydı silindi.`
        : 'Randevu silindi.') + (labMsg ? ` ${labMsg}` : ''),
  };
}

/**
 * Randevudan oluşmuş işlem kayıtlarını siler (aynı gün + aynı hasta + aynı saat).
 * excludeApptId: kardeş randevu kontrolünde sayılmayacak randevu (randevunun kendisi).
 */
async function deleteAppointmentLinkedRecords(oldAppt, excludeApptId = '') {
  const lower = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR');
  const oldHastaLower = lower(oldAppt.hasta);
  const oldStart = String(oldAppt.baslangic_saati || '').trim();

  const [{ data: candRecs, error: candErr }, { data: siblingAppts }] = await Promise.all([
    supabase.from('kayitlar').select('id, hasta, saat, islem').eq('tarih', oldAppt.tarih),
    supabase
      .from('randevular')
      .select('id, hasta, baslangic_saati')
      .eq('tarih', oldAppt.tarih)
      .eq('baslangic_saati', oldStart),
  ]);
  if (candErr) throw candErr;

  const toDelete = randevuKayitlari(oldAppt, candRecs || [], {
    kardesVar: (siblingAppts || []).some(
      (a) => String(a.id) !== String(excludeApptId) && lower(a.hasta) === oldHastaLower
    ),
    tamamlanmis: oldAppt.durum === 'Tamamlandı',
    dikisSorulan: dikisSorulur(oldAppt.islem),
  });
  if (toDelete.length === 0) return 0;

  const ids = toDelete.map((r) => r.id);
  const { error: delErr } = await supabase.from('kayitlar').delete().in('id', ids);
  if (delErr) throw delErr;
  return ids.length;
}

/**
 * Randevu tamamlanınca otomatik oluşan lab işlerini geri alır:
 * - O gün eklenen "Otomatik: <işlem>" gönderim bekleyen işi siler,
 * - Bu işe geçilirken kapatılan (labdan gelmiş) işleri tekrar açar.
 */
async function undoLabAutomationForAppointment({ hasta, islem, tarih }) {
  const result = { deletedCount: 0, reopenedCount: 0 };
  const info = getLabAutomationForProcedure(islem);
  const cleanHasta = String(hasta || '').trim();
  if (!info || !cleanHasta || !tarih) return result;
  const lower = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR');
  const hastaLower = lower(cleanHasta);

  const { data: rows, error } = await supabase
    .from('lab_isleri')
    .select('*')
    .ilike('hasta', escapeLikePattern(cleanHasta));
  if (error) throw error;
  const items = (rows || []).filter((r) => lower(r.hasta) === hastaLower).map(mapLabRow);

  const autoPrefix = `Otomatik: ${islem}`;
  const autoGiden = items.filter(
    (it) =>
      it.yon === 'giden' &&
      it.durum === 'bekleniyor' &&
      it.tarih === tarih &&
      parseLabNoteMetadata(it.not).cleanNote.startsWith(autoPrefix)
  );
  const protezTurleri = new Set([info.protezTuru, ...autoGiden.map((it) => it.protezTuru)].filter(Boolean));
  const stepNames = new Set(autoGiden.map((it) => it.isAdi));

  for (const it of autoGiden) {
    await deleteLabIs(it.id);
    result.deletedCount += 1;
  }

  // Desimante akışı açık işlere dokunmaz; geri alırken de dokunulmaz.
  if (info.isDesimante) return result;
  // Resimantasyon yalnızca tamir / ayrılmış protez işlerini kapatmıştı; yalnızca onlar tekrar açılır
  if (info.isResimantasyon) {
    for (const it of items) {
      if (it.yon !== 'gelen' || it.durum !== 'geldi') continue;
      const related =
        it.protezTuru === SABIT_TAMIR_TURU || (info.isImplantResimantasyon && it.isAdi === AYRILMIS_PROTEZ_ITEM);
      if (!related) continue;
      const meta = parseLabNoteMetadata(it.not);
      if (!(meta.delivered && meta.deliveredDate === tarih && meta.autoRecordIds.length === 0)) continue;
      await reopenLabGelen(it.id);
      result.reopenedCount += 1;
    }
    return result;
  }
  for (const it of items) {
    if (it.yon !== 'gelen' || it.durum !== 'geldi' || !protezTurleri.has(it.protezTuru)) continue;
    // Geçici simantasyon yalnızca "Geçici Protez" işini kapatmıştı
    if (info.isGecici && it.isAdi !== 'Geçici Protez') continue;
    const meta = parseLabNoteMetadata(it.not);
    const closedByStep = meta.nextStageName && meta.nextStageDate === tarih && stepNames.has(meta.nextStageName);
    const closedByDelivery =
      stepNames.size === 0 && meta.delivered && meta.deliveredDate === tarih && meta.autoRecordIds.length === 0;
    if (!closedByStep && !closedByDelivery) continue;
    await reopenLabGelen(it.id);
    result.reopenedCount += 1;
  }
  return result;
}

function describeLabUndo({ deletedCount = 0, reopenedCount = 0 } = {}) {
  const parts = [];
  if (deletedCount > 0) parts.push(`${deletedCount} otomatik lab işi silindi`);
  if (reopenedCount > 0) parts.push(`${reopenedCount} lab işi tekrar açıldı`);
  return parts.length > 0 ? `Lab: ${parts.join(', ')}.` : '';
}

// ---------------------------------------------------------------------------
// NOTLAR (MANTAR PANO)
// ---------------------------------------------------------------------------

export async function getNotes() {
  const { data, error } = await supabase
    .from('notlar')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return { notes: (data || []).map(mapNoteRow) };
}

export async function addNote({ doktorId = '', baslik = '', icerik = '', tarih = '', renk = 'yellow' }) {
  const cleanIcerik = formatClinicalNote(icerik);
  if (!cleanIcerik) throw new Error('Not içeriği boş bırakılamaz.');
  const { data, error } = await supabase
    .from('notlar')
    .insert({
      doktor_id: String(doktorId || '').trim() || null,
      baslik: formatClinicalNote(baslik, { ensurePeriod: false }),
      icerik: cleanIcerik,
      tarih: String(tarih || '').trim(),
      renk: String(renk || 'yellow').trim() || 'yellow',
    })
    .select('*')
    .single();
  if (error) throw error;
  return { success: true, note: mapNoteRow(data) };
}

export async function updateNote({ id, doktorId = '', baslik = '', icerik = '', tarih = '', renk = 'yellow' }) {
  const cleanId = String(id || '').trim();
  const cleanIcerik = formatClinicalNote(icerik);
  if (!cleanId) throw new Error('Güncellenecek not ID eksik.');
  if (!cleanIcerik) throw new Error('Not içeriği boş bırakılamaz.');
  const { data, error } = await supabase
    .from('notlar')
    .update({
      doktor_id: String(doktorId || '').trim() || null,
      baslik: formatClinicalNote(baslik, { ensurePeriod: false }),
      icerik: cleanIcerik,
      tarih: String(tarih || '').trim(),
      renk: String(renk || 'yellow').trim() || 'yellow',
    })
    .eq('id', cleanId)
    .select('*')
    .single();
  if (error) throw error;
  return { success: true, note: mapNoteRow(data) };
}

export async function deleteNote(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Silinecek not ID eksik.');
  await deleteByIdChecked('notlar', cleanId);
  return { success: true };
}

// ---------------------------------------------------------------------------
// LABORATUVAR İŞLERİ
// ---------------------------------------------------------------------------

function cleanLabFields(fields = {}) {
  const out = {};
  if (fields.hasta !== undefined) out.hasta = String(fields.hasta || '').trim();
  if (fields.doktorId !== undefined) out.doktor_id = String(fields.doktorId || '').trim() || null;
  if (fields.protezTuru !== undefined) out.protez_turu = String(fields.protezTuru || '').trim();
  if (fields.lab !== undefined) out.lab = String(fields.lab || '').trim();
  if (fields.isAdi !== undefined) out.is_adi = String(fields.isAdi || '').trim();
  if (fields.disNo !== undefined) out.dis_no = String(fields.disNo || '').trim();
  if (fields.renk !== undefined) out.renk = String(fields.renk || '').trim();
  if (fields.not !== undefined) {
    const rawNot = String(fields.not || '').trim();
    // Otomatik lab notları ("Otomatik: <işlem>") eşleştirmede kullanıldığı için olduğu gibi kalır
    out.not_text = /^(?:\[[^\]]*\]\s*)*Otomatik:/i.test(rawNot) ? rawNot : formatClinicalNote(rawNot);
  }
  if (fields.tarih !== undefined) out.tarih = String(fields.tarih || '').trim();
  return out;
}

export async function getLabIsleri() {
  const { data, error } = await fetchAllRows(() =>
    supabase.from('lab_isleri').select('*').order('created_at', { ascending: true }).order('id')
  );
  if (error) throw error;
  const items = await withLabAppointmentTimes((data || []).map(mapLabRow));
  return { items, tableMissing: false };
}

/**
 * Protez vakaları için hastanın lab hareketleri, planlı randevuları ve (verilmezse) klinik kayıtları.
 * Vakalar istemcide buildProtezVakalari ile hesaplanır.
 */
export async function getProtezVakaVerisi(hastaAdi, { withRecords = true } = {}) {
  const target = String(hastaAdi || '').trim();
  if (!target) throw new Error('Hasta adı belirtilmelidir.');
  const lower = target.toLocaleLowerCase('tr-TR');
  const same = (r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === lower;
  const todayIso = toIsoDateLocal(new Date());
  const [labRes, apptRes, recRes] = await Promise.all([
    fetchAllRows(() =>
      supabase.from('lab_isleri').select('*').ilike('hasta', escapeLikePattern(target)).order('created_at').order('id')
    ),
    fetchAllRows(() =>
      supabase
        .from('randevular')
        .select('*')
        .ilike('hasta', escapeLikePattern(target))
        .gte('tarih', todayIso)
        .eq('durum', 'Planlandı')
        .order('id')
    ),
    withRecords
      ? fetchAllRows(() =>
          supabase.from(kayitOkumaTablosu()).select('*').ilike('hasta', escapeLikePattern(target)).order('id')
        )
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (labRes.error) throw labRes.error;
  if (apptRes.error) throw apptRes.error;
  if (recRes.error) throw recRes.error;
  return {
    labItems: (labRes.data || []).filter(same).map(mapLabRow),
    appointments: (apptRes.data || []).filter(same).map(mapAppointmentRow),
    records: recRes.data ? recRes.data.filter(same).map(mapRecordRow) : null,
  };
}

/**
 * Giden işlere işlem günündeki randevu saatini ekler (aynı güne düşen işler randevu listesindeki
 * sıraya göre dizilsin diye). Son bir yılın işlem günleri okunur; randevular okunamazsa işler saatsiz döner.
 * onlyOpen: yalnız gönderim bekleyen ve labdan beklenen işlerin kaynakları.
 */
async function withLabAppointmentTimes(rows, { onlyOpen = false } = {}) {
  const minDate = toIsoDateLocal(new Date(Date.now() - 365 * 86400000));
  const dates = labAppointmentDates(rows, { minDate, onlyOpen });
  if (dates.length === 0) return attachLabAppointmentTimes(rows, []);
  try {
    const appts = [];
    for (let i = 0; i < dates.length; i += 100) {
      const chunk = dates.slice(i, i + 100);
      const { data, error } = await fetchAllRows(() =>
        supabase
          .from('randevular')
          .select('id, hasta, tarih, baslangic_saati, durum')
          .in('tarih', chunk)
          .order('id')
      );
      if (error) throw error;
      appts.push(...(data || []));
    }
    return attachLabAppointmentTimes(rows, appts);
  } catch {
    return attachLabAppointmentTimes(rows, []);
  }
}

function buildPendingChildRows(parentRow, expects = []) {
  const uniqueExpects = [
    ...new Set((expects || []).map((b) => String(b || '').trim()).filter(Boolean)),
  ];
  return uniqueExpects.map((isAdi) => ({
    hasta: parentRow.hasta,
    doktor_id: parentRow.doktor_id || null,
    protez_turu: parentRow.protez_turu || '',
    lab: parentRow.lab || '',
    dis_no: parentRow.dis_no || '',
    renk: parentRow.renk || '',
    is_adi: isAdi,
    yon: 'gelen',
    durum: 'bekleniyor',
    tarih: '',
    not_text: '',
    kaynak_id: parentRow.id,
  }));
}

export async function addLabGidecek({ beklenenler = null, ...fields }) {
  const base = cleanLabFields(fields);
  if (!base.hasta) throw new Error('Hasta adı boş bırakılamaz.');
  if (!base.is_adi) throw new Error('Gönderilecek işi seçiniz.');
  if (!base.tarih) base.tarih = toIsoDateLocal(new Date());

  const existingMeta = parseLabNoteMetadata(base.not_text || '');
  const pendingExpects = Array.isArray(beklenenler) ? beklenenler : existingMeta.pendingExpects;
  base.not_text = buildLabNoteWithMeta({
    not: base.not_text || '',
    pendingExpects,
  });

  const { data: row, error } = await supabase
    .from('lab_isleri')
    .insert({ ...base, yon: 'giden', durum: 'bekleniyor' })
    .select('*')
    .single();
  if (error) throw error;
  await ensurePatientExists(base.hasta, { doktorId: base.doktor_id || '' }).catch(() => {});
  return mapLabRow(row);
}

export async function addLabGiden({ beklenenler = [], ...fields }) {
  const base = cleanLabFields(fields);
  if (!base.hasta) throw new Error('Hasta adı boş bırakılamaz.');
  if (!base.is_adi) throw new Error('Gönderilen işi seçiniz.');
  if (!base.tarih) throw new Error('Gönderim tarihini seçiniz.');
  if (base.not_text !== undefined) {
    base.not_text = parseLabNoteMetadata(base.not_text).cleanNote;
  }

  const { data: giden, error: gErr } = await supabase
    .from('lab_isleri')
    .insert({ ...base, yon: 'giden', durum: 'gitti' })
    .select('*')
    .single();
  if (gErr) throw gErr;

  const rows = buildPendingChildRows(giden, beklenenler);
  let beklenen = [];
  if (rows.length > 0) {
    const { data, error } = await supabase.from('lab_isleri').insert(rows).select('*');
    if (error) {
      await supabase.from('lab_isleri').delete().eq('id', giden.id);
      throw error;
    }
    beklenen = data || [];
  }

  await ensurePatientExists(base.hasta, { doktorId: base.doktor_id || '' }).catch(() => {});
  return { giden: mapLabRow(giden), beklenen: beklenen.map(mapLabRow) };
}

export async function markLabGitti(id, { tarih, beklenenler, not } = {}) {
  const cleanId = String(id || '').trim();
  const cleanTarih = String(tarih || '').trim();
  if (!cleanId) throw new Error('Kayıt ID eksik.');
  if (!cleanTarih) throw new Error('Laba veriliş tarihini seçiniz.');

  const { data: existing, error: fetchErr } = await supabase
    .from('lab_isleri')
    .select('*')
    .eq('id', cleanId)
    .eq('yon', 'giden')
    .single();
  if (fetchErr) throw fetchErr;
  if (!existing) throw new Error('Kayıt bulunamadı.');
  if (existing.durum !== 'bekleniyor') {
    throw new Error('Bu iş zaten laboratuvara verilmiş.');
  }

  const rawNot = not !== undefined ? String(not || '') : existing.not_text || '';
  const expects = Array.isArray(beklenenler)
    ? beklenenler
    : resolvePendingExpectsForLabItem({ ...mapLabRow(existing), not: rawNot });
  const cleanedNote = parseLabNoteMetadata(rawNot).cleanNote;

  const { data: updated, error: upErr } = await supabase
    .from('lab_isleri')
    .update({ durum: 'gitti', tarih: cleanTarih, not_text: cleanedNote })
    .eq('id', cleanId)
    .eq('yon', 'giden')
    .eq('durum', 'bekleniyor')
    .select('*')
    .single();
  if (upErr) throw upErr;

  const childRows = buildPendingChildRows(updated, expects);
  let beklenen = [];
  if (childRows.length > 0) {
    const { data: inserted, error: cErr } = await supabase
      .from('lab_isleri')
      .insert(childRows)
      .select('*');
    if (cErr) {
      await supabase
        .from('lab_isleri')
        .update({
          durum: 'bekleniyor',
          tarih: existing.tarih || '',
          not_text: existing.not_text || '',
        })
        .eq('id', cleanId);
      throw cErr;
    }
    beklenen = inserted || [];
  }

  return { giden: mapLabRow(updated), beklenen: beklenen.map(mapLabRow) };
}

export async function revertLabGitti(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Kayıt ID eksik.');

  const { data: existing, error: fetchErr } = await supabase
    .from('lab_isleri')
    .select('*')
    .eq('id', cleanId)
    .eq('yon', 'giden')
    .single();
  if (fetchErr) throw fetchErr;
  if (!existing) throw new Error('Kayıt bulunamadı.');

  const { data: children, error: cErr } = await supabase
    .from('lab_isleri')
    .select('*')
    .eq('kaynak_id', cleanId);
  if (cErr) throw cErr;

  const arrivedChild = (children || []).find((c) => c.durum === 'geldi');
  if (arrivedChild) {
    throw new Error('Bu gönderime ait iş laboratuvardan geldiği için geri alınamaz.');
  }

  const childExpects = (children || []).map((c) => c.is_adi).filter(Boolean);
  const restoredNote = buildLabNoteWithMeta({
    not: existing.not_text || '',
    pendingExpects: childExpects,
  });

  const { data: updated, error: upErr } = await supabase
    .from('lab_isleri')
    .update({ durum: 'bekleniyor', not_text: restoredNote })
    .eq('id', cleanId)
    .eq('yon', 'giden')
    .select('*')
    .single();
  if (upErr) throw upErr;

  if ((children || []).length > 0) {
    const { error: delErr } = await supabase
      .from('lab_isleri')
      .delete()
      .eq('kaynak_id', cleanId)
      .eq('durum', 'bekleniyor');
    if (delErr) throw delErr;
  }

  return mapLabRow(updated);
}

export async function addLabGelen({ durum = 'geldi', ...fields }) {
  const base = cleanLabFields(fields);
  if (!base.hasta) throw new Error('Hasta adı boş bırakılamaz.');
  if (!base.is_adi) throw new Error('Gelen işi seçiniz.');
  const finalDurum = durum === 'bekleniyor' ? 'bekleniyor' : 'geldi';
  if (finalDurum === 'geldi' && !base.tarih) throw new Error('Geliş tarihini seçiniz.');

  const { data: row, error } = await supabase
    .from('lab_isleri')
    .insert({
      ...base,
      tarih: finalDurum === 'geldi' ? base.tarih : '',
      yon: 'gelen',
      durum: finalDurum,
    })
    .select('*')
    .single();
  if (error) throw error;
  await ensurePatientExists(base.hasta, { doktorId: base.doktor_id || '' }).catch(() => {});
  return mapLabRow(row);
}

/**
 * Protez vakasında kaydı olmayan geçmiş lab hareketini tarihleriyle girer (veriliş ve / veya geliş).
 * Kayıtlar kapalı girilir: beklenen iş açılmaz, gelen iş "Klinikte Hazır" listesine düşmez.
 * - existingGelenId: kaynağı girilmemiş mevcut "gelen" kaydı yeni gönderime bağlanır (ikinci kayıt açılmaz).
 * - existingGidenId: mevcut gönderimin yalnız geliş kaydı eklenir.
 */
export async function saveGecmisLabHareketi({
  hasta,
  doktorId = '',
  lab = '',
  protezTuru = '',
  disNo = '',
  gidenIsAdi = '',
  gidenTarih = '',
  gelenIsAdi = '',
  gelenTarih = '',
  existingGelenId = '',
  existingGidenId = '',
} = {}) {
  const ortak = { hasta, doktorId, lab: lab || getDefaultLab(protezTuru), protezTuru, disNo };
  const base = cleanLabFields(ortak);
  if (!base.hasta) throw new Error('Hasta adı boş bırakılamaz.');
  if (!gidenTarih && !gelenTarih) throw new Error('En az bir tarih giriniz.');
  const today = toIsoDateLocal(new Date());
  for (const t of [gidenTarih, gelenTarih]) {
    if (t && !/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new Error('Lütfen geçerli bir tarih seçiniz.');
    if (t && t > today) throw new Error('Tarih bugünden ileri olamaz.');
  }
  if (gidenTarih && gelenTarih && gelenTarih < gidenTarih) {
    throw new Error('Geliş tarihi veriliş tarihinden önce olamaz.');
  }

  // Bağlanacak mevcut kaydın tarihiyle çelişen giriş yapılmasın
  const mevcutId = String((gidenTarih && existingGelenId) || (gelenTarih && existingGidenId) || '').trim();
  if (mevcutId) {
    const { data, error } = await supabase.from('lab_isleri').select('tarih').eq('id', mevcutId).single();
    if (error) throw error;
    const t = /^\d{4}-\d{2}-\d{2}$/.test(data?.tarih || '') ? data.tarih : '';
    if (t && mevcutId === existingGelenId && !gelenTarih && t < gidenTarih) {
      throw new Error('Veriliş tarihi, işin labdan geliş tarihinden sonra olamaz.');
    }
    if (t && mevcutId === existingGidenId && gelenTarih < t) {
      throw new Error('Geliş tarihi veriliş tarihinden önce olamaz.');
    }
  }

  let giden = null;
  if (gidenTarih && !existingGidenId) {
    if (!String(gidenIsAdi || '').trim()) throw new Error('Gönderilen iş adı eksik.');
    const { data, error } = await supabase
      .from('lab_isleri')
      .insert({ ...base, ...cleanLabFields({ isAdi: gidenIsAdi, tarih: gidenTarih }), yon: 'giden', durum: 'gitti' })
      .select('*')
      .single();
    if (error) throw error;
    giden = data;
  }

  try {
    if (existingGelenId) {
      const patch = {};
      if (giden) patch.kaynak_id = giden.id;
      if (gelenTarih) patch.tarih = gelenTarih;
      if (Object.keys(patch).length) {
        const { error } = await supabase
          .from('lab_isleri')
          .update(patch)
          .eq('id', existingGelenId)
          .eq('yon', 'gelen')
          .select('id')
          .single();
        if (error) throw error;
      }
    } else if (gelenTarih && String(gelenIsAdi || '').trim()) {
      const { error } = await supabase.from('lab_isleri').insert({
        ...base,
        ...cleanLabFields({ isAdi: gelenIsAdi, tarih: gelenTarih }),
        yon: 'gelen',
        durum: 'geldi',
        not_text: buildLabNoteWithMeta({ nextStageName: 'Geçmiş kayıt', nextStageDate: gelenTarih }),
        kaynak_id: giden?.id || existingGidenId || null,
      });
      if (error) throw error;
    }
  } catch (err) {
    if (giden) await supabase.from('lab_isleri').delete().eq('id', giden.id);
    throw err;
  }

  await ensurePatientExists(base.hasta, { doktorId: base.doktor_id || '' }).catch(() => {});
  return { success: true, message: 'Lab tarihleri kaydedildi.' };
}

/**
 * Labdan beklenen iş geldi. "Lab karar verecek" (aşama belirsiz) beklenen işte gelen aşama
 * (gelenAsama) zorunludur: iş o aşamaya çevrilir ve [LabKarari] etiketiyle işaretlenir
 * (Geri Al ile tekrar belirsize döner). Sonraki adımlar (teslim, sonraki aşama, hastaya
 * klinik kayıt) seçilen aşamaya göre normal akışla yürür.
 */
export async function markLabGeldi(id, { tarih, not, gelenAsama = '' } = {}) {
  const cleanId = String(id || '').trim();
  const cleanTarih = String(tarih || '').trim();
  if (!cleanId) throw new Error('Kayıt ID eksik.');
  if (!cleanTarih) throw new Error('Geliş tarihini seçiniz.');
  const { data: existing, error: fetchErr } = await supabase
    .from('lab_isleri')
    .select('is_adi, protez_turu, not_text')
    .eq('id', cleanId)
    .eq('yon', 'gelen')
    .single();
  if (fetchErr) throw fetchErr;

  const patch = { durum: 'geldi', tarih: cleanTarih };
  const rawNot = not !== undefined ? String(not || '').trim() : existing?.not_text || '';
  if (isLabKarariItem(existing?.is_adi)) {
    const asama = String(gelenAsama || '').trim();
    if (!asama || !getLabKarariStageOptions(existing.protez_turu).includes(asama)) {
      throw new Error('Labdan hangi aşamanın geldiğini seçiniz.');
    }
    patch.is_adi = asama;
    patch.not_text = buildLabNoteWithMeta({ not: rawNot, labKarari: true });
  } else if (not !== undefined) {
    patch.not_text = rawNot;
  }
  const { data: row, error } = await supabase
    .from('lab_isleri')
    .update(patch)
    .eq('id', cleanId)
    .eq('yon', 'gelen')
    .select('*')
    .single();
  if (error) throw error;
  return mapLabRow(row);
}

export async function revertLabGeldi(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Kayıt ID eksik.');
  const { data: existing, error: fetchErr } = await supabase
    .from('lab_isleri')
    .select('not_text')
    .eq('id', cleanId)
    .eq('yon', 'gelen')
    .single();
  if (fetchErr) throw fetchErr;
  const meta = parseLabNoteMetadata(existing?.not_text || '');
  const cleanNote = meta.cleanNote;
  // Teslim / ilerletme ile hastaya otomatik işlenen kayıtlar da geri alınır
  const removedCount = await deleteLabAutoRecords(meta.autoRecordIds);

  const patch = { durum: 'bekleniyor', tarih: '', not_text: cleanNote };
  // Aşaması geldiğinde seçilmiş "Lab karar verecek" işi tekrar belirsiz beklemeye döner
  if (meta.labKarari) patch.is_adi = LAB_KARARI_ITEM;
  const { data: row, error } = await supabase
    .from('lab_isleri')
    .update(patch)
    .eq('id', cleanId)
    .eq('yon', 'gelen')
    .select('*')
    .single();
  if (error) throw error;
  return { ...mapLabRow(row), removedCount };
}

export async function toggleLabPatientNotified(id, notified, tarih = toIsoDateLocal(new Date())) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Kayıt ID eksik.');
  const { data: existing, error: fetchErr } = await supabase
    .from('lab_isleri')
    .select('*')
    .eq('id', cleanId)
    .eq('yon', 'gelen')
    .single();
  if (fetchErr) throw fetchErr;

  const meta = parseLabNoteMetadata(existing?.not_text || '');
  const nextNot = buildLabNoteWithMeta({
    ...meta,
    not: existing?.not_text || '',
    patientNotified: Boolean(notified),
    patientNotifiedDate: notified ? String(tarih || toIsoDateLocal(new Date())).trim() : '',
  });

  const { data: row, error } = await supabase
    .from('lab_isleri')
    .update({ not_text: nextNot })
    .eq('id', cleanId)
    .eq('yon', 'gelen')
    .select('*')
    .single();
  if (error) throw error;
  return mapLabRow(row);
}

export async function closeLabGelen(id, { nextStageName = '', tarih = toIsoDateLocal(new Date()) } = {}) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Kayıt ID eksik.');
  const { data: existing, error: fetchErr } = await supabase
    .from('lab_isleri')
    .select('*')
    .eq('id', cleanId)
    .eq('yon', 'gelen')
    .single();
  if (fetchErr) throw fetchErr;

  const meta = parseLabNoteMetadata(existing?.not_text || '');
  const cleanTarih = String(tarih || toIsoDateLocal(new Date())).trim();
  const cleanStage = String(nextStageName || '').trim();
  const nextNot = buildLabNoteWithMeta({
    ...meta,
    not: existing?.not_text || '',
    nextStageName: cleanStage || '',
    nextStageDate: cleanStage ? cleanTarih : '',
    delivered: !cleanStage,
    deliveredDate: cleanStage ? '' : cleanTarih,
  });

  const payload = { not_text: nextNot };
  // Hâlâ bekleyen iş kapatılırsa geldi'ye geçer; "Labdan Beklenenler"den düşer
  if (existing?.durum === 'bekleniyor') {
    payload.durum = 'geldi';
    if (!String(existing?.tarih || '').trim()) payload.tarih = cleanTarih;
  }

  const { data: row, error } = await supabase
    .from('lab_isleri')
    .update(payload)
    .eq('id', cleanId)
    .eq('yon', 'gelen')
    .select('*')
    .single();
  if (error) throw error;
  return mapLabRow(row);
}

/**
 * Lab işindeki protez implant üstü mü? İşin dişlerinden biri hastanın implant dişiyse
 * (İmplant Yerleştirme ya da "İmplant Üstü …" kaydı) evet. Diş girilmemişse: hastanın sabit
 * protez kayıtlarının hepsi implant üstüyse evet.
 */
function isImplantSupportedLabItem(item, recs = []) {
  const isImplantRec = (islem) => {
    const s = String(islem || '').trim();
    return isImplantPlacementProcedure(s) || isIyilesmeBasligi(s) || s.toLocaleLowerCase('tr-TR').startsWith('implant üstü');
  };
  const itemTeeth = parseRecordTeeth(item?.disNo || '');
  if (itemTeeth.length > 0) {
    const implantTeeth = new Set(
      recs.filter((r) => isImplantRec(r.islem)).flatMap((r) => parseRecordTeeth(r.dis_no || ''))
    );
    return itemTeeth.some((t) => implantTeeth.has(t));
  }
  const sabit = recs.filter((r) => /kron|köprü|implant üstü/i.test(String(r.islem || '')));
  return sabit.length > 0 && sabit.every((r) => isImplantRec(r.islem));
}

/**
 * Lab sayfasında gelen iş kapatılınca (Teslim Edildi / Sonraki Aşama / RPT) ilgili klinik
 * aşamayı hastaya işler. Aynı gün aynı işlem zaten kayıtlıysa tekrar eklemez.
 * Not: closeLabGelen'e bağlı değildir; klinikten laba giden otomasyon çift kayıt üretmesin.
 */
export async function recordClinicStageForLabClose(item, { delivered = false, nextStageName = '', tarih = '' } = {}) {
  const hasta = String(item?.hasta || '').trim();
  if (!hasta || !item?.protezTuru || !item?.isAdi) return { added: [] };
  const isoTarih = /^\d{4}-\d{2}-\d{2}$/.test(String(tarih || '')) ? tarih : toIsoDateLocal(new Date());
  const hastaLower = hasta.toLocaleLowerCase('tr-TR');

  const { data: recRows, error } = await supabase
    .from(kayitOkumaTablosu())
    .select('islem, tarih, hasta, dis_no')
    .ilike('hasta', escapeLikePattern(hasta));
  if (error) throw error;
  const recs = (recRows || []).filter(
    (r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === hastaLower
  );

  const plan = planClinicRecordsForLabClose({
    protezTuru: item.protezTuru,
    isAdi: item.isAdi,
    delivered,
    nextStageName,
    patientIslemler: recs.map((r) => String(r.islem || '').trim()),
    implantDestekli: isImplantSupportedLabItem(item, recs),
  });

  const tarifeList = await ensureDefaultTarife();
  // Birlikte ilerleyen kesilmiş diş implant işlemiyle yazılmaz; addRecord kendi malzemesiyle kaydeder
  const { disNo, birlikte } = labIsiDisleri({ records: plan.length ? await guncelHastaKayitlari(hasta) : [], item });
  const otomatikNot = setBirlikteTag('Lab sayfasından otomatik işlendi', birlikte);
  const added = [];
  const addedIds = [];
  for (const step of plan) {
    const already = recs.some(
      (r) =>
        r.tarih === isoTarih &&
        String(r.islem || '').trim().toLocaleLowerCase('tr-TR') === step.islem.toLocaleLowerCase('tr-TR')
    );
    if (already) continue;
    const teethCount = getSelectedToothCount(disNo);
    const adet = teethCount > 0 && !isSessionOnlyProcedure(step.islem, tarifeList) ? teethCount : 1;
    const res = await addRecord({
      tarih: isoTarih,
      hasta,
      doktorId: item.doktorId || '',
      disNo,
      islem: step.islem,
      adet,
      not: otomatikNot,
      skipNoteFormat: true,
      primsiz: Boolean(step.primsiz),
      teslimDurumu: step.teslimEdildi
        ? 'Teslim Edildi'
        : detectProcedureMeta(step.islem, tarifeList).asksDelivery
        ? 'Teslim Edilmedi (Beklemede)'
        : '',
      labAction: '',
      // "Tekrar Aç" eklenen kayıtları siler; mevcut bir kayda katılırsa o da silinirdi
      birlestir: false,
    });
    added.push(res.record?.islem || step.islem);
    if (res.record?.id) addedIds.push(res.record.id);
    if (res.followUpRecord?.islem) added.push(res.followUpRecord.islem);
    if (res.followUpRecord?.id) addedIds.push(res.followUpRecord.id);
    for (const b of res.birlikteKayitlar || []) {
      added.push(b.islem);
      addedIds.push(b.id);
    }
  }

  // Eklenen kayıtlar lab işine işaretlenir; "Tekrar Aç" / "Geri Al" bunları hasta kaydından siler
  if (addedIds.length > 0 && item.id) {
    const { data: labRow } = await supabase
      .from('lab_isleri')
      .select('not_text')
      .eq('id', item.id)
      .single();
    const meta = parseLabNoteMetadata(labRow?.not_text || '');
    await supabase
      .from('lab_isleri')
      .update({
        not_text: buildLabNoteWithMeta({
          ...meta,
          not: labRow?.not_text || '',
          autoRecordIds: [...meta.autoRecordIds, ...addedIds],
        }),
      })
      .eq('id', item.id);
  }

  const short = (isl) => String(isl).split(' — ')[1] || isl;
  return {
    added,
    message: added.length > 0 ? `Hastaya işlendi: ${added.map(short).join(' + ')}.` : '',
  };
}

/**
 * Lab sayfasından hastaya otomatik işlenen kayıtları ve randevu listesindeki karşılıklarını siler.
 * Dönüş: silinen kayıt sayısı.
 */
async function deleteLabAutoRecords(ids = []) {
  const cleanIds = [...new Set((ids || []).map((x) => String(x || '').trim()).filter(Boolean))];
  if (cleanIds.length === 0) return 0;
  const { data: recs, error } = await supabase
    .from('kayitlar')
    .select('id, hasta, tarih, saat, islem')
    .in('id', cleanIds);
  if (error) throw error;
  const rows = recs || [];
  if (rows.length === 0) return 0;

  const lower = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR');
  for (const r of rows) {
    const start = parseTimeRange(r.saat || '').start;
    if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(r.tarih || '')) continue;
    const { data: appts } = await supabase
      .from('randevular')
      .select('id, hasta, islem, durum')
      .eq('tarih', r.tarih)
      .eq('baslangic_saati', start);
    const match = (appts || []).find(
      (a) =>
        lower(a.hasta) === lower(r.hasta) &&
        lower(a.islem) === lower(r.islem) &&
        String(a.durum || '').trim() === 'Tamamlandı'
    );
    if (match) await supabase.from('randevular').delete().eq('id', match.id);
  }

  const { error: delErr } = await supabase
    .from('kayitlar')
    .delete()
    .in(
      'id',
      rows.map((r) => r.id)
    );
  if (delErr) throw delErr;
  return rows.length;
}

export async function reopenLabGelen(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Kayıt ID eksik.');
  const { data: existing, error: fetchErr } = await supabase
    .from('lab_isleri')
    .select('*')
    .eq('id', cleanId)
    .eq('yon', 'gelen')
    .single();
  if (fetchErr) throw fetchErr;

  const meta = parseLabNoteMetadata(existing?.not_text || '');
  const removedCount = await deleteLabAutoRecords(meta.autoRecordIds);
  const nextNot = buildLabNoteWithMeta({
    ...meta,
    not: existing?.not_text || '',
    nextStageName: '',
    nextStageDate: '',
    delivered: false,
    deliveredDate: '',
    autoRecordIds: [],
  });

  const { data: row, error } = await supabase
    .from('lab_isleri')
    .update({ not_text: nextNot })
    .eq('id', cleanId)
    .eq('yon', 'gelen')
    .select('*')
    .single();
  if (error) throw error;
  return { ...mapLabRow(row), removedCount };
}

export async function updateLabIs(id, fields) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Kayıt ID eksik.');
  const patch = cleanLabFields(fields);
  if (patch.hasta === '') throw new Error('Hasta adı boş bırakılamaz.');
  if (patch.is_adi === '') throw new Error('İş adı boş bırakılamaz.');

  if (patch.not_text !== undefined || fields.beklenenler !== undefined) {
    const { data: existing, error: fetchErr } = await supabase
      .from('lab_isleri')
      .select('yon, durum, not_text')
      .eq('id', cleanId)
      .single();
    if (fetchErr) throw fetchErr;

    const existingMeta = parseLabNoteMetadata(existing?.not_text || '');
    const isWaitingPickup = existing?.yon === 'giden' && existing?.durum === 'bekleniyor';
    const nextPendingExpects = isWaitingPickup
      ? fields.beklenenler !== undefined
        ? fields.beklenenler
        : existingMeta.pendingExpects
      : null;
    const cleanNote =
      patch.not_text !== undefined
        ? parseLabNoteMetadata(patch.not_text).cleanNote
        : existingMeta.cleanNote;

    patch.not_text = buildLabNoteWithMeta({
      ...existingMeta,
      pendingExpects: nextPendingExpects,
      not: cleanNote,
    });
  }

  const { data: row, error } = await supabase
    .from('lab_isleri')
    .update(patch)
    .eq('id', cleanId)
    .select('*')
    .single();
  if (error) throw error;
  return mapLabRow(row);
}

/**
 * Klinikte tamamlanan protez aşamasını lab listesine işler.
 * action: 'done' (tamamlandı → sonraki aşama laba), 'rpt' (tekrar → revizyon), 'none' / '' (işleme)
 * - Hastanın bu protez türünde labdan gelmiş, açık (kapatılmamış) işleri kapatılır
 *   (sonraki aşamaya geçildi / teslim edildi olarak).
 * - Laba gidecek iş "Gönderim Bekliyor (Lab Alacak)" olarak eklenir; aynısı zaten bekliyorsa tekrar eklenmez.
 */
const IMPLANT_LAB_TYPES = ['İmplant Üstü Porselen', 'İmplant Üstü Zirkon', 'İmplant Üstü Monolitik Zirkon'];

/** Desimante protez için hastanın implant üstü protez türü: son lab işi > son klinik kaydı > Porselen */
async function resolvePatientImplantLabType(hasta) {
  const hastaLower = String(hasta || '').trim().toLocaleLowerCase('tr-TR');
  const same = (r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === hastaLower;
  const { data: labRows } = await supabase
    .from('lab_isleri')
    .select('hasta, protez_turu, created_at')
    .ilike('hasta', escapeLikePattern(hasta))
    .order('created_at', { ascending: false });
  const fromLab = (labRows || []).find((r) => same(r) && IMPLANT_LAB_TYPES.includes(r.protez_turu));
  if (fromLab) return fromLab.protez_turu;

  const { data: recRows } = await supabase
    .from(kayitOkumaTablosu())
    .select('hasta, islem, tarih')
    .ilike('hasta', escapeLikePattern(hasta))
    .order('tarih', { ascending: false });
  const fromRec = (recRows || []).find(
    (r) => same(r) && IMPLANT_LAB_TYPES.some((t) => String(r.islem || '').startsWith(`${t} — `))
  );
  if (fromRec) return IMPLANT_LAB_TYPES.find((t) => String(fromRec.islem).startsWith(`${t} — `));
  return IMPLANT_LAB_TYPES[0];
}

/** Lab işi bu dişlerden en az birini kapsıyor mu; iki taraftan biri dişsizse eşleşir sayılır. */
function teethOverlap(itemDisNo, targetTeeth) {
  const itemTeeth = parseRecordTeeth(itemDisNo);
  if (targetTeeth.length === 0 || itemTeeth.length === 0) return true;
  return itemTeeth.some((t) => targetTeeth.includes(t));
}

/** Gönderim bekleyen giden işi, beklenen iş açmadan gönderilmiş sayar (iş klinikte zaten ilerlemiş). */
async function closeWaitingGiden(id) {
  const { error } = await supabase.from('lab_isleri').update({ durum: 'gitti' }).eq('id', id).eq('yon', 'giden');
  if (error) throw error;
}

export async function applyLabAutomation({ hasta, doktorId = '', islem, disNo = '', tarih = '', action = '' }) {
  const info = getLabAutomationForProcedure(islem);
  if (!info || !action || action === 'none') return null;
  const cleanHasta = String(hasta || '').trim();
  if (!cleanHasta) return null;
  const hastaLower = cleanHasta.toLocaleLowerCase('tr-TR');
  const isoTarih = /^\d{4}-\d{2}-\d{2}$/.test(String(tarih || '')) ? tarih : toIsoDateLocal(new Date());
  // Geçici simantasyonda laba gidecek iş yoktur; yalnızca bekleyen/gelen "Geçici Protez" işi kapanır
  // Resimantasyonda da laba gidecek iş yoktur; yalnızca ilgili tamir / ayrılmış protez işi kapanır
  const step = info.isGecici || info.isResimantasyon ? '' : resolveLabStepForAction(info, action);
  const tamir = info.isTamir ? TAMIR_LAB_ACTIONS[action] : info.isYukseklikKontrolu ? YUKSEKLIK_LAB_ACTIONS[action] : null;
  // Tamir ve yükseklik kontrolünde geçerli bir laba gönderim yanıtı yoksa ('' / 'none' / 'done') lab kaydı açılmaz
  if ((info.isTamir || info.isYukseklikKontrolu) && !tamir) return null;
  const protezTuru = info.isDesimante
    ? await resolvePatientImplantLabType(cleanHasta)
    : tamir
    ? tamir.protezTuru
    : info.protezTuru;

  // Resimantasyon hastanın tamir / ayrılmış protez işlerini protez türünden bağımsız arar
  let itemsQuery = supabase.from('lab_isleri').select('*').ilike('hasta', escapeLikePattern(cleanHasta));
  if (!info.isResimantasyon) itemsQuery = itemsQuery.eq('protez_turu', protezTuru);
  const { data: rows, error } = await itemsQuery;
  if (error) throw error;
  const items = (rows || [])
    .filter((r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === hastaLower)
    .map(mapLabRow);

  // Labdan gelmiş, henüz kapatılmamış işler (bu seansta kullanıldı).
  // Desimante / tamire giden protez teslim edilmiş eski bir iştir; açık lab işlerine dokunulmaz.
  // Başka dişlerin işi (ör. 36-37 işlenirken 15) açık kalır.
  const recTeeth = parseRecordTeeth(disNo);
  // Geçici ve kalıcı teslimde labda "Geldi" işaretlenmeden doğrudan simante edilen bekleyen işler de kapanır.
  const isOpenGelen = (it) => it.yon === 'gelen' && !parseLabNoteMetadata(it.not).isClosed;
  const isGeldiOrBekleniyor = (it) => it.durum === 'geldi' || it.durum === 'bekleniyor';
  let openArrived;
  if (info.isDesimante || tamir) {
    openArrived = [];
  } else if (info.isResimantasyon) {
    // Diş destekli resimantasyon yalnızca sabit protez tamirini; implant resimantasyonu ayrıca ayrılmış protezi kapatır
    openArrived = items.filter(
      (it) =>
        isOpenGelen(it) &&
        isGeldiOrBekleniyor(it) &&
        teethOverlap(it.disNo, recTeeth) &&
        (info.isImplantResimantasyon
          ? it.isAdi === AYRILMIS_PROTEZ_ITEM || it.protezTuru === SABIT_TAMIR_TURU
          : it.protezTuru === SABIT_TAMIR_TURU)
    );
  } else if (info.isGecici) {
    openArrived = items.filter(
      (it) =>
        isOpenGelen(it) && isGeldiOrBekleniyor(it) && it.isAdi === 'Geçici Protez' && teethOverlap(it.disNo, recTeeth)
    );
  } else if (info.isDelivery && !step) {
    openArrived = items.filter(
      (it) => isOpenGelen(it) && isGeldiOrBekleniyor(it) && teethOverlap(it.disNo, recTeeth)
    );
  } else {
    // Ara aşamada ("Geldi" işaretlenmeden klinikte kullanılan) bekleyen ara kalemler de kapanır;
    // Geçici Protez ve ileri aşamalar isLabItemConsumedByProcedure ile korunur.
    openArrived = items.filter(
      (it) =>
        isOpenGelen(it) &&
        teethOverlap(it.disNo, recTeeth) &&
        (it.durum === 'geldi' || (it.durum === 'bekleniyor' && isLabItemConsumedByProcedure(it, islem)))
    );
  }
  for (const it of openArrived) {
    await closeLabGelen(it.id, { nextStageName: step, tarih: isoTarih });
  }
  // Bu aşama yapıldıysa önceki aşamanın gönderimi laba çoktan gidip gelmiştir
  for (const it of items) {
    if (it.yon !== 'giden' || it.durum !== 'bekleniyor') continue;
    if (isLabStepPassed(it, { islem, disNo, tarih: isoTarih })) await closeWaitingGiden(it.id);
  }

  if (!step) {
    return {
      step: '',
      closedCount: openArrived.length,
      message: openArrived.length > 0 ? 'Lab işi teslim edildi olarak kapatıldı.' : '',
    };
  }

  const duplicate = items.find(
    (it) => it.yon === 'giden' && it.durum === 'bekleniyor' && it.isAdi === step && teethOverlap(it.disNo, recTeeth)
  );
  if (duplicate) {
    return { step, closedCount: openArrived.length, created: null, message: `Lab: "${step}" zaten gönderim bekliyor.` };
  }

  // Geçmiş tarihli kayıt: hastada sonraki aşama zaten yapılmışsa bu aşamanın gönderimi yeniden açılmaz
  const { data: recRows, error: recErr } = await fetchAllRows(() =>
    supabase.from(kayitOkumaTablosu()).select('*').ilike('hasta', escapeLikePattern(cleanHasta)).order('id')
  );
  if (recErr) throw recErr;
  const gecildi = (recRows || []).some(
    (r) =>
      String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === hastaLower &&
      !String(r.not_text || '').includes('[Anamnez]') &&
      isLabStepPassed(
        { protezTuru, isAdi: step, disNo, tarih: isoTarih },
        { islem: r.islem, disNo: r.dis_no, tarih: r.tarih, not: r.not_text }
      )
  );
  if (gecildi) {
    return {
      step,
      closedCount: openArrived.length,
      created: null,
      message: `Lab: sonraki aşama yapılmış, "${step}" gönderimi açılmadı.`,
    };
  }

  const rptStage = getRptStage(action);
  const beklenenler =
    step === REVIZYON_STEP_NAME
      ? rptStage
        ? [rptStage]
        : [...new Set(openArrived.map((it) => it.isAdi).filter(Boolean))]
      : getDefaultExpectsForStep(protezTuru, step, 0);
  const lastRenk = [...items].reverse().find((it) => it.renk)?.renk || '';
  const created = await addLabGidecek({
    hasta: cleanHasta,
    doktorId,
    protezTuru,
    lab: tamir ? tamir.lab : [...items].reverse().find((it) => it.lab)?.lab || info.lab,
    isAdi: step,
    disNo,
    renk: lastRenk,
    tarih: isoTarih,
    not: `Otomatik: ${islem}${
      isRptAction(action) ? ` (RPT${rptStage ? `: ${rptStage}` : ''})` : action === 'glaze' ? ' (Glaze)' : ''
    }`,
    beklenenler,
  });
  return {
    step,
    closedCount: openArrived.length,
    created,
    message: `Lab: "${protezTuru} — ${step}" gönderim bekleyenlere eklendi.`,
  };
}

async function applyLabAutomationSafe(args) {
  try {
    return await applyLabAutomation(args);
  } catch (err) {
    return { error: true, message: `(Lab işi otomatik eklenemedi: ${err?.message || 'bilinmeyen hata'})` };
  }
}

/**
 * Açık (kapatılmamış) gelen lab işlerini hastanın klinik kayıtlarıyla eşler; klinikte karşılığı
 * (geçici/kalıcı simantasyon, teslim, resimantasyon) işlenmiş olanları kapatır.
 * Eski kayıtlar ya da labda "Geldi" işaretlenmeden simante edilen işler "Labdan Beklenenler"de takılı kalmasın diye.
 */
export async function syncLabWithClinicRecords() {
  const isoOk = (v) => ISO_DATE_RE.test(String(v || ''));
  const lower = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR');

  const { data: gelenRows, error: gelenErr } = await fetchAllRows(() =>
    supabase.from('lab_isleri').select('*').eq('yon', 'gelen').in('durum', ['geldi', 'bekleniyor']).order('id')
  );
  if (gelenErr) throw gelenErr;
  const openItems = (gelenRows || [])
    .map(mapLabRow)
    .filter((it) => it.hasta && !parseLabNoteMetadata(it.not).isClosed);

  // "Laba Gidecekler": klinikte kalıcı teslimi yapılmış ama hâlâ gönderim bekleyen giden işler
  const { data: gidenRows, error: gidenErr } = await fetchAllRows(() =>
    supabase.from('lab_isleri').select('*').eq('yon', 'giden').eq('durum', 'bekleniyor').order('id')
  );
  if (gidenErr) throw gidenErr;
  const waitingGiden = (gidenRows || [])
    .map(mapLabRow)
    .filter((it) => it.hasta && it.protezTuru && isoOk(it.tarih));
  if (openItems.length === 0 && waitingGiden.length === 0) return { syncedCount: 0 };

  // Kaynak (giden) işin tarihi: referans tarih için
  const sourceIds = [...new Set(openItems.map((it) => it.kaynakId).filter(Boolean))];
  const sourceDateById = new Map();
  for (let i = 0; i < sourceIds.length; i += 100) {
    const { data: srcRows, error: srcErr } = await supabase
      .from('lab_isleri')
      .select('id, tarih')
      .in('id', sourceIds.slice(i, i + 100));
    if (srcErr) throw srcErr;
    (srcRows || []).forEach((r) => sourceDateById.set(r.id, r.tarih || ''));
  }

  // Yalnızca açık işi olan hastaların klinik kayıtları
  const patientNames = new Map();
  [...openItems, ...waitingGiden].forEach((it) => {
    if (!patientNames.has(lower(it.hasta))) patientNames.set(lower(it.hasta), it.hasta.trim());
  });
  const recsByPatient = new Map();
  const names = [...patientNames.entries()];
  for (let i = 0; i < names.length; i += 5) {
    await Promise.all(
      names.slice(i, i + 5).map(async ([key, name]) => {
        const { data, error } = await fetchAllRows(() =>
          supabase.from(kayitOkumaTablosu()).select('*').ilike('hasta', escapeLikePattern(name)).order('id')
        );
        if (error) throw error;
        const recs = (data || [])
          .filter(
            (r) =>
              lower(r.hasta) === key &&
              isoOk(r.tarih) &&
              !String(r.not_text || '').includes('[Anamnez]')
          )
          .sort((a, b) => (a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : 0));
        recsByPatient.set(key, recs);
      })
    );
  }

  // Aynı protez türünde kalıcı teslim / simantasyon kaydı mı (Monolitik Zirkon Provası dahil:
  // teslim === 'Teslim Edildi' ise siman alanı boş olsa bile kalıcı teslim sayılır)
  const isPermanentDeliveryRec = (rec, protezTuru) => {
    const info = getLabAutomationForProcedure(String(rec.islem || '').trim());
    if (!info || info.protezTuru !== protezTuru || info.isGecici) return false;
    const teslim = String(rec.teslim_durumu || '').trim();
    if (teslim.startsWith('Teslim Edilmedi')) return false;
    if (teslim === 'Teslim Edildi') return true;
    const siman = String(rec.simantasyon_durumu || '').trim();
    if (info.isDelivery && (!info.isDentin || siman.startsWith('Evet'))) return true;
    return siman.startsWith('Evet');
  };

  let syncedCount = 0;
  for (const it of openItems) {
    const recs = recsByPatient.get(lower(it.hasta)) || [];
    const refDate =
      (isoOk(sourceDateById.get(it.kaynakId)) && sourceDateById.get(it.kaynakId)) ||
      (isoOk(it.tarih) && it.tarih) ||
      String(it.createdAt || '').slice(0, 10);
    const refOk = isoOk(refDate);

    const matched = recs.find((rec) => {
      if (refOk && rec.tarih < refDate) return false;
      if (!teethOverlap(it.disNo, parseRecordTeeth(rec.dis_no))) return false;
      const islem = String(rec.islem || '').trim();
      const info = getLabAutomationForProcedure(islem);
      if (it.isAdi === 'Geçici Protez') {
        return Boolean(info?.isGecici) && info.protezTuru === it.protezTuru;
      }
      if (it.isAdi === AYRILMIS_PROTEZ_ITEM) return islem === IMPLANT_RESIMANTASYON_ISLEM;
      if (it.protezTuru === SABIT_TAMIR_TURU) {
        return islem === SABIT_PROTEZ_RESIMANTASYON_ISLEM || islem === IMPLANT_RESIMANTASYON_ISLEM;
      }
      return isPermanentDeliveryRec(rec, it.protezTuru);
    });
    if (matched) {
      await closeLabGelen(it.id, { nextStageName: '', tarih: matched.tarih });
      syncedCount += 1;
      continue;
    }

    // Kalıcı teslim yoksa: ara aşama kalemi kendi klinik aşamasında (ya da sonrasında) kullanılmış olabilir.
    // Geçici Protez, final kalemler, tamir ve ayrılmış protez yalnızca yukarıdaki kurallarla kapanır.
    if (it.isAdi === 'Geçici Protez' || it.isAdi === AYRILMIS_PROTEZ_ITEM || it.protezTuru === SABIT_TAMIR_TURU) continue;
    const stageMatched = recs.find((rec) => {
      if (refOk && rec.tarih < refDate) return false;
      if (!teethOverlap(it.disNo, parseRecordTeeth(rec.dis_no))) return false;
      const islem = String(rec.islem || '').trim();
      const info = getLabAutomationForProcedure(islem);
      if (!info || info.protezTuru !== it.protezTuru) return false;
      // Teslim edilmemiş kalıcı teslim kaydı ara kalemi kapatmaz
      if (isPermanentDeliveryInfo(info) && String(rec.teslim_durumu || '').trim().startsWith('Teslim Edilmedi')) {
        return false;
      }
      return isLabItemConsumedByProcedure(it, islem);
    });
    if (!stageMatched) continue;
    const stageInfo = getLabAutomationForProcedure(String(stageMatched.islem || '').trim());
    const nextStageName =
      getNextOutgoingStepForGelen(it.protezTuru, it.isAdi) || (stageInfo?.stage || 'Klinik Aşama');
    await closeLabGelen(it.id, { nextStageName, tarih: stageMatched.tarih });
    syncedCount += 1;
  }

  for (const it of waitingGiden) {
    const recs = recsByPatient.get(lower(it.hasta)) || [];
    // Teslimden sonra aynı gün RPT / Glaze olarak açılan iş teslimle kapanmaz
    const sameDayCloses = it.isAdi !== REVIZYON_STEP_NAME && it.isAdi !== "Glaze'e Gönderim";
    const delivered = recs.some(
      (rec) =>
        (rec.tarih > it.tarih || (rec.tarih === it.tarih && sameDayCloses)) &&
        teethOverlap(it.disNo, parseRecordTeeth(rec.dis_no)) &&
        isPermanentDeliveryRec(rec, it.protezTuru)
    );
    const passed = recs.some((rec) =>
      isLabStepPassed(it, { islem: rec.islem, disNo: rec.dis_no, tarih: rec.tarih, not: rec.not_text })
    );
    if (!delivered && !passed) continue;
    await closeWaitingGiden(it.id);
    syncedCount += 1;
  }
  return { syncedCount };
}

export async function deleteLabIs(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Kayıt ID eksik.');
  await supabase.from('lab_isleri').delete().eq('kaynak_id', cleanId).eq('durum', 'bekleniyor');
  await deleteByIdChecked('lab_isleri', cleanId);
  return { success: true };
}

// ---------------------------------------------------------------------------
// REÇETE & İLAÇLAR
// ---------------------------------------------------------------------------

function isMissingColumnOrTableError(err, keyword = '') {
  const code = String(err?.code || '');
  const msg = String(err?.message || err?.details || '').toLowerCase();
  const isSchema =
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('could not find');
  if (!isSchema) return false;
  return !keyword || msg.includes(keyword.toLowerCase());
}

function mapIlacRow(row) {
  return {
    id: row.id,
    ad: row.ad || '',
    etkenMadde: row.etken_madde || '',
    atcKodu: row.atc_kodu || '',
    barkod: row.barkod || '',
    kategori: normalizeIlacKategori(row.kategori || ''),
    form: row.form || '',
    adet: Number(row.adet) > 0 ? Number(row.adet) : 1,
    kullanim: row.kullanim || '',
    aciklama: row.aciklama || '',
    createdAt: row.created_at || '',
  };
}

function cleanItems(items) {
  return (Array.isArray(items) ? items : []).map(toReceteItem).filter((i) => i.ad);
}

function mapPresetRow(row) {
  return {
    id: row.id,
    ad: row.ad || '',
    aciklama: row.aciklama || '',
    ilaclar: cleanItems(row.ilaclar),
    createdAt: row.created_at || '',
  };
}

function mapReceteRow(row) {
  return {
    id: row.id,
    hasta: row.hasta || '',
    doktorId: row.doktor_id || '',
    tarih: row.tarih || '',
    neden: row.neden || '',
    ilaclar: cleanItems(row.ilaclar),
    not: row.not_text || '',
    createdAt: row.created_at || '',
  };
}

function cleanIlacFields(fields = {}, { includeMeta = true } = {}) {
  const out = {};
  if (fields.ad !== undefined) out.ad = String(fields.ad || '').trim();
  if (fields.etkenMadde !== undefined) out.etken_madde = String(fields.etkenMadde || '').trim();
  if (includeMeta && fields.atcKodu !== undefined) out.atc_kodu = String(fields.atcKodu || '').trim().toUpperCase();
  if (includeMeta && fields.barkod !== undefined) out.barkod = String(fields.barkod || '').trim();
  if (fields.kategori !== undefined) out.kategori = normalizeIlacKategori(fields.kategori);
  if (fields.form !== undefined) out.form = String(fields.form || '').trim();
  if (fields.adet !== undefined) {
    const n = Number.parseInt(fields.adet, 10);
    out.adet = Number.isFinite(n) && n > 0 ? n : 1;
  }
  if (fields.kullanim !== undefined) out.kullanim = String(fields.kullanim || '').trim();
  if (fields.aciklama !== undefined) out.aciklama = String(fields.aciklama || '').trim();
  return out;
}

function stripIlacMeta(row) {
  const { atc_kodu: _a, barkod: _b, ...rest } = row;
  return rest;
}

export async function getReceteData() {
  const results = await Promise.all(
    ['ilaclar', 'recete_presetleri', 'receteler'].map((table) =>
      fetchAllRows(() =>
        supabase.from(table).select('*').order('created_at', { ascending: true }).order('id')
      )
    )
  );
  const failed = results.find((r) => r.error);
  if (failed) throw failed.error;
  const [ilacRes, presetRes, receteRes] = results;
  return {
    ilaclar: (ilacRes.data || []).map(mapIlacRow),
    presetler: (presetRes.data || []).map(mapPresetRow),
    receteler: (receteRes.data || []).map(mapReceteRow),
    tableMissing: false,
  };
}

export async function seedReceteDefaults({ includePresets = true, normalizeCategories = false } = {}) {
  // İlaç listesi ve hazır reçeteler klinik geneli: yalnızca yönetici tohumlar.
  if (isDoctorRole()) return { ilacCount: 0, presetCount: 0, skipped: true };
  const { data: existingIlac, error: e1 } = await fetchAllRows(() =>
    supabase.from('ilaclar').select('*').order('id')
  );
  if (e1) throw e1;
  const known = new Map((existingIlac || []).map((r) => [normalizeIlacAdi(r.ad), r]));

  if (normalizeCategories) {
    const toFix = (existingIlac || []).filter((r) => {
      const norm = normalizeIlacKategori(r.kategori || '');
      return norm && norm !== (r.kategori || '');
    });
    for (const r of toFix) {
      await supabase.from('ilaclar').update({ kategori: normalizeIlacKategori(r.kategori || '') }).eq('id', r.id);
    }
  }

  const missingIlac = DEFAULT_ILACLAR.filter((d) => !known.has(normalizeIlacAdi(d.ad)));
  if (missingIlac.length > 0) {
    const rows = missingIlac.map((d) => cleanIlacFields(d));
    let { data: inserted, error: e2 } = await supabase.from('ilaclar').insert(rows).select('*');
    if (e2 && isMissingColumnOrTableError(e2)) {
      ({ data: inserted, error: e2 } = await supabase
        .from('ilaclar')
        .insert(rows.map(stripIlacMeta))
        .select('*'));
    }
    if (e2) throw e2;
    (inserted || []).forEach((r) => known.set(normalizeIlacAdi(r.ad), r));
  }

  let presetCount = 0;
  if (includePresets) {
    const { data: existingPresets, error: e3 } = await fetchAllRows(() =>
      supabase.from('recete_presetleri').select('ad').order('id')
    );
    if (e3) throw e3;
    const presetNames = new Set((existingPresets || []).map((p) => normalizeIlacAdi(p.ad)));
    const rows = DEFAULT_PRESETLER.filter((p) => !presetNames.has(normalizeIlacAdi(p.ad))).map((p) => ({
      ad: p.ad,
      aciklama: p.aciklama || '',
      ilaclar: p.ilacAdlari
        .map((name) => known.get(normalizeIlacAdi(name)))
        .filter(Boolean)
        .map((row) => toReceteItem(mapIlacRow(row))),
    }));
    if (rows.length > 0) {
      const { error: e4 } = await supabase.from('recete_presetleri').insert(rows);
      if (e4) throw e4;
      presetCount = rows.length;
    }
  }
  return { ilacCount: missingIlac.length, presetCount };
}

export async function addIlac(fields) {
  const row = cleanIlacFields({ adet: 1, ...fields });
  if (!row.ad) throw new Error('İlaç adı boş bırakılamaz.');
  let { data, error } = await supabase.from('ilaclar').insert(row).select('*').single();
  if (error && isMissingColumnOrTableError(error)) {
    ({ data, error } = await supabase.from('ilaclar').insert(stripIlacMeta(row)).select('*').single());
  }
  if (error) throw error;
  return mapIlacRow(data);
}

export async function updateIlac(id, fields) {
  const cleanId = String(id || '').trim();
  const patch = cleanIlacFields(fields);
  if (patch.ad === '') throw new Error('İlaç adı boş bırakılamaz.');
  let { data, error } = await supabase.from('ilaclar').update(patch).eq('id', cleanId).select('*').single();
  if (error && isMissingColumnOrTableError(error)) {
    ({ data, error } = await supabase
      .from('ilaclar')
      .update(stripIlacMeta(patch))
      .eq('id', cleanId)
      .select('*')
      .single());
  }
  if (error) throw error;
  return mapIlacRow(data);
}

export async function deleteIlac(id) {
  await deleteByIdChecked('ilaclar', id);
  return { success: true };
}

export async function addPreset(fields) {
  const row = {
    ad: String(fields?.ad || '').trim(),
    aciklama: String(fields?.aciklama || '').trim(),
    ilaclar: cleanItems(fields?.ilaclar),
  };
  if (!row.ad) throw new Error('Preset adı boş bırakılamaz.');
  if (!row.ilaclar.length) throw new Error('Presete en az bir ilaç ekleyin.');
  const { data, error } = await supabase.from('recete_presetleri').insert(row).select('*').single();
  if (error) throw error;
  return mapPresetRow(data);
}

export async function updatePreset(id, fields) {
  const patch = {};
  if (fields.ad !== undefined) {
    patch.ad = String(fields.ad || '').trim();
    if (!patch.ad) throw new Error('Preset adı boş bırakılamaz.');
  }
  if (fields.aciklama !== undefined) patch.aciklama = String(fields.aciklama || '').trim();
  if (fields.ilaclar !== undefined) {
    patch.ilaclar = cleanItems(fields.ilaclar);
    if (!patch.ilaclar.length) throw new Error('Presete en az bir ilaç ekleyin.');
  }
  const { data, error } = await supabase.from('recete_presetleri').update(patch).eq('id', id).select('*').single();
  if (error) throw error;
  return mapPresetRow(data);
}

export async function deletePreset(id) {
  await deleteByIdChecked('recete_presetleri', id);
  return { success: true };
}

export async function addRecete(fields) {
  const row = {
    hasta: String(fields?.hasta || '').trim(),
    doktor_id: String(fields?.doktorId || '').trim() || null,
    tarih: String(fields?.tarih || '').trim(),
    neden: String(fields?.neden || '').trim(),
    ilaclar: cleanItems(fields?.ilaclar),
    not_text: String(fields?.not || '').trim(),
  };
  if (!row.hasta) throw new Error('Hasta adı boş bırakılamaz.');
  if (!row.tarih) throw new Error('Reçete tarihini seçiniz.');
  if (!row.ilaclar.length) throw new Error('Reçeteye en az bir ilaç ekleyin.');
  const { data, error } = await supabase.from('receteler').insert(row).select('*').single();
  if (error) throw error;
  await ensurePatientExists(row.hasta, { doktorId: row.doktor_id || '' }).catch(() => {});
  return mapReceteRow(data);
}

export async function updateRecete(id, fields) {
  const patch = {};
  if (fields.hasta !== undefined) {
    patch.hasta = String(fields.hasta || '').trim();
    if (!patch.hasta) throw new Error('Hasta adı boş bırakılamaz.');
  }
  if (fields.doktorId !== undefined) patch.doktor_id = String(fields.doktorId || '').trim() || null;
  if (fields.tarih !== undefined) {
    patch.tarih = String(fields.tarih || '').trim();
    if (!patch.tarih) throw new Error('Reçete tarihini seçiniz.');
  }
  if (fields.neden !== undefined) patch.neden = String(fields.neden || '').trim();
  if (fields.ilaclar !== undefined) {
    patch.ilaclar = cleanItems(fields.ilaclar);
    if (!patch.ilaclar.length) throw new Error('Reçeteye en az bir ilaç ekleyin.');
  }
  if (fields.not !== undefined) patch.not_text = String(fields.not || '').trim();
  const { data, error } = await supabase.from('receteler').update(patch).eq('id', id).select('*').single();
  if (error) throw error;
  if (patch.hasta) {
    await ensurePatientExists(patch.hasta, { doktorId: patch.doktor_id || '' }).catch(() => {});
  }
  return mapReceteRow(data);
}

export async function deleteRecete(id) {
  await deleteByIdChecked('receteler', id);
  return { success: true };
}

export async function getHastaReceteleri(hastaAdi) {
  const target = String(hastaAdi || '').trim();
  if (!target) return { receteler: [], tableMissing: false };
  const lower = target.toLocaleLowerCase('tr-TR');
  const { data, error } = await fetchAllRows(() =>
    supabase.from('receteler').select('*').ilike('hasta', escapeLikePattern(target)).order('id')
  );
  if (error) throw error;
  const receteler = (data || [])
    .filter((r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === lower)
    .map(mapReceteRow)
    .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.createdAt.localeCompare(a.createdAt));
  return { receteler, tableMissing: false };
}

// ---------------------------------------------------------------------------
// HASTA SAĞLIK BİLGİLERİ (Alerji, Sistemik Hastalık, Kullandığı Kronik İlaçlar)
// ---------------------------------------------------------------------------

const CHRONIC_MARKER_RE = /\n?<!--KRONIK_ILAC:([\s\S]*?)-->$/;

function cleanEtiketler(list) {
  return [...new Set((Array.isArray(list) ? list : []).map((t) => String(t || '').trim()).filter(Boolean))];
}

function cleanKullandigiIlaclar(list) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    if (!raw) continue;
    const item =
      typeof raw === 'string'
        ? { ad: raw.trim(), etkenMadde: '', atcKodu: '', barkod: '', kategori: '', dozNot: '' }
        : {
            ad: String(raw.ad || '').trim(),
            etkenMadde: String(raw.etkenMadde || '').trim(),
            atcKodu: String(raw.atcKodu || '').trim().toUpperCase(),
            barkod: String(raw.barkod || '').trim(),
            kategori: String(raw.kategori || '').trim(),
            dozNot: String(raw.dozNot || '').trim(),
          };
    if (!item.ad) continue;
    const key = normalizeIlacAdi(item.ad);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

// alerjik_ilaclar sütunu açılmamış veritabanlarında alerjik ilaçlar notun sonunda görünmez bir işaretle saklanır
const ALLERGY_MARKER_RE = /\n?<!--ALERJIK_ILAC:([\s\S]*?)-->/;

function unpackSaglikRow(row) {
  let rawNot = String(row?.not_text || '');
  let embeddedAllergies = [];
  const am = rawNot.match(ALLERGY_MARKER_RE);
  if (am) {
    rawNot = (rawNot.slice(0, am.index) + rawNot.slice(am.index + am[0].length)).trim();
    try {
      embeddedAllergies = cleanKullandigiIlaclar(JSON.parse(am[1]));
    } catch {
      embeddedAllergies = [];
    }
  }
  const colAllergies = cleanKullandigiIlaclar(row?.alerjik_ilaclar);
  const alerjikIlaclar = colAllergies.length > 0 ? colAllergies : embeddedAllergies;
  let cleanNot = rawNot;
  let embeddedMeds = [];
  const m = rawNot.match(CHRONIC_MARKER_RE);
  if (m) {
    cleanNot = rawNot.slice(0, m.index).trim();
    try {
      embeddedMeds = cleanKullandigiIlaclar(JSON.parse(m[1]));
    } catch {
      embeddedMeds = [];
    }
  }
  const colMeds = cleanKullandigiIlaclar(row?.kullandigi_ilaclar);
  const kullandigiIlaclar = colMeds.length > 0 ? colMeds : embeddedMeds;
  return {
    etiketler: cleanEtiketler(row?.etiketler),
    kullandigiIlaclar,
    alerjikIlaclar,
    not: cleanNot,
    tableMissing: false,
  };
}

function packNotWithFallbackMeds(not, meds, allergies = []) {
  let out = String(not || '').trim();
  if (meds.length) {
    const marker = `<!--KRONIK_ILAC:${JSON.stringify(meds)}-->`;
    out = out ? `${out}\n${marker}` : marker;
  }
  if (allergies.length) {
    const marker = `<!--ALERJIK_ILAC:${JSON.stringify(allergies)}-->`;
    out = out ? `${out}\n${marker}` : marker;
  }
  return out;
}

async function findSaglikRow(target) {
  const lower = target.toLocaleLowerCase('tr-TR');
  const { data, error } = await supabase.from('hasta_saglik').select('*').ilike('hasta', escapeLikePattern(target));
  if (error) return { row: null, error };
  const row = (data || []).find((r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === lower);
  return { row: row || null, error: null };
}

export async function getHastaSaglik(hastaAdi) {
  const target = String(hastaAdi || '').trim();
  const empty = { etiketler: [], kullandigiIlaclar: [], alerjikIlaclar: [], not: '', tableMissing: false };
  if (!target) return empty;
  const { row, error } = await findSaglikRow(target);
  if (error) throw error;
  if (!row) return empty;
  return unpackSaglikRow(row);
}

export async function saveHastaSaglik(
  hastaAdi,
  { etiketler = [], kullandigiIlaclar = [], alerjikIlaclar, not = '' } = {}
) {
  const target = String(hastaAdi || '').trim();
  if (!target) throw new Error('Hasta adı belirtilmelidir.');
  const cleanedEtiketler = cleanEtiketler(etiketler);
  const cleanedMeds = cleanKullandigiIlaclar(kullandigiIlaclar);
  const cleanedNot = String(not || '').trim();
  const emptyResult = { etiketler: [], kullandigiIlaclar: [], alerjikIlaclar: [], not: '' };

  const { row, error } = await findSaglikRow(target);
  if (error) throw error;
  // alerjikIlaclar gönderilmediyse (eski çağrılar) kayıtlı alerji listesi korunur
  const allergySource = alerjikIlaclar === undefined ? (row ? unpackSaglikRow(row).alerjikIlaclar : []) : alerjikIlaclar;
  const cleanedAllergies = cleanKullandigiIlaclar(allergySource).map(({ ad, etkenMadde, atcKodu }) => ({
    ad,
    etkenMadde,
    atcKodu,
  }));
  const isEmpty =
    cleanedEtiketler.length === 0 && cleanedMeds.length === 0 && cleanedAllergies.length === 0 && !cleanedNot;

  if (row && isEmpty) {
    const res = await supabase.from('hasta_saglik').delete().eq('id', row.id);
    if (res.error) throw res.error;
    return emptyResult;
  }
  if (isEmpty) {
    return emptyResult;
  }

  // Önce yerel sütunlarla kaydedilir; Supabase'de kullandigi_ilaclar / alerjik_ilaclar sütunu henüz
  // açılmadıysa o liste notun sonuna görünmez işaretle eklenerek geriye dönük uyumlu kaydedilir.
  let useMedsCol = true;
  let useAllergyCol = true;
  let res = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const payload = {
      etiketler: cleanedEtiketler,
      not_text: packNotWithFallbackMeds(
        cleanedNot,
        useMedsCol ? [] : cleanedMeds,
        useAllergyCol ? [] : cleanedAllergies
      ),
      updated_at: new Date().toISOString(),
    };
    if (useMedsCol) payload.kullandigi_ilaclar = cleanedMeds;
    if (useAllergyCol) payload.alerjik_ilaclar = cleanedAllergies;
    res = row
      ? await supabase.from('hasta_saglik').update(payload).eq('id', row.id)
      : await supabase.from('hasta_saglik').insert({ hasta: target, ...payload });
    if (!res?.error) break;
    if (useAllergyCol && isMissingColumnOrTableError(res.error, 'alerjik_ilaclar')) {
      useAllergyCol = false;
      continue;
    }
    if (useMedsCol && isMissingColumnOrTableError(res.error, 'kullandigi_ilaclar')) {
      useMedsCol = false;
      continue;
    }
    break;
  }

  if (res?.error) throw res.error;
  return {
    etiketler: cleanedEtiketler,
    kullandigiIlaclar: cleanedMeds,
    alerjikIlaclar: cleanedAllergies,
    not: cleanedNot,
  };
}

// ---------------------------------------------------------------------------
// KONSÜLTASYONLAR (Tıbbi Konsültasyon İstekleri)
// ---------------------------------------------------------------------------

const LOCAL_KONS_KEY = 'klinik_takip_konsultasyonlar_v1';

function readLocalKonsultasyonlar() {
  try {
    const arr = JSON.parse(localStorage.getItem(LOCAL_KONS_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function writeLocalKonsultasyonlar(list) {
  try {
    localStorage.setItem(LOCAL_KONS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function mapKonsultasyonRow(row) {
  return {
    id: row.id,
    hasta: row.hasta || '',
    doktorId: row.doktor_id || row.doktorId || '',
    tarih: row.tarih || '',
    brans: row.brans || '',
    hastaliklar: Array.isArray(row.hastaliklar) ? row.hastaliklar : [],
    ilaclar: cleanKullandigiIlaclar(row.ilaclar),
    islemler: Array.isArray(row.islemler) ? row.islemler : [],
    metin: row.metin || '',
    not: row.not_text ?? row.not ?? '',
    cevap: {
      metin: row.cevap_metni || '',
      tarih: row.cevap_tarihi || '',
      hekim: row.cevap_hekim || '',
      kase: row.cevap_kase || '',
      sonuc: row.cevap_sonuc || '',
    },
    createdAt: row.created_at || row.createdAt || '',
  };
}

export const KONSULTASYON_CEVAP_SONUCLARI = [
  'Uygun',
  'Koşullu uygun',
  'Uygun değil',
  'Ek tetkik istendi',
];

export function hasKonsultasyonCevap(k) {
  const c = k?.cevap || {};
  return Boolean(c.metin || c.sonuc || c.hekim || c.kase);
}

export async function saveKonsultasyonCevap(id, { metin = '', tarih = '', hekim = '', kase = '', sonuc = '' } = {}) {
  if (!id || String(id).startsWith('local_')) {
    throw new Error('Bu konsültasyon yalnızca yerelde kayıtlı; önce buluta aktarılmalı.');
  }
  const cleanTarih = String(tarih || '').trim();
  if (cleanTarih && !/^\d{4}-\d{2}-\d{2}$/.test(cleanTarih)) {
    throw new Error('Geçerli bir cevap tarihi seçiniz.');
  }
  const { data, error } = await supabase
    .from('konsultasyonlar')
    .update({
      cevap_metni: String(metin || '').trim(),
      cevap_tarihi: cleanTarih,
      cevap_hekim: String(hekim || '').trim(),
      cevap_kase: String(kase || '').trim(),
      cevap_sonuc: String(sonuc || '').trim(),
    })
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(YETKI_YOK_MESAJI);
  return { item: mapKonsultasyonRow(data) };
}

// Konsültasyon kağıdı fotoğrafları (filmler tablosunda "Konsültasyon Kağıdı" türünde tutulur)
export async function getKonsultasyonKagitlari(hasta = '') {
  const name = String(hasta || '').trim();
  const { data, error } = await fetchAllRows(() => {
    let q = supabase.from('filmler').select('*').eq('film_turu', KONSULTASYON_KAGIDI);
    if (name) q = q.ilike('hasta', escapeLikePattern(name));
    return q.order('film_tarihi', { ascending: false }).order('id');
  });
  if (error) {
    if (isMissingColumnOrTableError(error)) return { items: [], urls: {} };
    throw error;
  }
  const items = (data || []).map(mapFilmRow);
  const urls = await getSignedFilmUrls(
    items.flatMap((f) => [f.thumbPath, f.storagePath]).filter(Boolean)
  ).catch(() => ({}));
  return { items, urls };
}

export async function linkKagitToKonsultasyon(filmId, konsultasyonId) {
  if (!filmId) throw new Error('Kağıt kaydı bulunamadı.');
  const { data, error } = await supabase
    .from('filmler')
    .update({ konsultasyon_id: String(konsultasyonId || '').trim() || null })
    .eq('id', filmId)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(YETKI_YOK_MESAJI);
  return { success: true };
}

// YYYY-MM-DD biçiminde ve takvimde gerçekten var olan bir gün mü? (31 Şubat, yarım yazılmış yıl geçmez)
export function isGecerliKonsultasyonTarihi(tarih) {
  const s = String(tarih || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && toIsoDateLocal(parseIsoDateLocal(s)) === s;
}

// Konsültasyon metnindeki ilk "Tarih: ..." satırını kayıt tarihiyle eşitler; satır yoksa metne dokunmaz.
export function syncKonsultasyonTarihSatiri(metin, tarih) {
  return String(metin || '').replace(/^Tarih:.*$/m, `Tarih: ${formatDateTR(tarih)}`);
}

// Kayıtlı konsültasyonun metnini ve/veya tarihini günceller; verilmeyen alana dokunulmaz.
// Tarih verildiğinde metindeki "Tarih:" satırı da onunla eşitlenir.
export async function updateKonsultasyon(id, { tarih, metin } = {}) {
  const tarihVar = tarih !== undefined;
  const metinVar = metin !== undefined;
  const cleanTarih = String(tarih || '').trim();
  if (tarihVar && !isGecerliKonsultasyonTarihi(cleanTarih)) {
    throw new Error('Geçerli bir konsültasyon tarihi seçiniz.');
  }
  const cleanMetin = String(metin || '').trim();
  if (metinVar && !cleanMetin) throw new Error('Konsültasyon metni boş olamaz.');
  if (!id) throw new Error('Konsültasyon kaydı bulunamadı.');

  const buildPatch = (mevcutMetin) => {
    const patch = {};
    if (tarihVar) patch.tarih = cleanTarih;
    const temel = metinVar ? cleanMetin : mevcutMetin || '';
    const yeniMetin = tarihVar ? syncKonsultasyonTarihSatiri(temel, cleanTarih) : temel;
    if (metinVar || yeniMetin !== (mevcutMetin || '')) patch.metin = yeniMetin;
    return patch;
  };

  if (String(id).startsWith('local_')) {
    const list = readLocalKonsultasyonlar();
    const current = list.find((x) => x.id === id);
    if (!current) throw new Error('Konsültasyon kaydı bulunamadı.');
    const next = { ...current, ...buildPatch(current.metin) };
    writeLocalKonsultasyonlar(list.map((x) => (x.id === id ? next : x)));
    return { item: mapKonsultasyonRow(next) };
  }

  // Yalnızca tarih değişiyorsa "Tarih:" satırını eşitlemek için kayıtlı metin okunur
  let mevcutMetin = '';
  if (!metinVar) {
    const { data: current, error: readError } = await supabase
      .from('konsultasyonlar')
      .select('metin')
      .eq('id', id)
      .maybeSingle();
    if (readError) throw readError;
    if (!current) throw new Error(YETKI_YOK_MESAJI);
    mevcutMetin = current.metin;
  }
  const patch = buildPatch(mevcutMetin);
  if (Object.keys(patch).length === 0) throw new Error('Güncellenecek bir alan yok.');

  const { data, error } = await supabase
    .from('konsultasyonlar')
    .update(patch)
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(YETKI_YOK_MESAJI);
  return { item: mapKonsultasyonRow(data) };
}

export async function updateKonsultasyonTarih(id, tarih) {
  return updateKonsultasyon(id, { tarih: String(tarih || '') });
}

export async function getKonsultasyonlar() {
  const { data, error } = await fetchAllRows(() =>
    supabase
      .from('konsultasyonlar')
      .select('*')
      .order('tarih', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
  );
  if (error) {
    if (isMissingColumnOrTableError(error)) {
      const items = readLocalKonsultasyonlar()
        .map(mapKonsultasyonRow)
        .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.createdAt.localeCompare(a.createdAt));
      return { items, localOnly: true };
    }
    throw error;
  }
  return { items: (data || []).map(mapKonsultasyonRow), localOnly: false };
}

export async function addKonsultasyon(fields) {
  const tarih = String(fields?.tarih || '').trim();
  if (tarih && !isGecerliKonsultasyonTarihi(tarih)) {
    throw new Error('Geçerli bir konsültasyon tarihi seçiniz.');
  }
  const row = {
    hasta: String(fields?.hasta || '').trim(),
    doktor_id: String(fields?.doktorId || '').trim() || null,
    tarih: tarih || toIsoDateLocal(new Date()),
    brans: String(fields?.brans || '').trim(),
    hastaliklar: cleanEtiketler(fields?.hastaliklar),
    ilaclar: cleanKullandigiIlaclar(fields?.ilaclar),
    islemler: cleanEtiketler(fields?.islemler),
    metin: String(fields?.metin || '').trim(),
    not_text: String(fields?.not || '').trim(),
  };
  if (!row.hasta) throw new Error('Hasta adı boş bırakılamaz.');
  if (!row.metin) throw new Error('Konsültasyon metni boş bırakılamaz.');

  const { data, error } = await supabase.from('konsultasyonlar').insert(row).select('*').single();
  if (error) {
    if (isMissingColumnOrTableError(error)) {
      const localItem = mapKonsultasyonRow({
        ...row,
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        created_at: new Date().toISOString(),
      });
      const existing = readLocalKonsultasyonlar();
      writeLocalKonsultasyonlar([localItem, ...existing]);
      return { item: localItem, localOnly: true };
    }
    throw error;
  }
  await ensurePatientExists(row.hasta, { doktorId: row.doktor_id || '' }).catch(() => {});
  // Daha önce yüklenip bağlanamamış konsültasyon kağıtlarını bu yeni kayda bağla
  await supabase
    .from('filmler')
    .update({ konsultasyon_id: data.id })
    .eq('film_turu', KONSULTASYON_KAGIDI)
    .is('konsultasyon_id', null)
    .ilike('hasta', escapeLikePattern(row.hasta))
    .then(
      () => {},
      () => {}
    );
  return { item: mapKonsultasyonRow(data), localOnly: false };
}

export async function deleteKonsultasyon(id) {
  if (String(id || '').startsWith('local_')) {
    writeLocalKonsultasyonlar(readLocalKonsultasyonlar().filter((x) => x.id !== id));
    return { success: true };
  }
  const { data: silinen, error } = await supabase.from('konsultasyonlar').delete().eq('id', id).select('id');
  if (error && !isMissingColumnOrTableError(error)) throw error;
  if (!error && (!silinen || silinen.length === 0)) throw new Error(YETKI_YOK_MESAJI);
  writeLocalKonsultasyonlar(readLocalKonsultasyonlar().filter((x) => x.id !== id));
  return { success: true };
}

// ---------------------------------------------------------------------------
// BUGÜN ÖZET EKRANI
// ---------------------------------------------------------------------------

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function daysBetweenIso(fromIso, toIso) {
  if (!ISO_DATE_RE.test(fromIso || '') || !ISO_DATE_RE.test(toIso || '')) return null;
  return Math.round((parseIsoDateLocal(toIso) - parseIsoDateLocal(fromIso)) / 86400000);
}

export async function getTodayDashboardData({ labWarnDays = 5 } = {}) {
  const safeLabWarn = Math.max(1, Number(labWarnDays) || 5);

  const now = new Date();
  const todayIso = toIsoDateLocal(now);
  const next7Iso = addDaysIso(todayIso, 7);
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const monthPrefix = `${curYear}-${String(curMonth).padStart(2, '0')}`;

  const doktorId = getDoktorId();
  const [doctors, scheduleRes, notesRes, labRes, recordsRes, paymentsRes, kararBekleyenHastalar, hastalarimRes] = await Promise.all([
    getDoctors().catch(() => []),
    getScheduleData(todayIso, next7Iso),
    getNotes().catch(() => ({ notes: [], okunamadi: true })),
    getLabIsleri().catch(() => ({ items: [] })),
    fetchAllRows(() =>
      supabase
        .from(kayitOkumaTablosu())
        .select('id, tarih, hasta, doktor_id, dis_no, islem, adet, toplam_prim, toplam_ucret, not_text, teslim_durumu')
        .order('id')
    ),
    // Klinik tahsilatı doktor hesabında gösterilmez, bu yüzden hiç sorgulanmaz
    isDoctorRole()
      ? { data: [] }
      : fetchAllRows(() => supabase.from('odemeler').select('*').like('tarih', `${monthPrefix}%`).order('id')),
    getKararBekleyenHastalar(todayIso).catch(() => []),
    doktorId
      ? fetchAllRows(() => supabase.from('hastalar').select('id, hasta_adi').eq('doktor_id', doktorId).order('id'))
      : { data: [] },
  ]);

  if (hastalarimRes.error) throw hastalarimRes.error;
  if (recordsRes?.error) throw recordsRes.error;
  if (paymentsRes?.error) throw paymentsRes.error;

  const todayShiftsByDoctor = scheduleRes.shifts?.[todayIso] || {};
  const allWindowAppts = scheduleRes.appointments || [];
  const todayAppointments = allWindowAppts.filter((a) => a.tarih === todayIso);
  const upcomingAppointments = allWindowAppts.filter((a) => a.durum === 'Planlandı');

  const labItems = labRes?.items || [];
  const labById = new Map(labItems.map((i) => [i.id, i]));
  const pendingLabs = labItems
    .filter((i) => i.yon === 'gelen' && i.durum === 'bekleniyor')
    .map((item) => {
      const sentDate = labById.get(item.kaynakId)?.tarih || '';
      const daysWaiting = daysBetweenIso(sentDate, todayIso);
      const isDelayed = daysWaiting !== null && daysWaiting >= safeLabWarn;
      return { ...item, sentDate, daysWaiting, isDelayed };
    })
    .sort((a, b) => compareLabBeklenen(a, b, (i) => labById.get(i.kaynakId)));

  const delayedLabs = pendingLabs.filter((i) => i.isDelayed);
  const arrivedTodayLabs = labItems.filter(
    (i) => i.yon === 'gelen' && i.durum === 'geldi' && i.tarih === todayIso
  );
  const waitingPickupLabs = labItems
    .filter((i) => i.yon === 'giden' && i.durum === 'bekleniyor')
    .sort(compareLabGidecek);
  const readyInClinicLabs = labItems
    .filter((i) => i.yon === 'gelen' && i.durum === 'geldi' && !parseLabNoteMetadata(i.not).isClosed)
    .sort((a, b) => (a.tarih || '9999-99-99').localeCompare(b.tarih || '9999-99-99'));

  const rawRecords = (recordsRes?.data || []).map((row) => ({
    id: row.id,
    tarih: row.tarih || '',
    hasta: row.hasta || '',
    doktorId: row.doktor_id || '',
    disNo: row.dis_no || '',
    islem: row.islem || '',
    adet: Number(row.adet) || 0,
    toplamPrim: Number(row.toplam_prim) || 0,
    toplamUcret: Number(row.toplam_ucret) || 0,
    not: row.not_text || '',
    teslimDurumu: row.teslim_durumu || '',
  }));

  let totalPrim = 0;
  let recordRows = 0;
  let todayPrim = 0;
  let todayRecordsCount = 0;

  rawRecords.forEach((rec) => {
    if (String(rec.tarih || '').startsWith(monthPrefix) && !isNonClinicalRecord(rec)) {
      totalPrim += rec.toplamPrim;
      recordRows += 1;
      if (rec.tarih === todayIso) {
        todayPrim += rec.toplamPrim;
        todayRecordsCount += 1;
      }
    }
  });

  const monthPayments = (paymentsRes?.data || []).map(mapPaymentRow);
  const monthlyCollected = tahsilatToplami(monthPayments);
  const todayCollected = tahsilatToplami(monthPayments.filter((p) => p.tarih === todayIso));

  const ozet = {
    todayIso,
    doctors,
    todayShiftsByDoctor,
    todayAppointments,
    upcomingAppointments,
    hatirlatilanNotlar: hatirlatilanNotlar(notesRes.notes, todayIso),
    notlarOkunamadi: Boolean(notesRes.okunamadi),
    pendingLabs,
    delayedLabs,
    arrivedTodayLabs,
    waitingPickupLabs,
    readyInClinicLabs,
    kararBekleyenHastalar,
    todayStats: {
      recordsCount: todayRecordsCount,
      prim: todayPrim,
      collected: todayCollected,
    },
    currentMonthSummary: {
      year: curYear,
      month: curMonth,
      totalPrim,
      monthlyCollected,
      recordRows,
    },
  };
  if (!isDoctorRole()) return ozet;
  // Doktor hesabının ana sayfasında yalnızca kendi randevuları, lab işleri, hastaları, notları ve genel klinik notları bulunur
  const hekim = { doktorId, hastalar: hastaAdKumesi((hastalarimRes.data || []).map((h) => h.hasta_adi)) };
  return { ...hekimeOzelOzet(ozet, hekim), hekim };
}

// ---------------------------------------------------------------------------
// ORTODONTİ
// ---------------------------------------------------------------------------

function mapOrtoRow(row) {
  return {
    id: row.id,
    hastaId: row.hasta_id,
    hasta: row.hasta_adi || '',
    telefon: row.telefon || '',
    doktorId: row.doktor_id || '',
    asama: row.asama || 'ilk_muayene',
    tedaviTuru: row.tedavi_turu || '',
    cene: row.cene || '',
    pekistirmeUst: row.pekistirme_ust || '',
    pekistirmeAlt: row.pekistirme_alt || '',
    // Kartta elle / sökümle yazılan pekiştirme durumunun tarihi (kayıtla karşılaştırmak için)
    pekistirmeUstTarih: row.pekistirme_ust_tarih || '',
    pekistirmeAltTarih: row.pekistirme_alt_tarih || '',
    pekistirmeBaslangic: row.pekistirme_baslangic || '',
    baslangicTarihi: row.baslangic_tarihi || '',
    sonKontrol: row.son_kontrol || '',
    sonrakiKontrol: row.sonraki_kontrol || '',
    sonrakiKontrolBaz: row.sonraki_kontrol_baz || '',
    kontrolAraligi: row.kontrol_araligi || '1a',
    // Başka hekimin yüzdesi doktor hesabına NULL gelir
    primYuzde: row.prim_yuzde === null || row.prim_yuzde === undefined ? null : Number(row.prim_yuzde),
    not: row.not_text || '',
  };
}

const ORTO_DONEM_TABLO_YOK =
  'Tedavi dönemi tablosu henüz kurulmadı ya da eski sürümde. Önce supabase_orto_donem.sql dosyasının güncel halinin veritabanına uygulanması gerekiyor.';
const ortoDonemHatasi = (error) => {
  if (isMissingColumnOrTableError(error)) return new Error(ORTO_DONEM_TABLO_YOK);
  if (isDuplicateKeyError(error)) return new Error('Bu çenede aynı tarihte başlayan aynı tedavi zaten kayıtlı.');
  return error;
};

function mapOrtoDonemRow(row) {
  return {
    id: row.id,
    hastaId: row.hasta_id,
    cene: row.cene,
    tur: row.tur,
    planli: Boolean(row.planli),
    baslangic: row.baslangic || '',
    bitis: row.bitis || '',
    tahminiBitis: row.tahmini_bitis || '',
    plakNo: row.plak_no ?? null,
    plakToplam: row.plak_toplam ?? null,
    not: row.not_text || '',
    erkenNeden: row.erken_neden || '',
    donusNeden: row.donus_neden || '',
  };
}

// Orto takip listesi: kartlar + tedavi dönemleri + orto işlemleri + randevular + orto ödemeleri.
// Kartı açılmamış ama orto işlemi / randevusu olan hastalar otomatik kartla gelir (buildOrtoListe).
export async function getOrtoData() {
  const todayIso = toIsoDateLocal(new Date());
  const [doctors, kartRes, kayitRes, randevuRes, odemeRes, hastaRes, oranRes, donemRes, waAyar] = await Promise.all([
    getDoctors(),
    fetchAllRows(() => supabase.from('orto_gorunum').select('*').order('id')),
    fetchAllRows(() =>
      supabase
        .from(kayitOkumaTablosu())
        .select('id, hasta, tarih, islem, kategori, dis_no, not_text')
        .eq('kategori', ORTO_KATEGORI)
        .order('id')
    ),
    fetchAllRows(() => supabase.from('randevular').select('*').order('id')),
    fetchAllRows(() => supabase.from('odemeler').select('*').neq('orto_tur', '').order('id')),
    fetchAllRows(() => supabase.from('hastalar').select('id, hasta_adi, telefon').order('id')),
    isDoctorRole() ? { data: [] } : supabase.from('tarife').select('*').eq('kategori', ORTO_PRIM_ORANI_CATEGORY),
    fetchAllRows(() => supabase.from('orto_donemler').select('*').order('id')),
    isDoctorRole() ? null : getWaReminderSettings().catch(() => null),
  ]);
  const err = [kartRes, kayitRes, randevuRes, odemeRes, hastaRes, oranRes].find((r) => r.error)?.error;
  if (err) throw err;
  // Tablo kurulmamışsa dönemler yalnızca kayıtlardan ve karttan türetilir, elle düzenlenemez
  const donemHazir = !(donemRes.error && isMissingColumnOrTableError(donemRes.error));
  if (donemHazir && donemRes.error) throw donemRes.error;

  const ortoHekimleri = new Set(doctors.filter((d) => isOrtoKategori(d.uzmanlik)).map((d) => d.id));
  // MacroDental'in serbest metni ("orto kontrol") işlem adına çevrilerek tanınır
  const ortoRandevulari = (randevuRes.data || [])
    .map(mapAppointmentRow)
    .map((a) => {
      const kategori = detectProcedureMeta(a.islem).kategori;
      const ortoIslem = isOrtoKategori(kategori) ? a.islem : macrodentalIslemOner(a.islem).islem || a.islem;
      return { ...a, ortoIslem, kategori: detectProcedureMeta(ortoIslem).kategori };
    })
    .filter((a) => isOrtoKategori(a.kategori) || ortoHekimleri.has(a.doktorId));
  const records = (kayitRes.data || []).map((r) => ({
    hasta: r.hasta || '',
    tarih: r.tarih || '',
    islem: r.islem || '',
    kategori: r.kategori || '',
    disNo: r.dis_no || '',
    not: r.not_text || '',
  }));
  const payments = (odemeRes.data || []).map(mapPaymentRow);

  const liste = buildOrtoListe({
    todayIso,
    kartlar: (kartRes.data || []).map(mapOrtoRow),
    records,
    appointments: ortoRandevulari.filter((a) => a.durum === 'Planlandı' && a.tarih >= todayIso),
    izRandevulari: ortoRandevulari,
    payments,
    hastalar: (hastaRes.data || []).map((h) => ({ id: h.id, hasta: h.hasta_adi || '', telefon: h.telefon || '' })),
    doktorId: doctors.find((d) => d.aktif !== false && ortoHekimleri.has(d.id))?.id || '',
    primYuzde: isDoctorRole() ? null : getOrtoPrimOrani(oranRes.data || []),
    haric: isKayitsizDisHasta,
  });
  return {
    todayIso,
    klinikAdi: waAyar?.klinikAdi || 'Kliniğimiz',
    donemHazir,
    ...ortoListeyeGecmisEkle(liste, {
      todayIso,
      donemler: (donemRes.data || []).map(mapOrtoDonemRow),
      records,
      gelinmeyen: ortoRandevulari.filter((a) => a.durum === 'Gelmedi' && a.tarih <= todayIso),
      payments,
    }),
  };
}

const ORTO_PEKISTIRME_IDLERI = new Set(ORTO_PEKISTIRME_TURLERI.map((t) => t.id));
const ortoPekistirmeDegeri = (v) => (ORTO_PEKISTIRME_IDLERI.has(v) ? v : '');

function buildOrtoRow(p) {
  const tarihAlani = (v, ad) => {
    const t = String(v || '').trim();
    if (t && !ISO_DATE_RE.test(t)) throw new Error(`Geçerli bir ${ad} giriniz.`);
    return t;
  };
  const yuzde = Number(p.primYuzde);
  if (p.primYuzde === '' || !Number.isFinite(yuzde) || yuzde < 0 || yuzde > 100) {
    throw new Error('Hekim payı 0 ile 100 arasında olmalıdır.');
  }
  const bugun = toIsoDateLocal(new Date());
  const baslangic = tarihAlani(p.baslangicTarihi, 'başlangıç tarihi');
  const sonKontrol = tarihAlani(p.sonKontrol, 'son kontrol tarihi');
  const sonraki = tarihAlani(p.sonrakiKontrol, 'sonraki kontrol tarihi');
  if (baslangic > bugun) throw new Error('Başlangıç tarihi ileri bir tarih olamaz.');
  if (sonKontrol > bugun) throw new Error('Son kontrol tarihi ileri bir tarih olamaz.');
  const pekistirmeBaslangic = p.asama === 'pekistirme' ? tarihAlani(p.pekistirmeBaslangic, 'pekiştirme başlangıcı') || bugun : '';
  return {
    doktor_id: p.doktorId || null,
    asama: p.asama,
    tedavi_turu: p.tedaviTuru || '',
    cene: p.cene || '',
    pekistirme_ust: ortoPekistirmeDegeri(p.pekistirmeUst),
    pekistirme_alt: ortoPekistirmeDegeri(p.pekistirmeAlt),
    pekistirme_ust_tarih: tarihAlani(p.pekistirmeUstTarih, 'pekiştirme tarihi'),
    pekistirme_alt_tarih: tarihAlani(p.pekistirmeAltTarih, 'pekiştirme tarihi'),
    pekistirme_baslangic: pekistirmeBaslangic,
    baslangic_tarihi: baslangic,
    son_kontrol: sonKontrol,
    sonraki_kontrol: sonraki,
    sonraki_kontrol_baz: p.sonrakiKontrol
      ? [baslangic, sonKontrol, p.sonrakiKontrolBaz || ''].sort().pop()
      : '',
    kontrol_araligi: p.kontrolAraligi || varsayilanAralik(p.tedaviTuru, p.asama),
    prim_yuzde: yuzde,
    not_text: String(p.not || '').trim(),
    updated_at: new Date().toISOString(),
  };
}

// Anlaşılan orto ücretini ödeme kartına yazar. Tek ücret satırı varsa o güncellenir; ek ücret /
// indirim satırları girilmişse geçmişi bozmamak için fark yeni satır olarak eklenir.
export async function setOrtoAnlasilanUcret(hasta, tutar, tarih = '') {
  const hedef = roundCurrency(Number(tutar) || 0);
  if (hedef < 0) throw new Error('Anlaşılan ücret eksi olamaz.');
  const target = String(hasta || '').trim();
  const lower = target.toLocaleLowerCase('tr-TR');
  const { data, error } = await fetchAllRows(() =>
    // Orto satırları azdır; ad eşleşmesi Türkçe harf kurallarıyla istemcide yapılır (ilike I/ı bilmez).
    supabase.from('odemeler').select('*').neq('orto_tur', '').order('id')
  );
  if (error) throw error;
  const satirlar = (data || [])
    .map(mapPaymentRow)
    .filter((p) => p.hasta.trim().toLocaleLowerCase('tr-TR') === lower && p.toplamTutar !== 0);
  const mevcut = roundCurrency(satirlar.reduce((s, p) => s + p.toplamTutar, 0));
  if (mevcut === hedef) return;
  if (satirlar.length === 1 && (hedef > 0 || satirlar[0].tutar > 0)) {
    await updatePayment(satirlar[0].id, { ...satirlar[0], toplamTutar: hedef });
  } else if (satirlar.length === 1) {
    await deletePayment(satirlar[0].id);
  } else {
    await addPayment({
      hasta: target,
      tarih: satirlar.length === 0 && ISO_DATE_RE.test(tarih) ? tarih : toIsoDateLocal(new Date()),
      toplamTutar: roundCurrency(hedef - mevcut),
      tutar: 0,
      ortoTur: 'orto',
      aciklama: satirlar.length === 0 ? 'Ortodonti tedavi ücreti' : 'Ortodonti ücret değişikliği',
    });
  }
}

/** Tedavi dönemi ekler (id yoksa) ya da günceller. Kayıttan türetilen dönem ilk düzenlemede tabloya yazılır. */
export async function saveOrtoDonem(hastaId, d) {
  const tarih = (v, ad) => {
    const t = String(v || '').trim();
    if (t && !ISO_DATE_RE.test(t)) throw new Error(`Geçerli bir ${ad} giriniz.`);
    return t;
  };
  const sayi = (v, ad) => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 200) throw new Error(`${ad} 1 ile 200 arasında olmalıdır.`);
    return n;
  };
  const baslangic = tarih(d.baslangic, 'başlangıç tarihi');
  const bitis = tarih(d.bitis, 'bitiş tarihi');
  const bugun = toIsoDateLocal(new Date());
  if (baslangic > bugun) throw new Error('Başlangıç tarihi ileri bir tarih olamaz.');
  if (bitis > bugun) throw new Error('Bitiş ileri bir tarih olamaz; beklenen tarihi "Tahmini Bitiş" alanına yazın.');
  if (bitis && baslangic && bitis < baslangic) throw new Error('Bitiş tarihi başlangıçtan önce olamaz.');
  const plak = d.tur === 'plak';
  const plakNo = plak ? sayi(d.plakNo, 'Plak numarası') : null;
  const plakToplam = plak ? sayi(d.plakToplam, 'Toplam plak sayısı') : null;
  if (plakNo && plakToplam && plakNo > plakToplam) throw new Error('Plak numarası toplam plak sayısından büyük olamaz.');
  const row = {
    cene: d.cene,
    tur: d.tur,
    planli: Boolean(d.planli),
    baslangic,
    bitis,
    tahmini_bitis: tarih(d.tahminiBitis, 'tahmini bitiş tarihi'),
    plak_no: plakNo,
    plak_toplam: plakToplam,
    not_text: String(d.not || '').trim(),
    erken_neden: bitis ? String(d.erkenNeden || '').trim() : '',
    donus_neden: String(d.donusNeden || '').trim(),
    updated_at: new Date().toISOString(),
  };
  const { data, error } = d.id
    ? await supabase.from('orto_donemler').update(row).eq('id', d.id).select('id')
    : await supabase.from('orto_donemler').insert({ ...row, hasta_id: hastaId }).select('id');
  if (error) throw ortoDonemHatasi(error);
  if (!data || data.length === 0) throw new Error(YETKI_YOK_MESAJI);
  return { success: true, message: 'Tedavi dönemi kaydedildi.' };
}

async function ortoKartGuncelle(id, patch) {
  const { data, error } = await supabase
    .from('orto_hastalar')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(YETKI_YOK_MESAJI);
}

/**
 * Tedaviyi planlanandan erken bitirir: süren aktif dönemler nedeniyle kapanır; hasta pekiştirmeye geçer
 * (sonraki = 'pekistirme') ya da takipten çıkar ('bitti'). İstenirse söküm seansı ve yeni anlaşılan ücret yazılır.
 */
export async function bitirOrtoErken({ item, tarih, neden, not = '', sonraki = 'pekistirme', sokumYaz = false, anlasilan = null }) {
  if (!ISO_DATE_RE.test(tarih || '') || tarih > toIsoDateLocal(new Date())) throw new Error('Geçerli bir bitiş tarihi giriniz.');
  if (!neden) throw new Error('Erken bitirme nedenini seçin.');
  const yeniUcret = anlasilan === null ? null : Number(anlasilan);
  if (yeniUcret !== null && (!Number.isFinite(yeniUcret) || yeniUcret < 0)) throw new Error('Geçerli bir ücret giriniz.');
  const suren = item.donemler.filter((d) => d.acik && !pekistirmeDonemi(d.tur));
  if (suren.length === 0) throw new Error('Süren aktif tedavi yok.');
  if (suren.some((d) => d.baslangic > tarih)) throw new Error('Bitiş tarihi tedavi başlangıcından önce olamaz.');
  let yazilan = 0;
  try {
    for (const d of suren) {
      await saveOrtoDonem(item.hastaId, { ...d, bitis: tarih, erkenNeden: neden, not: [d.not, not.trim()].filter(Boolean).join(' · ') });
      yazilan += 1;
    }
    const telli = [...new Set(suren.filter((d) => telDonemi(d.tur)).map((d) => d.cene))];
    if (sokumYaz && telli.length > 0) {
      await saveOrtoSeans({
        item,
        tarih,
        islem: ORTO_ISLEM.sokum,
        cene: telli.length === 2 ? 'cift' : telli[0],
        not: `Tedavi erken bitirildi: ${neden}`,
        pekistirmePlani: sonraki === 'pekistirme',
      });
    }
    await ortoKartGuncelle(item.id, {
      asama: sonraki,
      sonraki_kontrol: '',
      sonraki_kontrol_baz: '',
      ...(sonraki === 'pekistirme' ? { pekistirme_baslangic: tarih, kontrol_araligi: '3a' } : {}),
    });
    if (yeniUcret !== null && yeniUcret !== item.anlasilan) await setOrtoAnlasilanUcret(item.hasta, yeniUcret);
  } catch (err) {
    if (yazilan === 0) throw err;
    throw Object.assign(new Error(`Erken bitirme yarım kaldı, hasta panelini kontrol edin: ${err.message}`), { kismi: true });
  }
  return { success: true, message: `${item.hasta}: tedavi erken bitirildi.` };
}

/**
 * Pekiştirmedeki hastayı yeniden aktif tedaviye alır. Önceki tedavi ve pekiştirme geçmişte kalır:
 * bitişi yalnızca kart aşamasından bilinen dönemler, aşama değişince yeniden açılmasın diye tarihleriyle yazılır.
 */
export async function ortoAktifeDon({ item, tarih, cene, tur, neden, not = '', sonrakiKontrol = '' }) {
  if (!ISO_DATE_RE.test(tarih || '') || tarih > toIsoDateLocal(new Date())) throw new Error('Geçerli bir dönüş tarihi giriniz.');
  if (!cene) throw new Error('Hangi çenede tedaviye dönüldüğünü seçin.');
  if (!tur) throw new Error('Yeni tedavi türünü seçin.');
  const ceneler = ortoTedaviCeneleri(cene);
  const donenler = item.donemler.filter((d) => ceneler.includes(d.cene));
  if (donenler.some((d) => d.acik && !pekistirmeDonemi(d.tur))) throw new Error('Bu çenede zaten süren bir aktif tedavi var.');
  if (donenler.some((d) => d.acik && d.baslangic > tarih)) throw new Error('Dönüş tarihi pekiştirme başlangıcından önce olamaz.');
  let yazilan = 0;
  try {
    for (const d of item.donemler) {
      const pekistirme = pekistirmeDonemi(d.tur);
      if (d.acik && pekistirme && ceneler.includes(d.cene)) await saveOrtoDonem(item.hastaId, { ...d, bitis: tarih });
      else if (d.kartKapatti && !pekistirme) await saveOrtoDonem(item.hastaId, { ...d, bitis: d.bitis || tarih });
      else if (d.acik && pekistirme && d.kaynak === 'kart') await saveOrtoDonem(item.hastaId, { ...d, bitis: '' });
      else continue;
      yazilan += 1;
    }
    for (const c of ceneler) {
      await saveOrtoDonem(item.hastaId, { cene: c, tur, baslangic: tarih, donusNeden: neden || 'Pekiştirmeden dönüş', not });
      yazilan += 1;
    }
    const aralik = varsayilanAralik(tur);
    await ortoKartGuncelle(item.id, {
      asama: 'aktif',
      pekistirme_baslangic: '',
      kontrol_araligi: aralik,
      sonraki_kontrol: sonrakiKontrol || aralikEkle(tarih, aralik),
      sonraki_kontrol_baz: [tarih, item.sonKontrol || ''].sort().pop(),
    });
  } catch (err) {
    if (yazilan === 0) throw err;
    throw Object.assign(new Error(`Aktif tedaviye dönüş yarım kaldı, hasta panelini kontrol edin: ${err.message}`), { kismi: true });
  }
  return { success: true, message: `${item.hasta}: aktif tedaviye alındı.` };
}

export async function deleteOrtoDonem(id) {
  await deleteByIdChecked('orto_donemler', id);
  return { success: true, message: 'Tedavi dönemi silindi.' };
}

// Karttaki çene seçimi. Çeneler aynıysa kartın tür / çene alanı yeter; farklıysa çene başına dönem yazılır
// (tedavi başlamadıysa "planlı").
async function ortoCeneTurleriniYaz(hastaId, { ust, alt }, { basladi, baslangic }) {
  const { error } = await supabase
    .from('orto_donemler')
    .delete()
    .eq('hasta_id', hastaId)
    .eq('planli', true);
  const farkli = Boolean(ust && alt && ust !== alt);
  if (error) {
    if (!farkli && isMissingColumnOrTableError(error)) return;
    throw ortoDonemHatasi(error);
  }
  if (!farkli) return;
  const ortak = { planli: !basladi, baslangic: basladi ? baslangic : '' };
  await saveOrtoDonem(hastaId, { cene: 'ust', tur: ust, ...ortak });
  await saveOrtoDonem(hastaId, { cene: 'alt', tur: alt, ...ortak });
}

// Kayıtlı hastaya orto kartı açar ya da kartı günceller (kart.id varsa).
export async function saveOrtoKart(payload) {
  const row = buildOrtoRow(payload);
  let hastaId = payload.hastaId || '';
  if (payload.id) {
    const { data, error } = await supabase.from('orto_hastalar').update(row).eq('id', payload.id).select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new Error(YETKI_YOK_MESAJI);
  } else {
    const hasta = String(payload.hasta || '').trim();
    if (!hasta) throw new Error('Hasta adı boş bırakılamaz.');
    const profil =
      (await ensurePatientExists(hasta, { doktorId: payload.doktorId || '' })) ||
      mapPatientRow((await findPatientRowByName(hasta)) || {});
    if (!profil?.id) throw new Error(`"${hasta}" hasta kaydı oluşturulamadı.`);
    hastaId = profil.id;
    const { error } = await supabase.from('orto_hastalar').insert({ ...row, hasta_id: profil.id });
    if (error) {
      if (isDuplicateKeyError(error)) throw new Error(`"${profil.hastaAdi}" hastasının zaten bir orto kartı var.`);
      throw error;
    }
    const telefon = String(payload.telefon || '').trim();
    if (telefon && telefon !== profil.telefon) {
      const { error: telErr } = await supabase.from('hastalar').update({ telefon }).eq('id', profil.id);
      if (telErr) {
        throw Object.assign(new Error('Orto kartı açıldı ama telefon kaydedilemedi. Telefonu hasta kartından girin.'), {
          kismi: true,
        });
      }
    }
  }

  let donemHatasi = '';
  if (payload.ceneTurleri && hastaId) {
    try {
      await ortoCeneTurleriniYaz(hastaId, payload.ceneTurleri, {
        basladi: ['aktif', 'pekistirme', 'bitti', 'birakti'].includes(row.asama),
        baslangic: row.baslangic_tarihi,
      });
    } catch (err) {
      donemHatasi = err.message; // ücret yine yazılsın, hata sonda bildirilir
    }
  }

  const ucretGirildi = payload.anlasilan !== undefined && payload.anlasilan !== '';
  const oncekiOdenen = roundCurrency(Number(payload.oncekiOdenen) || 0);
  try {
    if (ucretGirildi) await setOrtoAnlasilanUcret(payload.hasta, payload.anlasilan, row.baslangic_tarihi);
    if (oncekiOdenen > 0) {
      const bugun = toIsoDateLocal(new Date());
      await addPayment({
        hasta: payload.hasta,
        tarih: row.baslangic_tarihi || bugun,
        tarihBitis: bugun,
        toplamTutar: 0,
        tutar: oncekiOdenen,
        odemeYontemi: 'Diğer',
        ortoTur: 'orto_devir',
        aciklama: 'Sistemden önce ödenen (orto dosyasından aktarıldı)',
      });
    }
  } catch (err) {
    // Kart oluştu: ekran tekrar "Kaydet" dedirtirse "zaten kart var" hatasına düşer
    throw Object.assign(
      new Error(`Orto kartı kaydedildi ama ücret bilgisi yazılamadı (${err.message}). Hastanın ödeme kartından kontrol edin.`),
      { kismi: true }
    );
  }
  if (donemHatasi) {
    throw Object.assign(new Error(`Orto kartı kaydedildi ama çenelerin farklı tedavileri yazılamadı: ${donemHatasi}`), {
      kismi: true,
    });
  }
  return { success: true, message: `"${payload.hasta}" orto kartı kaydedildi.` };
}

export async function deleteOrtoKart(id) {
  await deleteByIdChecked('orto_hastalar', id);
  return { success: true, message: 'Orto kartı kaldırıldı. İşlem ve ödeme kayıtları duruyor.' };
}

/**
 * Seansta tamamlanan eksik bilgileri karta yazar; otomatik kart bu sırada veritabanına açılır.
 * Tekrar çağrılabilir: seans kaydı yarıda kalıp yeniden denenirse aynı kart güncellenir.
 */
async function ortoKartiYaz(item, cevap, seans) {
  const yama = ortoEksikYama(item, cevap, seans);
  if (!item.otomatik && Object.keys(yama).length === 0) return item;
  if (yama.baslangicTarihi && (!ISO_DATE_RE.test(yama.baslangicTarihi) || yama.baslangicTarihi > seans.tarih)) {
    throw new Error('Tedavi başlangıcı seans tarihinden sonra olamaz.');
  }
  const SUTUN = {
    asama: 'asama',
    tedaviTuru: 'tedavi_turu',
    cene: 'cene',
    baslangicTarihi: 'baslangic_tarihi',
    kontrolAraligi: 'kontrol_araligi',
    pekistirmeUst: 'pekistirme_ust',
    pekistirmeAlt: 'pekistirme_alt',
    pekistirmeUstTarih: 'pekistirme_ust_tarih',
    pekistirmeAltTarih: 'pekistirme_alt_tarih',
  };
  const row = Object.fromEntries(Object.entries(yama).map(([k, v]) => [SUTUN[k], v]));
  let { id, hastaId } = item;
  if (item.otomatik) {
    if (!hastaId) {
      const profil =
        (await ensurePatientExists(item.hasta)) || mapPatientRow((await findPatientRowByName(item.hasta)) || {});
      if (!profil?.id) throw new Error(`"${item.hasta}" hasta kaydı oluşturulamadı.`);
      hastaId = profil.id;
    }
    const { data: varOlan, error: okuErr } = await supabase.from('orto_hastalar').select('id').eq('hasta_id', hastaId);
    if (okuErr) throw okuErr;
    id = varOlan?.[0]?.id || '';
    if (!id) {
      const { data, error } = await supabase
        .from('orto_hastalar')
        .insert({
          ...row,
          hasta_id: hastaId,
          doktor_id: item.doktorId || null,
          prim_yuzde: item.primYuzde ?? ORTO_VARSAYILAN_PRIM,
        })
        .select('id');
      if (isDuplicateKeyError(error)) throw new Error('Bu hastanın orto kartı az önce açıldı. Sayfayı yenileyip tekrar deneyin.');
      if (error) throw error;
      id = data?.[0]?.id;
      if (!id) throw new Error(YETKI_YOK_MESAJI);
    } else await ortoKartGuncelle(id, row);
  } else await ortoKartGuncelle(id, row);

  const { ust = '', alt = '' } = cevap;
  if (yama.cene === 'cift' && ust !== alt) {
    await ortoCeneTurleriniYaz(hastaId, { ust, alt }, { basladi: true, baslangic: yama.baslangicTarihi || item.baslangic || '' });
  } else if (yama.baslangicTarihi) {
    // Çeneleri farklı kartta tedavi dönem satırlarındadır; başlangıcı sonradan öğrenilince oraya da yazılır
    const tarihsiz = (item.donemler || []).filter((d) => d.kaynak === 'elle' && d.acik && !d.baslangic && !pekistirmeDonemi(d.tur));
    for (const d of tarihsiz) await saveOrtoDonem(hastaId, { ...d, bitis: d.bitisElle || '', baslangic: yama.baslangicTarihi });
  }
  const ogrenilen = ortoCevapDonemleri(cevap);
  return { ...item, ...yama, id, hastaId, otomatik: false, donemler: ogrenilen.length ? ogrenilen : item.donemler };
}

// Orto seansı: işlem kaydı + (varsa) taksit + sonraki kontrol tarihi tek adımda
// randevu: "Geldi" ile açıldıysa o randevu. kontrolSayilir=false (muayene / tamir) kontrol takvimine dokunmaz.
export async function saveOrtoSeans({
  item: acilanItem,
  eksikBilgi = {}, // { ust, alt, baslangic }: kartta bilinmeyip bu seansta öğrenilenler
  randevu: secilenRandevu = null,
  tarih,
  islem,
  cene = '',
  not = '',
  kontrolSayilir = true,
  sonrakiKontrol = '',
  pekistirmeyeAl = false,
  odeme = '',
  odemeYontemi = 'Nakit',
  odemeTarihi = '',
  donemler = [],
  pekistirmePlani = true,
  aktifeDonTuru = '',
}) {
  const bugun = toIsoDateLocal(new Date());
  if (!ISO_DATE_RE.test(tarih || '')) throw new Error('Geçerli bir tarih seçiniz.');
  if (tarih > bugun) throw new Error('İleri tarihli seans işlenemez; randevu oluşturun.');
  if (sonrakiKontrol && sonrakiKontrol <= tarih) throw new Error('Sonraki kontrol, seans tarihinden sonra olmalıdır.');
  const tutar = odeme === '' ? 0 : Number(odeme);
  if (!Number.isFinite(tutar) || tutar < 0) throw new Error('Geçerli bir ödeme tutarı giriniz.');
  // Para seansın işlendiği gün alınmış olabilir: gün sonu hekim payı ödeme tarihine göre sayılır.
  const odemeGunu = odemeTarihi || bugun;
  if (tutar > 0 && (!ISO_DATE_RE.test(odemeGunu) || odemeGunu > bugun)) {
    throw new Error('Ödeme tarihi bugün ya da geçmiş bir gün olmalıdır.');
  }
  // Pekiştirme işlemleri çeneye yazılır; çift çeneli tedavide hangi çene olduğu seçilmelidir.
  if ((ORTO_PEKISTIRME_ISLEMDEN[islem] || islem === ORTO_ISLEM.plakOlcu || aktifeDonTuru) && !cene) {
    throw new Error('İşlemin hangi çeneye yapıldığını seçin.');
  }

  const bolge = ORTO_CENELER.find((c) => c.id === cene)?.bolge || '';
  const item = await ortoKartiYaz(acilanItem, eksikBilgi, { islem, tarih, disNo: bolge });

  // O günkü planlı randevu varsa aynı saate yazılır; böylece randevu da "Tamamlandı" olur.
  const { data: gunluk, error: rErr } = await supabase
    .from('randevular')
    .select('*')
    .eq('tarih', tarih)
    .eq('durum', 'Planlandı');
  if (rErr) throw rErr;
  const lower = item.hasta.trim().toLocaleLowerCase('tr-TR');
  const randevu =
    (gunluk || []).find((r) => secilenRandevu && r.id === secilenRandevu.id) ||
    (gunluk || []).find(
      (r) =>
        String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === lower &&
        (isOrtoIslem(r.islem) || (item.doktorId && r.doktor_id === item.doktorId))
    );

  await addRecord({
    tarih,
    saat: randevu
      ? [randevu.baslangic_saati, randevu.bitis_saati].filter(Boolean).join(' - ')
      : '',
    hasta: item.hasta,
    doktorId: item.doktorId || randevu?.doktor_id || '',
    disNo: bolge,
    islem,
    randevuId: randevu?.id,
    adet: 1,
    // Baştan fiyat anlaşıldıysa seans borca eklenmez; anlaşma yoksa tarife ücreti yazılır.
    ...(item.anlasilan > 0 ? { birimUcret: 0 } : {}),
    // Ortodontistin payı tarifeden değil, hastanın ödemelerinden yüzdeyle hesaplanır.
    primsiz: true,
    not,
  });

  // Kayıt oluştuktan sonraki hatalar: ekran tekrar "Kaydet" dedirtip mükerrer seans açmamalı.
  const kismiHata = (mesaj) => Object.assign(new Error(mesaj), { kismi: true });
  // Geçmişe dönük seans, daha yeni bir kontrolün elle verilmiş sonraki tarihini silmemeli.
  const takvimDegisir = sonrakiKontrol || (kontrolSayilir && tarih >= (item.sonKontrol || ''));
  const patch = {
    ...(takvimDegisir
      ? {
          sonraki_kontrol: sonrakiKontrol || '',
          sonraki_kontrol_baz: sonrakiKontrol ? [tarih, item.sonKontrol || ''].sort().pop() : '',
        }
      : {}),
    ...(pekistirmeyeAl ? { asama: 'pekistirme', kontrol_araligi: '3a', pekistirme_baslangic: tarih } : {}),
  };
  // Essix ölçü / teslim ve lingual retainer kartı güncellemez: çenenin durumu bu işlem kayıtlarından
  // türetilir (hesaplaOrtoDurum). Böylece Hızlı Kayıt / randevu ile girilen kayıt da sayılır, kayıt
  // silinince durum düzelir ve geriye dönük girilen eski seans yeni durumu ezmez.
  // Söküm: sökülen çenede pekiştirme henüz yoksa "Sabit Tel (Planlandı)" yazılır.
  if (islem === ORTO_ISLEM.sokum && pekistirmePlani) {
    const telli = (item.donemler || []).filter((d) => d.acik && telDonemi(d.tur)).map((d) => d.cene);
    const sokulen =
      cene === 'ust' || cene === 'alt' ? [cene] : telli.length ? telli : ortoTedaviCeneleri(item.cene);
    sokulen.forEach((c) => {
      const alan = c === 'ust' ? 'pekistirmeUst' : 'pekistirmeAlt';
      if (!item[alan]) {
        patch[`pekistirme_${c}`] = 'tel_plan';
        patch[`pekistirme_${c}_tarih`] = tarih;
      }
    });
  }
  if (Object.keys(patch).length > 0) {
    const { data, error } = await supabase
      .from('orto_hastalar')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', item.id)
      .select('id');
    if (error || !data || data.length === 0) {
      throw kismiHata(
        `Seans kaydedildi ama orto kartı${tutar > 0 ? ' ve ödeme' : ''} güncellenemedi: ${error?.message || YETKI_YOK_MESAJI}`
      );
    }
  }
  let donemHatasi = '';
  if (aktifeDonTuru) {
    try {
      await ortoAktifeDon({ item, tarih, cene, tur: aktifeDonTuru, sonrakiKontrol });
    } catch (err) {
      donemHatasi = err.message;
    }
  }
  for (const d of donemler) {
    try {
      await saveOrtoDonem(item.hastaId, d);
    } catch (err) {
      donemHatasi = err.message; // ödeme yine yazılsın, hata sonda bildirilir
    }
  }
  if (tutar > 0) {
    try {
      await addPayment({
        hasta: item.hasta,
        tarih: odemeGunu,
        toplamTutar: 0,
        tutar,
        odemeYontemi,
        ortoTur: 'orto',
        aciklama: item.odenen > 0 ? 'Ortodonti kontrol ödemesi' : 'Ortodonti peşinatı',
      });
    } catch (err) {
      throw kismiHata(`Seans kaydedildi ama ödeme kaydedilemedi: ${err.message}`);
    }
  }
  if (donemHatasi) throw kismiHata(`Seans${tutar > 0 ? ' ve ödeme' : ''} kaydedildi ama tedavi aşaması yazılamadı: ${donemHatasi}`);
  return { success: true, message: `${item.hasta}: seans${tutar > 0 ? ' ve ödeme' : ''} kaydedildi.` };
}

// ---------------------------------------------------------------------------
// CERRAHİ
// ---------------------------------------------------------------------------

const CERRAHI_TABLO_YOK =
  'Cerrahi tabloları henüz kurulmadı. Önce supabase_cerrahi.sql dosyasının veritabanına uygulanması gerekiyor.';

function cerrahiHatasi(error) {
  return isMissingColumnOrTableError(error) ? new Error(CERRAHI_TABLO_YOK) : error;
}

const CERRAHI_KART_ALANLARI = {
  doktorId: 'doktor_id',
  asama: 'asama',
  asamaTarihi: 'asama_tarihi',
  planlanan: 'planlanan',
  implantSayisi: 'implant_sayisi',
  marka: 'marka',
  tomo: 'tomo',
  sonrakiKontrol: 'sonraki_kontrol',
  sonrakiKontrolBaz: 'sonraki_kontrol_baz',
  ustYapiTarihi: 'ust_yapi_tarihi',
  ustYapiBaz: 'ust_yapi_baz',
  not: 'not_text',
};
const CERRAHI_BOS_OLABILEN = new Set(['doktorId', 'implantSayisi']);

function cerrahiKartRow(patch) {
  const row = { updated_at: new Date().toISOString() };
  Object.entries(CERRAHI_KART_ALANLARI).forEach(([alan, sutun]) => {
    if (patch[alan] === undefined) return;
    row[sutun] = CERRAHI_BOS_OLABILEN.has(alan) ? patch[alan] || null : String(patch[alan] ?? '').trim();
  });
  return row;
}

// Cerrahi takip listesi: kartlar + cerrahi / implant üstü / kontrol kayıtları + implant ölçüleri + randevular
export async function getCerrahiData() {
  const todayIso = toIsoDateLocal(new Date());
  const kayitSorgu = (suz) => () =>
    suz(supabase.from(kayitOkumaTablosu()).select('id, hasta, tarih, islem, dis_no, doktor_id, not_text')).order('id');
  const [doctors, hastaRes, kartRes, olcuRes, cerrahiRes, implantRes, digerRes, randevuRes, waAyar, bilgiRes, bilgiLogRes, katalogRes, filmRes, kararRes] =
    await Promise.all([
    getDoctors(),
    fetchAllRows(() => supabase.from('hastalar').select('id, hasta_adi, telefon').order('id')),
    fetchAllRows(() => supabase.from('cerrahi_hastalar').select('*').order('id')),
    fetchAllRows(() => supabase.from('implantlar').select('*').order('id')),
    fetchAllRows(kayitSorgu((q) => q.eq('kategori', CERRAHI_KATEGORI))),
    // Baştaki "İ" harfi büyük/küçük eşleşmesinde sorun çıkardığı için "mplant" aranır
    fetchAllRows(kayitSorgu((q) => q.ilike('islem', '%mplant%'))),
    fetchAllRows(
      kayitSorgu((q) => q.in('islem', [CERRAHI_ISLEM.kontrol, 'Sütür Atma / Kanama Kontrolü']))
    ),
    fetchAllRows(() =>
      supabase.from('randevular').select('*').gte('tarih', todayIso).eq('durum', 'Planlandı').order('id')
    ),
    isDoctorRole() ? null : getWaReminderSettings().catch(() => null),
    fetchAllRows(() =>
      supabase.from('cerrahi_bilgilendirmeler').select('hasta_id, ameliyat_tarihi, yontem, teslim_tarihi').order('id')
    ),
    fetchAllRows(() =>
      supabase
        .from('wa_hatirlatma_loglari')
        .select('id, hasta, randevu_tarihi, durum, hata_mesaji, gonderim_zamani, created_at')
        .eq('tur', CERRAHI_BILGI_TUR)
        .order('id')
    ),
    // REF listesi okunamazsa yalnızca bilinen markalar kullanılır, cerrahi listesi yine açılır
    implantKatalogOku().catch(() => ({ katalog: katalogBirlestir([]), katalogHazir: false })),
    fetchAllRows(() =>
      supabase
        .from('filmler')
        .select('*')
        .order('id')
    ),
    fetchAllRows(() => supabase.from('implant_film_kararlari').select('film_id, karar, otomatik').order('id')),
  ]);
  // Filmler okunamadıysa hesap yapılmaz: filmi gelmiş hastayı kontrole çağırırdı
  const err = [hastaRes, cerrahiRes, implantRes, digerRes, randevuRes, filmRes].find((r) => r.error)?.error;
  if (err) throw err;
  // Tablolar kurulmamışsa takip yalnızca işlem kayıtlarıyla salt okunur çalışır
  const tabloHazir = ![kartRes, olcuRes].some((r) => r.error && isMissingColumnOrTableError(r.error));
  const tabloErr = [kartRes, olcuRes].find((r) => r.error)?.error;
  if (tabloHazir && tabloErr) throw tabloErr;
  // Bilgilendirme formu tablosu kurulmamışsa "form verilmedi" uyarısı hiç çıkmaz
  const bilgiTakibi = tabloHazir && !(bilgiRes.error && isMissingColumnOrTableError(bilgiRes.error));
  if (bilgiTakibi && bilgiRes.error) throw bilgiRes.error;

  const hastalar = (hastaRes.data || []).map((h) => ({ id: h.id, hasta: h.hasta_adi || '', telefon: h.telefon || '' }));
  const hastaById = new Map(hastalar.map((h) => [h.id, h]));
  const records = new Map();
  [...cerrahiRes.data, ...implantRes.data, ...digerRes.data].forEach((r) => {
    if (isKayitsizDisHasta(r.hasta)) return;
    records.set(r.id, {
      id: r.id,
      hasta: r.hasta || '',
      tarih: r.tarih || '',
      islem: r.islem || '',
      disNo: r.dis_no || '',
      doktorId: r.doktor_id || '',
      not: r.not_text || '',
    });
  });

  // Karar tablosu okunamazsa otomatik kural çalışır, elle karar düğmeleri gizlenir
  const kararByFilm = new Map((kararRes.error ? [] : kararRes.data || []).map((k) => [k.film_id, k]));

  const cerrahlar = new Set(doctors.filter((d) => isCerrahUzmanlik(d.uzmanlik)).map((d) => d.id));
  const hastaKey = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
  const kayitByHasta = new Map();
  records.forEach((r) => {
    const k = hastaKey(r.hasta);
    if (!kayitByHasta.has(k)) kayitByHasta.set(k, []);
    kayitByHasta.get(k).push(r);
  });
  const appointments = (randevuRes.data || [])
    .map(mapAppointmentRow)
    .map((a) => takipRandevusu(a, kayitByHasta.get(hastaKey(a.hasta)) || []))
    .filter(
      (a) =>
        cerrahlar.has(a.doktorId) ||
        a.islem === CERRAHI_ISLEM.kontrol ||
        a.islem.toLocaleLowerCase('tr-TR').includes('implant') ||
        takibiBirakan(a) ||
        detectProcedureMeta(a.islem).kategori === CERRAHI_KATEGORI
    );

  const durumlar = cerrahiDurumlari({
    todayIso,
    hastalar,
    kartlar: (kartRes.data || []).map((k) => ({
      id: k.id,
      hastaId: k.hasta_id,
      hasta: hastaById.get(k.hasta_id)?.hasta || '',
      ...Object.fromEntries(Object.entries(CERRAHI_KART_ALANLARI).map(([alan, sutun]) => [alan, k[sutun] ?? ''])),
    })),
    olculer: (olcuRes.data || []).map((o) => ({
      kayitId: o.kayit_id,
      disNo: o.dis_no || '',
      marka: o.marka || '',
      cap: o.cap === null ? null : Number(o.cap),
      boy: o.boy === null ? null : Number(o.boy),
      ref: o.ref || '',
      lot: o.lot || '',
      baslik: Boolean(o.iyilesme_basligi),
    })),
    records: [...records.values()],
    appointments,
    filmler: (filmRes.data || [])
      .map((f) => ({
        ...mapFilmRow(f),
        karar: kararByFilm.get(f.id)?.karar || '',
        otomatik: Boolean(kararByFilm.get(f.id)?.otomatik),
      }))
      .filter((f) => f.filmTuru !== KONSULTASYON_KAGIDI),
    kararHazir: !kararRes.error,
    bilgiTakibi,
    bilgiler: (bilgiRes.data || []).map((b) => ({
      hasta: hastaById.get(b.hasta_id)?.hasta || '',
      ameliyatTarihi: b.ameliyat_tarihi,
      yontem: b.yontem,
      teslimTarihi: b.teslim_tarihi || '',
    })),
    // WhatsApp kayıt tablosu okunamazsa otomatik gönderimler "verilmedi" görünür, yanlış "gönderildi" çıkmaz
    bilgiLoglari: (bilgiLogRes.error ? [] : bilgiLogRes.data || []).map((l) => ({
      id: l.id,
      hasta: l.hasta || '',
      tarih: l.randevu_tarihi || '',
      durum: l.durum,
      hata: l.hata_mesaji || '',
      zaman: l.gonderim_zamani || '',
      createdAt: l.created_at || '',
    })),
  });
  const items = cerrahiTakipListesi(durumlar);
  return {
    todayIso,
    tabloHazir,
    bilgiTakibi,
    // Başlığı takılıp ölçü aşamasına geçen dişler: Protez sekmesinde izlenir
    protezIsleri: durumlar.flatMap((d) => d.protezIsleri.map((p) => ({ ...p, hasta: d.hasta }))),
    kopruBagli: Boolean(waAyar && isBridgeOnline(waAyar.kopruDurumu, waAyar.kopruSonGorulme)),
    klinikAdi: waAyar?.klinikAdi || 'Kliniğimiz',
    cerrahId: doctors.find((d) => d.aktif !== false && cerrahlar.has(d.id))?.id || '',
    implantKatalog: katalogRes.katalog,
    items,
    // Cerrah olmayan hekimin genel kontrolü, takibi olmayan hastayı cerrahi randevulusu yapmaz
    randevuluHastalar: cerrahiRandevuluListe({
      items,
      hastalar,
      todayIso,
      appointments: appointments.filter(
        (a) =>
          !isKayitsizDisHasta(a.hasta) &&
          !isProtezAsamasiRandevusu(a) &&
          (cerrahlar.has(a.doktorId) || a.islem !== CERRAHI_ISLEM.kontrol)
      ),
    }),
  };
}

// Protez sekmesi: bütün hastaların protez ve implant kayıtları + lab hareketleri + ileri tarihli randevular
export async function getProtezData() {
  const todayIso = toIsoDateLocal(new Date());
  const [hastaRes, kayitRes, labRes, randevuRes, waAyar] = await Promise.all([
    fetchAllRows(() => supabase.from('hastalar').select('id, hasta_adi, telefon').order('id')),
    fetchAllRows(() =>
      supabase
        .from(kayitOkumaTablosu())
        .select('id, hasta, tarih, islem, kategori, dis_no, doktor_id, not_text, teslim_durumu, created_at')
        .in('kategori', ['Protez', 'İmplant', CERRAHI_KATEGORI])
        .order('id')
    ),
    fetchAllRows(() => supabase.from('lab_isleri').select('*').order('created_at').order('id')),
    fetchAllRows(() =>
      supabase.from('randevular').select('*').gte('tarih', todayIso).eq('durum', 'Planlandı').order('id')
    ),
    isDoctorRole() ? null : getWaReminderSettings().catch(() => null),
  ]);
  const err = [hastaRes, kayitRes, labRes, randevuRes].find((r) => r.error)?.error;
  if (err) throw err;
  return {
    todayIso,
    klinikAdi: waAyar?.klinikAdi || 'Kliniğimiz',
    hastalar: (hastaRes.data || []).map((h) => ({ id: h.id, hasta: h.hasta_adi || '', telefon: h.telefon || '' })),
    records: (kayitRes.data || []).map(mapRecordRow),
    labItems: (labRes.data || []).map(mapLabRow),
    appointments: (randevuRes.data || []).map(mapAppointmentRow),
  };
}

// Kartı açar ya da yalnızca verilen alanları günceller. Aşama değişince aşama tarihi bugüne çekilir.
/** Filme elle verilen karar: 'say' kontrol sayar, 'sayma' kontrolü kapattırmaz, '' otomatik kurala döner */
export async function setImplantFilmKarari(filmId, karar) {
  const { error } = karar
    ? await supabase
        .from('implant_film_kararlari')
        .upsert({ film_id: filmId, karar, otomatik: false, updated_at: new Date().toISOString() }, { onConflict: 'film_id' })
    : await supabase.from('implant_film_kararlari').delete().eq('film_id', filmId);
  if (error) throw error;
  const mesaj = { say: 'Film kontrol sayıldı.', sayma: 'Film kontrol sayılmayacak.' }[karar] || 'Film otomatik kurala döndü.';
  return { success: true, message: mesaj };
}

/** sabitlenecek: kontrol günü elle değişirken filmlerin o anki durumu (sabitlenecekKararlar) */
export async function saveCerrahiKart({ hasta, telefon, sabitlenecek = [], ...patch }) {
  const ad = String(hasta || '').trim();
  if (!ad) throw new Error('Hasta adı boş bırakılamaz.');
  if (isKayitsizDisHasta(ad)) throw new Error('Kayıtsız hastaya cerrahi kartı açılamaz; önce hasta kaydı oluşturun.');
  for (const alan of ['sonrakiKontrol', 'ustYapiTarihi']) {
    if (patch[alan] && !ISO_DATE_RE.test(patch[alan])) throw new Error('Geçerli bir tarih giriniz.');
  }
  const { error: tabloErr } = await supabase.from('cerrahi_hastalar').select('id').limit(1);
  if (tabloErr) throw cerrahiHatasi(tabloErr);

  const profil =
    (await ensurePatientExists(ad, { doktorId: '' })) || mapPatientRow((await findPatientRowByName(ad)) || {});
  if (!profil?.id) throw new Error(`"${ad}" hasta kaydı oluşturulamadı.`);
  const { data: mevcut, error: okuErr } = await supabase
    .from('cerrahi_hastalar')
    .select('id, asama')
    .eq('hasta_id', profil.id)
    .maybeSingle();
  if (okuErr) throw okuErr;

  // Önce kararlar yazılır: yazılamazsa tarih de değişmez, geçmiş kontroller açılmaz
  if (sabitlenecek.length > 0) {
    const { error } = await supabase.from('implant_film_kararlari').upsert(
      sabitlenecek.map((s) => ({ film_id: s.filmId, karar: s.karar, otomatik: true })),
      { onConflict: 'film_id', ignoreDuplicates: true }
    );
    if (error) throw error;
  }

  const row = cerrahiKartRow(patch);
  if (row.asama && row.asama !== mevcut?.asama && patch.asamaTarihi === undefined) {
    row.asama_tarihi = toIsoDateLocal(new Date());
  }
  if (mevcut) {
    const { data, error } = await supabase.from('cerrahi_hastalar').update(row).eq('id', mevcut.id).select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new Error(YETKI_YOK_MESAJI);
  } else {
    const { error } = await supabase.from('cerrahi_hastalar').insert({ ...row, hasta_id: profil.id });
    if (error) throw error;
  }

  const tel = String(telefon || '').trim();
  if (tel && tel !== profil.telefon) {
    const { error } = await supabase.from('hastalar').update({ telefon: tel }).eq('id', profil.id);
    if (error) throw new Error('Cerrahi kartı kaydedildi ama telefon kaydedilemedi. Telefonu hasta kartından girin.');
  }
  return { success: true, message: `"${profil.hastaAdi || ad}" cerrahi kartı kaydedildi.` };
}

export async function deleteCerrahiKart(kartId) {
  await deleteByIdChecked('cerrahi_hastalar', kartId);
  return { success: true, message: 'Cerrahi kartı kaldırıldı. İşlem ve ödeme kayıtları duruyor.' };
}

/** Cerrahi günü listesi için seçilen günün randevuları (geçmiş günler dahil) */
export async function getGunRandevulari(tarih) {
  if (!ISO_DATE_RE.test(tarih || '')) return [];
  const { data, error } = await fetchAllRows(() => supabase.from('randevular').select('*').eq('tarih', tarih).order('id'));
  if (error) throw error;
  return data.map(mapAppointmentRow);
}

// Toplu aktarım listesi: cerrahi kartı olmayan kayıtlı hastalar; planında cerrahi işlem olanlar üstte
export async function getCerrahiAdaylari() {
  const [hastaRes, kartRes, planRes] = await Promise.all([
    fetchAllRows(() => supabase.from('hastalar').select('id, hasta_adi, telefon').order('id')),
    fetchAllRows(() => supabase.from('cerrahi_hastalar').select('hasta_id').order('id')),
    fetchAllRows(() =>
      supabase.from('tedavi_planlari').select('hasta, islem, dis_no, durum').in('durum', ['Planlandı', 'Onaylandı']).order('id')
    ),
  ]);
  const err = [hastaRes, kartRes, planRes].find((r) => r.error)?.error;
  if (err) throw cerrahiHatasi(err);
  const key = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
  const planlar = new Map();
  (planRes.data || [])
    .filter((p) => isCerrahiAmeliyat(p.islem))
    .forEach((p) => {
      const k = key(p.hasta);
      if (!planlar.has(k)) planlar.set(k, []);
      planlar.get(k).push(p);
    });
  const kartli = new Set((kartRes.data || []).map((k) => k.hasta_id));
  return (hastaRes.data || [])
    .filter((h) => h.hasta_adi && !kartli.has(h.id) && !isKayitsizDisHasta(h.hasta_adi))
    .map((h) => {
      const plan = planlar.get(key(h.hasta_adi)) || [];
      const implantSayisi = plan
        .filter((p) => isImplantPlacementProcedure(p.islem))
        .reduce((s, p) => s + Math.max(1, parseRecordTeeth(p.dis_no).length), 0);
      return {
        id: h.id,
        hasta: h.hasta_adi,
        telefon: h.telefon || '',
        planlanan: plan.map((p) => [p.dis_no, p.islem].filter(Boolean).join(' ')).join(' · '),
        implantSayisi: implantSayisi > 0 && implantSayisi <= 32 ? implantSayisi : null,
      };
    })
    .sort((a, b) => Boolean(b.planlanan) - Boolean(a.planlanan) || a.hasta.localeCompare(b.hasta, 'tr-TR'));
}

export async function topluCerrahiKartiAc(adaylar, { asama, doktorId = '' }) {
  const rows = adaylar.map((a) => ({
    ...cerrahiKartRow({
      asama,
      asamaTarihi: toIsoDateLocal(new Date()),
      doktorId,
      planlanan: a.planlanan || '',
      implantSayisi: a.implantSayisi || null,
    }),
    hasta_id: a.id,
  }));
  if (rows.length === 0) throw new Error('En az bir hasta seçin.');
  // Bu sırada başka cihazdan kartı açılmış hasta varsa onun bilgisi ezilmez
  const { data, error } = await supabase
    .from('cerrahi_hastalar')
    .upsert(rows, { onConflict: 'hasta_id', ignoreDuplicates: true })
    .select('id');
  if (error) throw cerrahiHatasi(error);
  return { success: true, message: `${(data || []).length} hasta cerrahi listesine aktarıldı.` };
}

function implantOlcuRow(i) {
  const sayi = (v, ad, ust) => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(String(v).replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0 || n >= ust) throw new Error(`${i.dis || 'İmplant'}: geçerli bir ${ad} giriniz (mm).`);
    return n;
  };
  return {
    dis_no: String(i.dis || '').trim(),
    marka: String(i.marka || '').trim(),
    cap: sayi(i.cap, 'çap', 15),
    boy: sayi(i.boy, 'boy', 70),
    lot: String(i.lot || '').trim(),
    ref: refDuzelt(i.ref),
    iyilesme_basligi: Boolean(i.baslik),
    updated_at: new Date().toISOString(),
  };
}

/** Bilinen + öğrenilen REF listesi. Tablo kurulmadıysa yalnızca bilinen markalar. */
async function implantKatalogOku() {
  const { data, error } = await fetchAllRows(() =>
    supabase.from('implant_katalog').select('marka, ref, cap, boy').order('id')
  );
  if (error && !isMissingColumnOrTableError(error)) throw error;
  return { katalog: katalogBirlestir(error ? [] : data || []), katalogHazir: !error };
}

// Kaydedilen implantların listede olmayan REF'leri markanın listesine eklenir (bir sonraki sefer kendiliğinden dolar).
// Öğrenme başarısız olsa da implant kaydı geçerlidir; hata yutulur.
async function implantRefleriniOgren(implantlar) {
  try {
    const { katalog, katalogHazir } = await implantKatalogOku();
    const yeni = ogrenilecekler(katalog, implantlar);
    if (!katalogHazir || yeni.length === 0) return;
    await supabase.from('implant_katalog').upsert(yeni, { onConflict: 'user_id,marka,ref_anahtar', ignoreDuplicates: true });
  } catch {
    /* öğrenilemedi: bir sonraki kayıtta tekrar denenir */
  }
}

// implantlar: [{ kayitId, dis, marka, cap, boy, ref, lot, baslik }]
export async function saveImplantOlculeri(implantlar) {
  const rows = implantlar.map((i) => ({ ...implantOlcuRow(i), kayit_id: i.kayitId }));
  const { error } = await supabase.from('implantlar').upsert(rows, { onConflict: 'kayit_id,dis_no' });
  if (error) throw cerrahiHatasi(error);
  await implantRefleriniOgren(implantlar);

  // Marka, diş şeması ve raporların okuduğu kayıt notunda da aynı kalmalı (kayıttaki dişlerin markası tekse)
  for (const kayitId of new Set(rows.map((r) => r.kayit_id))) {
    const markalar = new Set(rows.filter((r) => r.kayit_id === kayitId).map((r) => r.marka));
    const marka = [...markalar][0];
    if (markalar.size !== 1 || !marka) continue;
    const { data: kayit, error: okuErr } = await supabase.from('kayitlar').select('not_text').eq('id', kayitId).maybeSingle();
    if (okuErr) throw okuErr;
    const meta = parseNoteMetadata(kayit?.not_text);
    if (!kayit || meta.implantBrand === marka) continue;
    const { error: yazErr } = await supabase
      .from('kayitlar')
      .update({ not_text: buildNoteWithTags({ ...meta, not: meta.cleanNote, implantBrand: marka }) })
      .eq('id', kayitId);
    if (yazErr) throw yazErr;
  }
  return { success: true, message: 'İmplant bilgileri kaydedildi.' };
}

/**
 * Önceden yapılmış (anamnez / tarihi belirsiz) implantların bir kısmına ya da hepsine tarih verir.
 * Kayıt anamnez kalır (takip, görev, prim oluşmaz); yalnızca [Tarih Belirsiz] kalkar.
 * Seçilen dişler kaydın tüm dişleri değilse kayıt bölünür: seçilenler yeni kayda taşınır,
 * ölçü satırları (marka / çap / boy / REF / LOT) da yeni kayda geçer.
 */
export async function setEskiImplantTarihi({ kayitId, disler = [], tarih }) {
  if (!ISO_DATE_RE.test(String(tarih || ''))) throw new Error('Lütfen tarih seçiniz.');
  if (tarih > toIsoDateLocal(new Date())) throw new Error('Tarih bugünden ileri olamaz.');
  const { data: row, error } = await supabase.from('kayitlar').select('*').eq('id', kayitId).single();
  if (error) throw error;
  if (!isImplantPlacementProcedure(row.islem)) throw new Error('Bu kayıt implant yerleştirme kaydı değil.');
  const meta = parseNoteMetadata(row.not_text || '');
  if (!meta.isAnamnez && !meta.isTarihBelirsiz) throw new Error('Bu implantın tarihi zaten girilmiş.');

  const tumDisler = parseRecordTeeth(row.dis_no).map(String);
  const secilen = [...new Set(disler.map(String))].filter((d) => tumDisler.includes(d));
  if (secilen.length === 0) throw new Error('En az bir implant seçiniz.');
  const kalan = tumDisler.filter((d) => !secilen.includes(d));
  const not = (implantBrand) =>
    buildNoteWithTags({
      not: meta.cleanNote,
      isPrimsiz: meta.isPrimsiz,
      isAnamnez: meta.isAnamnez,
      implantBrand,
      revisedTo: meta.revisedTo,
    });

  if (kalan.length === 0) {
    const { data, error: upErr } = await supabase
      .from('kayitlar')
      .update({ tarih, not_text: not(meta.implantBrand) })
      .eq('id', kayitId)
      .select('id');
    if (upErr) throw upErr;
    if (!data || data.length === 0) throw new Error(YETKI_YOK_MESAJI);
    return { success: true, message: `${secilen.length} implantın tarihi kaydedildi.` };
  }

  // Bölme: taşınan implantların markası tekse yeni kaydın marka etiketi o olur
  const { data: olculer, error: olcuErr } = await supabase
    .from('implantlar')
    .select('id, dis_no, marka')
    .eq('kayit_id', kayitId);
  if (olcuErr) throw cerrahiHatasi(olcuErr);
  const tasinan = (olculer || []).filter((o) => secilen.includes(String(o.dis_no)));
  const markalar = new Set(tasinan.map((o) => String(o.marka || '').trim()));
  const yeniMarka = markalar.size === 1 && [...markalar][0] ? [...markalar][0] : meta.implantBrand;
  const disSayili = Number(row.adet) === tumDisler.length;

  const { id: _id, created_at: _c, updated_at: _u, user_id: _uid, olusturan_id: _o, ...kopya } = row;
  const { data: yeni, error: insErr } = await supabase
    .from('kayitlar')
    .insert({
      ...kopya,
      tarih,
      dis_no: secilen.join(', '),
      adet: disSayili ? secilen.length : row.adet,
      not_text: not(yeniMarka),
    })
    .select('id')
    .single();
  if (insErr) throw insErr;

  try {
    const { data: upd, error: upErr } = await supabase
      .from('kayitlar')
      .update({ dis_no: kalan.join(', '), adet: disSayili ? kalan.length : row.adet })
      .eq('id', kayitId)
      .select('id');
    if (upErr) throw upErr;
    if (!upd || upd.length === 0) throw new Error(YETKI_YOK_MESAJI);
    if (tasinan.length) {
      const { error: mvErr } = await supabase
        .from('implantlar')
        .update({ kayit_id: yeni.id, updated_at: new Date().toISOString() })
        .in('id', tasinan.map((o) => o.id));
      if (mvErr) throw cerrahiHatasi(mvErr);
    }
  } catch (e) {
    // Yarım kalan bölmede yeni kayıt geri alınır; eski kayıt ve ölçüler olduğu gibi kalır
    await supabase.from('implantlar').update({ kayit_id: kayitId }).eq('kayit_id', yeni.id);
    await supabase.from('kayitlar').update({ dis_no: row.dis_no, adet: row.adet }).eq('id', kayitId);
    await supabase.from('kayitlar').delete().eq('id', yeni.id);
    throw e;
  }
  return {
    success: true,
    message: `${secilen.join(', ')} implantlarının tarihi kaydedildi (diğer ${kalan.length} implant tarihsiz kaldı).`,
  };
}

// Ameliyat: her işlem türü + marka için ayrı kayıt, her implant için ayrı ölçü satırı
// implantlar: [{ dis, marka, cap, boy, ref, lot, immediat }] · ekIslemler: [{ islem, disNo, not, adet, cc, ucret }]
//   adet: açık sinüs (kaç implantlık) ve membran · cc: kemik tozu miktarı · ucret: kemik tozu / membranın toplam hasta bedeli
// gecmis: tarihi bilinmeyen eski işlem → anamnez + "Tarih Belirsiz" (takip, hatırlatma ve prim oluşmaz)
export async function saveAmeliyat({
  item,
  randevu = null,
  tarih,
  doktorId,
  implantlar = [],
  ekIslemler = [],
  not = '',
  gecmis = false,
  dikis = null,
  cekimDoktorId = '',
}) {
  if (gecmis) tarih = 'Belirsiz';
  else {
    if (!ISO_DATE_RE.test(tarih || '')) throw new Error('Geçerli bir tarih seçiniz.');
    if (tarih > toIsoDateLocal(new Date())) throw new Error('İleri tarihli ameliyat işlenemez; randevu oluşturun.');
    if (!doktorId) throw new Error('Ameliyatı yapan hekimi seçiniz.');
    if (!['Evet', 'Hayır'].includes(dikis?.answer)) throw new Error('"Dikiş atıldı mı?" sorusunu yanıtlayınız.');
    if (dikis.answer === 'Evet' && !dikis.doktorId) throw new Error('Dikişi atan hekimi seçiniz.');
    if (implantlar.some((i) => i.immediat) && !cekimDoktorId) throw new Error('"Çekimi kim yaptı?" sorusunu yanıtlayınız.');
  }
  const bosDis = ekIslemler.find((e) => e.islem === CERRAHI_ISLEM.sokum && !String(e.disNo || '').trim());
  if (bosDis) throw new Error('Sökülen implantın dişini seçiniz.');
  if (implantlar.length + ekIslemler.length === 0) throw new Error('En az bir implant veya işlem seçiniz.');
  if (!gecmis) {
    ekIslemler.forEach((e) => {
      if (e.islem === CERRAHI_ISLEM.greft && !ondalikSayi(e.cc)) throw new Error('Kemik tozu miktarını (cc) giriniz.');
      if (e.ucret !== undefined && !(Number(e.ucret) >= 0)) throw new Error(`${e.islem}: geçerli bir hasta bedeli giriniz.`);
    });
  }
  implantlar.forEach(implantOlcuRow);
  const { error: tabloErr } = await supabase.from('implantlar').select('id').limit(1);
  if (tabloErr) throw cerrahiHatasi(tabloErr);

  const gruplar = new Map();
  implantlar.forEach((i) => {
    const islem = i.immediat ? CERRAHI_ISLEM.immediat : CERRAHI_ISLEM.implant;
    const key = `${islem}|${i.marka || ''}`;
    if (!gruplar.has(key)) gruplar.set(key, { islem, marka: i.marka || '', liste: [] });
    gruplar.get(key).liste.push(i);
  });
  const saat = randevu ? [randevu.baslangicSaati, randevu.bitisSaati].filter(Boolean).join(' - ') : '';
  const isler = [
    ...ekIslemler.map((e) => {
      const adet = ekIslemAdedi(e, implantlar.length);
      // Geçmiş kayıtta miktar sorulmaz, bilinmeyen miktar nota yazılmaz
      const kemikTozu = e.islem === CERRAHI_ISLEM.greft && !gecmis ? `Kemik tozu: ${String(ondalikSayi(e.cc)).replace('.', ',')} cc` : '';
      return {
        islem: e.islem,
        disNo: String(e.disNo || '').trim(),
        adet,
        birimUcret: e.ucret === undefined ? undefined : Number(e.ucret) / adet,
        ekNot: [kemikTozu, String(e.not || '').trim()].filter(Boolean).join(' · '),
      };
    }),
    ...[...gruplar.values()].map((g) => ({
      islem: g.islem,
      disNo: g.liste.map((i) => i.dis).join(', '),
      adet: g.liste.length,
      marka: g.marka,
      liste: g.liste,
    })),
  ];

  let yazilan = 0;
  let kayitSaati = saat;
  let cekimMesaji = '';
  try {
    for (const is of isler) {
      const res = await addRecord({
        tarih,
        saat,
        hasta: item.hasta,
        doktorId,
        disNo: is.disNo,
        islem: is.islem,
        adet: is.adet,
        birimUcret: is.birimUcret,
        // Markası farklı implantlar ayrı kayıttır; randevuda toplam sayı görünür
        randevuId: randevu?.id,
        randevuAdet: is.liste ? implantlar.filter((i) => Boolean(i.immediat) === (is.islem === CERRAHI_ISLEM.immediat)).length : 0,
        primsiz: hasPrimsizTag(randevu?.not) || isPrimsizCerrahi(is.islem),
        anamnez: gecmis,
        not: buildNoteWithTags({
          not: dikisNotu([yazilan === 0 ? not : '', is.ekNot].filter(Boolean).join(' · '), gecmis ? null : dikis),
          implantBrand: is.marka || '',
          isTarihBelirsiz: gecmis,
        }),
      });
      yazilan += 1;
      kayitSaati = kayitSaati || res.record.saat;
      if (is.liste) {
        const { error } = await supabase
          .from('implantlar')
          .upsert(is.liste.map((i) => ({ ...implantOlcuRow(i), kayit_id: res.record.id })), { onConflict: 'kayit_id,dis_no' });
        if (error) throw new Error(`implant ölçüleri yazılamadı, "Ölçüleri Gir" ile tamamlayın (${error.message})`);
      }
    }
    if (!gecmis) {
      const disNo = [...new Set(isler.flatMap((i) => parseRecordTeeth(i.disNo)))].join(', ');
      const dikisHata = await suturKaydiEkle({ dikis, tarih, saat: kayitSaati, hasta: item.hasta, disNo });
      if (dikisHata) throw new Error(dikisHata);
      const cekilen = implantlar.filter((i) => i.immediat);
      if (cekilen.length) {
        const cekim = await cekimKaydiEkle({
          cekimDoktorId,
          tarih,
          saat: kayitSaati,
          hasta: item.hasta,
          disNo: cekilen.map((i) => i.dis).join(', '),
          adet: cekilen.length,
        });
        if (cekim.hata) throw new Error(cekim.hata);
        cekimMesaji = cekim.message;
      }
    }
    await implantRefleriniOgren(implantlar);
    if (gecmis) return { success: true, message: `${item.hasta}: geçmiş işlem kaydedildi.` };
    // Kart bugün açılıp geçmiş tarihli ameliyat giriliyorsa ameliyat öncesi aşama kapatılır
    if (item.kartId && AMELIYAT_ONCESI.includes(item.kartAsama) && tarih < item.asamaTarihi) {
      await saveCerrahiKart({ hasta: item.hasta, asama: 'takip', asamaTarihi: tarih });
    }
    // Takipten çıkarıldığı gün ameliyat olduysa yeni ameliyat takip edilsin, eskiler kapalı kalsın
    if (item.kartId && ['bitti', 'birakti'].includes(item.kartAsama) && tarih === item.asamaTarihi) {
      await saveCerrahiKart({ hasta: item.hasta, asamaTarihi: gunEkle(tarih, -1) });
    }
  } catch (err) {
    if (yazilan === 0) throw err;
    throw Object.assign(
      new Error(`Ameliyatın ${yazilan}/${isler.length} işlemi kaydedildi, kalanı kaydedilemedi: ${err.message}`),
      { kismi: true }
    );
  }
  return { success: true, message: `${item.hasta}: ameliyat kaydedildi. ${cekimMesaji}`.trim() };
}

// --- Ameliyat sonrası bilgilendirme formunun teslimi ---------------------------
// Elden / elle WhatsApp: cerrahi_bilgilendirmeler tablosuna yazılır.
// Otomatik: WhatsApp köprüsünün kuyruğuna (tur = cerrahi_bilgi) girer; köprü gönderince "teslim edildi" sayılır.
// Aynı ameliyatın formu köprüyle ikinci kez gönderilemez (veritabanındaki tekil indeks).

async function cerrahiHastaId(item) {
  if (item.hastaId) return item.hastaId;
  const row = await findPatientRowByName(item.hasta);
  if (!row?.id) throw new Error(`"${item.hasta}" hasta kaydı bulunamadı.`);
  return row.id;
}

async function cerrahiBilgiLoglari(hasta, ameliyatTarihi) {
  const { data, error } = await supabase
    .from('wa_hatirlatma_loglari')
    .select('id, durum')
    .eq('tur', CERRAHI_BILGI_TUR)
    .eq('hasta', hasta)
    .eq('randevu_tarihi', ameliyatTarihi);
  if (error && !isWaTableMissingError(error)) throw error;
  return data || [];
}

async function cerrahiBilgiElleVerildi(hastaId, ameliyatTarihi) {
  const { data, error } = await supabase
    .from('cerrahi_bilgilendirmeler')
    .select('id')
    .eq('hasta_id', hastaId)
    .eq('ameliyat_tarihi', ameliyatTarihi)
    .limit(1);
  if (error) throw cerrahiHatasi(error);
  return (data || []).length > 0;
}

export async function cerrahiBilgiTeslimEt({ item, ameliyatTarihi, yontem }) {
  if (!['elden', 'whatsapp'].includes(yontem)) throw new Error('Teslim şekli seçiniz.');
  if (!ISO_DATE_RE.test(ameliyatTarihi || '')) throw new Error('Ameliyat tarihi geçersiz.');
  const loglar = await cerrahiBilgiLoglari(item.hasta, ameliyatTarihi);
  if (loglar.some((l) => l.durum === 'gonderildi')) throw new Error('Bu form WhatsApp ile zaten otomatik gönderilmiş.');
  if (loglar.some((l) => l.durum === 'bekliyor' || l.durum === 'gonderiliyor')) {
    throw new Error('Form şu an otomatik gönderim sırasında. Elle verdiyseniz önce sıradan çıkarın.');
  }
  const hastaId = await cerrahiHastaId(item);
  const { error } = await supabase.from('cerrahi_bilgilendirmeler').insert({
    hasta_id: hastaId,
    ameliyat_tarihi: ameliyatTarihi,
    yontem,
    teslim_tarihi: toIsoDateLocal(new Date()),
  });
  if (error) {
    if (isDuplicateKeyError(error)) throw new Error('Bu ameliyatın formu zaten teslim edildi olarak işaretli.');
    throw cerrahiHatasi(error);
  }
  return {
    success: true,
    message: yontem === 'elden' ? 'Form elden verildi olarak işaretlendi.' : "Form WhatsApp'tan gönderildi olarak işaretlendi.",
  };
}

export async function cerrahiBilgiTeslimGeriAl({ item, ameliyatTarihi }) {
  const hastaId = await cerrahiHastaId(item);
  const { data, error } = await supabase
    .from('cerrahi_bilgilendirmeler')
    .delete()
    .eq('hasta_id', hastaId)
    .eq('ameliyat_tarihi', ameliyatTarihi)
    .select('id');
  if (error) throw cerrahiHatasi(error);
  if (!data || data.length === 0) throw new Error(YETKI_YOK_MESAJI);
  return { success: true, message: 'Teslim işareti kaldırıldı.' };
}

export async function cerrahiBilgiOtomatikGonder({ item, ameliyatTarihi, metin }) {
  const text = String(metin || '').trim();
  if (!text) throw new Error('Gönderilecek metin boş.');
  if (!ISO_DATE_RE.test(ameliyatTarihi || '')) throw new Error('Ameliyat tarihi geçersiz.');
  const phone = waRequireValidPhone(item.telefon);
  if (await cerrahiBilgiElleVerildi(await cerrahiHastaId(item), ameliyatTarihi)) {
    throw new Error('Bu ameliyatın formu zaten teslim edildi olarak işaretli; tekrar gönderilmez.');
  }
  const { error } = await supabase.from('wa_hatirlatma_loglari').insert({
    randevu_id: null,
    hasta: item.hasta,
    telefon: phone.normalized,
    randevu_tarihi: ameliyatTarihi,
    randevu_saati: '',
    doktor_adi: '',
    mesaj_metni: text,
    kanal: 'baileys',
    durum: 'bekliyor',
    tur: CERRAHI_BILGI_TUR,
  });
  waThrowIfFailed(error, 'Bu ameliyatın formu zaten WhatsApp sırasında ya da gönderilmiş.');
  const ayar = await getWaReminderSettings().catch(() => null);
  const bagli = Boolean(ayar && isBridgeOnline(ayar.kopruDurumu, ayar.kopruSonGorulme));
  return {
    success: true,
    message: bagli
      ? 'Form WhatsApp sırasına alındı; birkaç dakika içinde gönderilir.'
      : 'Form sıraya alındı ama WhatsApp köprüsü şu an çevrimdışı; köprü açılınca gönderilir.',
  };
}

// Dikiş alımı veya kontrol: normal işlem kaydıdır, o günkü planlı randevusunu da tamamlar
export async function saveCerrahiKontrol({ item, islem, tarih, doktorId, disNo = '', not = '', sonrakiKontrol = '' }) {
  if (!ISO_DATE_RE.test(tarih || '')) throw new Error('Geçerli bir tarih seçiniz.');
  if (tarih > toIsoDateLocal(new Date())) throw new Error('İleri tarihli işlem girilemez; randevu oluşturun.');
  if (!doktorId) throw new Error('İşlemi yapan hekimi seçiniz.');
  if (sonrakiKontrol && sonrakiKontrol <= tarih) throw new Error('Sonraki kontrol, işlem tarihinden sonra olmalıdır.');
  const { data: gunluk, error } = await supabase.from('randevular').select('*').eq('tarih', tarih).eq('durum', 'Planlandı');
  if (error) throw error;
  const lower = item.hasta.trim().toLocaleLowerCase('tr-TR');
  const randevu = (gunluk || []).find(
    (r) => String(r.hasta || '').trim().toLocaleLowerCase('tr-TR') === lower && r.islem === islem
  );
  await addRecord({
    tarih,
    saat: randevu ? [randevu.baslangic_saati, randevu.bitis_saati].filter(Boolean).join(' - ') : '',
    hasta: item.hasta,
    doktorId,
    disNo,
    islem,
    adet: 1,
    not,
  });
  if (sonrakiKontrol) {
    const elleBaz = [tarih, item.sonKontrol || ''].sort().pop();
    try {
      await saveCerrahiKart({
        hasta: item.hasta,
        ...(item.kartId ? {} : { asama: 'takip' }),
        sonrakiKontrol,
        sonrakiKontrolBaz: elleBaz,
        sabitlenecek: item.kontrolFilmleri?.kararHazir
          ? sabitlenecekKararlar(item.kontrolFilmleri.girdi, {
              elleTarih: sonrakiKontrol,
              elleBaz,
              kayit: islem === CERRAHI_ISLEM.kontrol ? tarih : '',
            })
          : [],
      });
    } catch (err) {
      throw Object.assign(new Error(`İşlem kaydedildi ama sonraki kontrol tarihi yazılamadı: ${err.message}`), { kismi: true });
    }
  }
  return { success: true, message: `${item.hasta}: ${islem === CERRAHI_ISLEM.kontrol ? 'kontrol' : 'dikiş alımı'} kaydedildi.` };
}
// ---------------------------------------------------------------------------
// TAM YEDEKLEME & GERİ YÜKLEME
// ---------------------------------------------------------------------------

const BACKUP_TABLES = [
  { name: 'doktorlar', order: 'created_at' },
  { name: 'doktor_primsiz_donemleri', order: 'created_at', istegeBagli: true },
  { name: 'tarife', order: 'created_at' },
  { name: 'hastalar', order: 'created_at' },
  { name: 'orto_hastalar', order: 'created_at' },
  // supabase_orto_donem.sql uygulanmamış veritabanında da yedek alınabilmeli
  { name: 'orto_donemler', order: 'created_at', istegeBagli: true },
  { name: 'cerrahi_hastalar', order: 'created_at' },
  { name: 'cerrahi_bilgilendirmeler', order: 'created_at' },
  { name: 'kayitlar', order: 'created_at' },
  { name: 'prim_kontrolleri', order: 'created_at', istegeBagli: true },
  { name: 'implantlar', order: 'created_at' },
  { name: 'implant_katalog', order: 'created_at' },
  { name: 'odemeler', order: 'created_at' },
  { name: 'odeme_sozleri', order: 'created_at', istegeBagli: true },
  { name: 'tedavi_planlari', order: 'created_at' },
  { name: 'vardiyalar', order: 'tarih' },
  { name: 'randevular', order: 'tarih' },
  { name: 'filmler', order: 'created_at' },
  { name: 'implant_film_kararlari', order: 'created_at', istegeBagli: true },
  { name: 'notlar', order: 'created_at' },
  { name: 'lab_isleri', order: 'created_at' },
  { name: 'ilaclar', order: 'created_at' },
  { name: 'recete_presetleri', order: 'created_at' },
  { name: 'receteler', order: 'created_at' },
  { name: 'hasta_saglik', order: 'updated_at' },
  { name: 'konsultasyonlar', order: 'created_at' },
];

export async function exportAllBackupData() {
  const results = await Promise.all(
    BACKUP_TABLES.map(({ name, order }) =>
      fetchAllRows(() =>
        supabase
          .from(name)
          .select('*')
          .order(order, { ascending: true })
          .order('id', { ascending: true })
      )
    )
  );

  const firstErr = results.find(
    (r, i) => r.error && !(BACKUP_TABLES[i].istegeBagli && isMissingColumnOrTableError(r.error))
  )?.error;
  if (firstErr) throw firstErr;

  const tables = {};
  BACKUP_TABLES.forEach(({ name }, idx) => {
    tables[name] = results[idx].data || [];
  });

  return {
    version: 3,
    app: 'klinik-hasta-takip',
    exportedAt: new Date().toISOString(),
    tables,
  };
}

const RESTORE_CHUNK_SIZE = 500;

async function upsertInChunks(table, rows, options) {
  for (let i = 0; i < rows.length; i += RESTORE_CHUNK_SIZE) {
    const { error } = await supabase
      .from(table)
      .upsert(rows.slice(i, i + RESTORE_CHUNK_SIZE), options);
    if (error) throw error;
  }
}

export async function restoreBackupData(backupJson) {
  if (!backupJson || typeof backupJson !== 'object' || !backupJson.tables) {
    throw new Error('Geçersiz yedek dosyası formatı.');
  }

  const { tables } = backupJson;
  for (const { name } of BACKUP_TABLES) {
    if (tables[name] !== undefined && !Array.isArray(tables[name])) {
      throw new Error(`Yedek dosyasındaki "${name}" tablosu bozuk.`);
    }
  }

  const user = await getCurrentUser();
  const stats = {};
  const rowsOf = (name) => (Array.isArray(tables[name]) ? tables[name] : []);
  const withUser = (rows) => rows.map((row) => ({ ...row, user_id: user.id }));

  for (const [name, onConflict] of [['doktorlar', 'id'], ['doktor_primsiz_donemleri', 'doktor_id'], ['tarife', 'id']]) {
    const rows = rowsOf(name);
    if (rows.length > 0) {
      await upsertInChunks(name, withUser(rows), { onConflict });
      stats[name] = rows.length;
    }
  }

  const hastaRows = rowsOf('hastalar');
  if (hastaRows.length > 0) {
    const { data: existingPatients, error: exErr } = await fetchAllRows(() =>
      supabase.from('hastalar').select('id, hasta_adi').order('id')
    );
    if (exErr) throw exErr;
    const seenNames = new Set(
      (existingPatients || []).map((p) => String(p.hasta_adi || '').trim().toLocaleLowerCase('tr-TR'))
    );
    const existingIds = new Set((existingPatients || []).map((p) => p.id));

    const toInsert = [];
    hastaRows.forEach((row) => {
      if (existingIds.has(row.id)) return;
      const k = String(row.hasta_adi || '').trim().toLocaleLowerCase('tr-TR');
      if (!k || seenNames.has(k)) return;
      seenNames.add(k);
      toInsert.push(row);
    });

    if (toInsert.length > 0) {
      await upsertInChunks('hastalar', withUser(toInsert), {
        onConflict: 'id',
        ignoreDuplicates: true,
      });
    }
    stats.hastalar = toInsert.length;
  }

  for (const [kartTablosu, cakisma] of [
    ['orto_hastalar', 'hasta_id'],
    ['orto_donemler', 'hasta_id,cene,tur,baslangic'],
    ['cerrahi_hastalar', 'hasta_id'],
    ['cerrahi_bilgilendirmeler', 'hasta_id,ameliyat_tarihi'],
    ['odeme_sozleri', 'hasta_id,verilis_tarihi'],
  ]) {
    const kartRows = rowsOf(kartTablosu);
    if (kartRows.length === 0) continue;
    // Aynı adlı hasta farklı id ile kayıtlıysa kart mevcut hastaya bağlanır.
    const { data: simdiki, error: hErr } = await fetchAllRows(() =>
      supabase.from('hastalar').select('id, hasta_adi').order('id')
    );
    if (hErr) throw hErr;
    const key = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
    const ids = new Set((simdiki || []).map((h) => h.id));
    const idByName = new Map((simdiki || []).map((h) => [key(h.hasta_adi), h.id]));
    const nameByOldId = new Map(hastaRows.map((h) => [h.id, key(h.hasta_adi)]));
    const rows = kartRows
      .map(({ id: _id, ...r }) => ({
        ...r,
        hasta_id: ids.has(r.hasta_id) ? r.hasta_id : idByName.get(nameByOldId.get(r.hasta_id)) || '',
      }))
      .filter((r) => r.hasta_id);
    if (rows.length > 0) await upsertInChunks(kartTablosu, withUser(rows), { onConflict: cakisma });
    stats[kartTablosu] = rows.length;
  }

  for (const name of [
    'kayitlar',
    'odemeler',
    'tedavi_planlari',
    'filmler',
    'randevular',
    'notlar',
    'ilaclar',
    'recete_presetleri',
    'receteler',
    'konsultasyonlar',
  ]) {
    const rows = rowsOf(name);
    if (rows.length > 0) {
      await upsertInChunks(name, withUser(rows), { onConflict: 'id' });
      stats[name] = rows.length;
    }
  }

  const implantRows = rowsOf('implantlar');
  if (implantRows.length > 0) {
    const rows = withUser(implantRows).map(({ id: _id, ...rest }) => rest);
    await upsertInChunks('implantlar', rows, { onConflict: 'kayit_id,dis_no' });
    stats.implantlar = rows.length;
  }

  const primKontrolRows = rowsOf('prim_kontrolleri');
  if (primKontrolRows.length > 0) {
    const rows = withUser(primKontrolRows).map(({ id: _id, ...rest }) => rest);
    await upsertInChunks('prim_kontrolleri', rows, { onConflict: 'kayit_id' });
    stats.prim_kontrolleri = rows.length;
  }

  const filmKararRows = rowsOf('implant_film_kararlari');
  if (filmKararRows.length > 0) {
    const rows = withUser(filmKararRows).map(({ id: _id, ...rest }) => rest);
    await upsertInChunks('implant_film_kararlari', rows, { onConflict: 'film_id' });
    stats.implant_film_kararlari = rows.length;
  }

  const katalogRows = rowsOf('implant_katalog');
  if (katalogRows.length > 0) {
    const rows = withUser(katalogRows).map(({ id: _id, ...rest }) => rest);
    await upsertInChunks('implant_katalog', rows, { onConflict: 'user_id,marka,ref_anahtar', ignoreDuplicates: true });
    stats.implant_katalog = rows.length;
  }

  const vardiyaRows = rowsOf('vardiyalar');
  if (vardiyaRows.length > 0) {
    const cleaned = withUser(vardiyaRows).map(({ id: _id, ...rest }) => ({
      ...rest,
      doktor_key: rest.doktor_key || rest.doktor_id || 'genel',
    }));
    await upsertInChunks('vardiyalar', cleaned, { onConflict: 'user_id,tarih,doktor_key' });
    stats.vardiyalar = vardiyaRows.length;
  }

  const labRows = rowsOf('lab_isleri');
  if (labRows.length > 0) {
    const ordered = [...labRows.filter((r) => !r.kaynak_id), ...labRows.filter((r) => r.kaynak_id)];
    await upsertInChunks('lab_isleri', withUser(ordered), { onConflict: 'id' });
    stats.lab_isleri = labRows.length;
  }

  const saglikRows = rowsOf('hasta_saglik').filter(
    (r) =>
      r.hasta &&
      ((Array.isArray(r.etiketler) && r.etiketler.length) ||
        (Array.isArray(r.kullandigi_ilaclar) && r.kullandigi_ilaclar.length) ||
        (Array.isArray(r.alerjik_ilaclar) && r.alerjik_ilaclar.length) ||
        r.not_text)
  );
  for (const r of saglikRows) {
    const unpacked = unpackSaglikRow(r);
    await saveHastaSaglik(r.hasta, {
      etiketler: unpacked.etiketler,
      kullandigiIlaclar: unpacked.kullandigiIlaclar,
      alerjikIlaclar: unpacked.alerjikIlaclar,
      not: unpacked.not,
    });
  }
  if (saglikRows.length > 0) stats.hasta_saglik = saglikRows.length;

  return { success: true, stats };
}

// ---------------------------------------------------------------------------
// WHATSAPP RANDEVU HATIRLATMA
// ---------------------------------------------------------------------------

const WA_TABLE_MISSING_MESSAGE =
  'WhatsApp hatırlatma tabloları bulunamadı. supabase_schema.sql dosyasındaki Bölüm 17\'yi Supabase SQL Editor\'de çalıştırın.';

const WA_STATUS_PRIORITY = ['gonderildi', 'gonderiliyor', 'bekliyor', 'iptal', 'hata', 'atlandi'];

function isWaTableMissingError(err) {
  return Boolean(err) && isMissingColumnOrTableError(err);
}

function isDuplicateKeyError(err) {
  return String(err?.code || '') === '23505';
}

function waClamp(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function waCleanTime(value, fallback) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value ?? '').trim());
  if (!m) return fallback;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return fallback;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

function waApptKey(randevuId, tarih, saat) {
  return `${randevuId}|${tarih}|${saat}`;
}

function waDoctorFullName(row) {
  if (!row) return '';
  return [String(row.unvan || '').trim(), String(row.ad_soyad || '').trim()].filter(Boolean).join(' ');
}

function waDefaultSettingsResult(tableReady) {
  return {
    ...DEFAULT_REMINDER_SETTINGS,
    sablonlar: [...DEFAULT_REMINDER_TEMPLATES],
    kopruDurumu: 'bagli_degil',
    kopruSonGorulme: null,
    kopruQr: '',
    labBildirimAktif: LAB_DIGEST_DEFAULTS.aktif,
    labBildirimSaati: LAB_DIGEST_DEFAULTS.saat,
    labBildirimGunleri: [...LAB_DIGEST_DEFAULTS.gunler],
    labTelefonlari: {},
    tableReady,
  };
}

function mapWaSettingsRow(row) {
  const templates = Array.isArray(row.sablonlar)
    ? row.sablonlar.filter((t) => typeof t === 'string' && t.trim())
    : [];
  return {
    id: row.id,
    aktif: row.aktif === true,
    kanal: row.kanal || 'baileys',
    klinikAdi: row.klinik_adi || DEFAULT_REMINDER_SETTINGS.klinikAdi,
    oncekiSaat: Number(row.onceki_saat) || DEFAULT_REMINDER_SETTINGS.oncekiSaat,
    gonderimBaslangicSaati: row.gonderim_baslangic_saati || DEFAULT_REMINDER_SETTINGS.gonderimBaslangicSaati,
    gonderimBitisSaati: row.gonderim_bitis_saati || DEFAULT_REMINDER_SETTINGS.gonderimBitisSaati,
    gunlukLimit: Number(row.gunluk_limit) || DEFAULT_REMINDER_SETTINGS.gunlukLimit,
    minAralikSn: Number(row.min_aralik_sn) || DEFAULT_REMINDER_SETTINGS.minAralikSn,
    maxAralikSn: Number(row.max_aralik_sn) || DEFAULT_REMINDER_SETTINGS.maxAralikSn,
    sablonlar: templates.length > 0 ? templates : [...DEFAULT_REMINDER_TEMPLATES],
    kopruDurumu: row.kopru_durumu || 'bagli_degil',
    kopruSonGorulme: row.kopru_son_gorulme || null,
    kopruQr: row.kopru_qr || '',
    labBildirimAktif: row.lab_bildirim_aktif === true,
    labBildirimSaati: row.lab_bildirim_saati || LAB_DIGEST_DEFAULTS.saat,
    labBildirimGunleri: normalizeLabDigestDays(row.lab_bildirim_gunleri),
    labTelefonlari: normalizeLabPhones(row.lab_telefonlari),
    updatedAt: row.updated_at || '',
    tableReady: true,
  };
}

function mapWaLogRow(row) {
  return {
    id: row.id,
    randevuId: row.randevu_id || null,
    hasta: row.hasta || '',
    telefon: row.telefon || '',
    randevuTarihi: row.randevu_tarihi || '',
    randevuSaati: row.randevu_saati || '',
    doktorAdi: row.doktor_adi || '',
    mesajMetni: row.mesaj_metni || '',
    kanal: row.kanal || 'baileys',
    durum: row.durum || 'bekliyor',
    hataMesaji: row.hata_mesaji || '',
    waMessageId: row.wa_message_id || '',
    planlananZaman: row.planlanan_zaman || null,
    gonderimZamani: row.gonderim_zamani || null,
    createdAt: row.created_at || '',
    tur: row.tur || 'randevu',
    labAdi: row.lab_adi || '',
  };
}

function waRequireValidPhone(phoneRaw) {
  const info = normalizeTurkishPhoneToE164(phoneRaw);
  if (!info.valid) {
    throw new Error(`Geçerli bir telefon numarası gerekli: ${info.reason}`);
  }
  return info;
}

function waRenderForAppointment(appointment, { settings, doctorName = '', customText = '' } = {}) {
  const custom = String(customText || '').trim();
  if (custom) return custom;
  const template = pickTemplateForAppointment(
    settings?.sablonlar,
    `${appointment.id}|${appointment.tarih}|${appointment.baslangicSaati}`
  );
  return renderReminderMessage(template, {
    hasta: appointment.hasta,
    tarih: appointment.tarih,
    saat: appointment.baslangicSaati,
    doktor: doctorName,
    klinik: settings?.klinikAdi || DEFAULT_REMINDER_SETTINGS.klinikAdi,
  });
}

function waThrowIfFailed(error, duplicateMessage = '') {
  if (!error) return;
  if (isWaTableMissingError(error)) throw new Error(WA_TABLE_MISSING_MESSAGE);
  if (duplicateMessage && isDuplicateKeyError(error)) throw new Error(duplicateMessage);
  throw error;
}

const WA_DUPLICATE_MESSAGE = 'Bu randevu için zaten aktif veya gönderilmiş bir hatırlatma kaydı var.';

export async function getWaReminderSettings() {
  const { data, error } = await supabase
    .from('wa_hatirlatma_ayarlari')
    .select('*')
    .limit(1)
    .maybeSingle();

  if (error) {
    if (isWaTableMissingError(error)) return waDefaultSettingsResult(false);
    throw error;
  }
  if (!data) return waDefaultSettingsResult(true);
  return mapWaSettingsRow(data);
}

export async function saveWaReminderSettings(payload = {}) {
  const user = await getCurrentUser();

  const minAralikSn = waClamp(payload.minAralikSn, 15, 600, DEFAULT_REMINDER_SETTINGS.minAralikSn);
  const maxAralikSn = Math.min(
    900,
    Math.max(minAralikSn, waClamp(payload.maxAralikSn, 15, 900, DEFAULT_REMINDER_SETTINGS.maxAralikSn))
  );

  let sablonlar = Array.isArray(payload.sablonlar)
    ? payload.sablonlar.map((t) => String(t ?? '').trim()).filter(Boolean)
    : [];
  if (sablonlar.length === 0) sablonlar = [...DEFAULT_REMINDER_TEMPLATES];

  const row = {
    user_id: user.id,
    aktif: payload.aktif === true,
    kanal: ['baileys', 'cloud_api', 'manuel'].includes(payload.kanal) ? payload.kanal : 'baileys',
    klinik_adi: String(payload.klinikAdi ?? '').trim() || DEFAULT_REMINDER_SETTINGS.klinikAdi,
    onceki_saat: waClamp(payload.oncekiSaat, 1, 168, DEFAULT_REMINDER_SETTINGS.oncekiSaat),
    gonderim_baslangic_saati: waCleanTime(
      payload.gonderimBaslangicSaati,
      DEFAULT_REMINDER_SETTINGS.gonderimBaslangicSaati
    ),
    gonderim_bitis_saati: waCleanTime(
      payload.gonderimBitisSaati,
      DEFAULT_REMINDER_SETTINGS.gonderimBitisSaati
    ),
    gunluk_limit: waClamp(payload.gunlukLimit, 1, 200, DEFAULT_REMINDER_SETTINGS.gunlukLimit),
    min_aralik_sn: minAralikSn,
    max_aralik_sn: maxAralikSn,
    sablonlar,
    updated_at: new Date().toISOString(),
  };

  // kopru_durumu ve kopru_son_gorulme bilinçli olarak gönderilmez (köprü yönetir).
  const { data, error } = await supabase
    .from('wa_hatirlatma_ayarlari')
    .upsert(row, { onConflict: 'user_id' })
    .select('*')
    .single();
  waThrowIfFailed(error);

  return {
    success: true,
    message: 'WhatsApp hatırlatma ayarları kaydedildi.',
    settings: mapWaSettingsRow(data),
  };
}

export async function getWaReminderLogs({ limit = 60 } = {}) {
  const { data, error } = await supabase
    .from('wa_hatirlatma_loglari')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Math.max(1, Math.min(500, Number(limit) || 60)));

  if (error) {
    if (isWaTableMissingError(error)) return { logs: [], tableReady: false };
    throw error;
  }
  return { logs: (data || []).map(mapWaLogRow), tableReady: true };
}

export async function getUpcomingAppointmentReminders({ daysAhead = 3 } = {}) {
  const today = toIsoDateLocal(new Date());
  const endDate = addDaysIso(today, Math.max(0, Number(daysAhead) || 0));

  const [apptRes, patientRes, doctorRes, settings] = await Promise.all([
    fetchAllRows(() =>
      supabase
        .from('randevular')
        .select('*')
        .eq('durum', 'Planlandı')
        .gte('tarih', today)
        .lte('tarih', endDate)
        .order('tarih')
        .order('baslangic_saati')
        .order('id')
    ),
    fetchAllRows(() => supabase.from('hastalar').select('*').order('id')),
    supabase.from('doktorlar').select('id, ad_soyad, unvan'),
    getWaReminderSettings(),
  ]);

  if (apptRes.error) throw apptRes.error;
  if (patientRes.error) throw patientRes.error;
  if (doctorRes.error) throw doctorRes.error;

  const appointments = (apptRes.data || []).map(mapAppointmentRow);

  const phoneByName = new Map();
  (patientRes.data || []).forEach((p) => {
    const key = String(p.hasta_adi || '').trim().toLocaleLowerCase('tr-TR');
    if (key && !phoneByName.has(key)) {
      const pick = pickReminderPhoneRaw(p);
      phoneByName.set(key, { ...pick, kisi: String(p.iletisim_kisi || '').trim() });
    }
  });

  const doctorById = new Map((doctorRes.data || []).map((d) => [d.id, waDoctorFullName(d)]));

  let sentTodayCount = 0;
  const logsByKey = new Map();

  if (settings.tableReady) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const { count, error: countErr } = await supabase
      .from('wa_hatirlatma_loglari')
      .select('id', { count: 'exact', head: true })
      .eq('durum', 'gonderildi')
      .not('tur', 'like', 'lab%')
      .neq('tur', ODEME_ARAMA_TUR)
      .gte('gonderim_zamani', startOfDay.toISOString());
    if (countErr && !isWaTableMissingError(countErr)) throw countErr;
    sentTodayCount = count || 0;

    const apptIds = appointments.map((a) => a.id);
    for (let i = 0; i < apptIds.length; i += 200) {
      const chunk = apptIds.slice(i, i + 200);
      const { data: logRows, error: logErr } = await supabase
        .from('wa_hatirlatma_loglari')
        .select('*')
        .in('randevu_id', chunk)
        .order('created_at', { ascending: false });
      if (logErr) {
        if (isWaTableMissingError(logErr)) break;
        throw logErr;
      }
      (logRows || []).forEach((row) => {
        const log = mapWaLogRow(row);
        const key = waApptKey(log.randevuId, log.randevuTarihi, log.randevuSaati);
        if (!logsByKey.has(key)) logsByKey.set(key, []);
        logsByKey.get(key).push(log);
      });
    }
  }

  // Aynı randevunun işlemleri tek satırda gösterilir: hastaya randevu başına tek mesaj gider
  const gruplar = new Map();
  appointments.forEach((a) => {
    const key = [a.tarih, a.baslangicSaati, String(a.hasta || '').trim().toLocaleLowerCase('tr-TR')].join('|');
    if (!gruplar.has(key)) gruplar.set(key, []);
    gruplar.get(key).push(a);
  });

  const items = [...gruplar.values()].map((grup) => {
    const kayitli = (a) => logsByKey.get(waApptKey(a.id, a.tarih, a.baslangicSaati)) || [];
    const temsilci = grup.find((a) => kayitli(a).length > 0) || grup[0];
    const appointment = { ...temsilci, islem: grup.map((a) => a.islem).filter(Boolean).join(' + ') };
    const doctorName = doctorById.get(appointment.doktorId) || '';
    const pick = phoneByName.get(String(appointment.hasta || '').trim().toLocaleLowerCase('tr-TR'));
    const phoneRaw = pick?.raw || '';
    const phoneInfo = normalizeTurkishPhoneToE164(phoneRaw);
    // Hatırlatma iletişim kişisine gidiyorsa listede belirtilir (örn. "Kızı Ayşe").
    const iletisimKisi = pick?.iletisim ? pick.kisi || 'İletişim kişisi' : '';

    const logs = grup.flatMap(kayitli);
    let latestLog = null;
    for (const status of WA_STATUS_PRIORITY) {
      const found = logs.find((l) => l.durum === status);
      if (found) {
        latestLog = found;
        break;
      }
    }

    const previewText = waRenderForAppointment(appointment, { settings, doctorName });
    return {
      appointment,
      doctorName,
      phoneRaw,
      phoneInfo,
      iletisimKisi,
      status: latestLog?.durum || '',
      latestLog,
      previewText,
      waMeUrl: phoneInfo.valid ? buildWaMeUrl(phoneInfo.normalized, previewText) : '',
    };
  });

  return { items, settings, sentTodayCount, tableReady: settings.tableReady };
}

export async function queueWaReminderForAppointment(
  appointment,
  { settings, doctorName = '', phoneRaw = '', customText = '' } = {}
) {
  if (!appointment?.id) throw new Error('Randevu bilgisi eksik.');
  const phone = waRequireValidPhone(phoneRaw);
  const effectiveSettings = settings || (await getWaReminderSettings());
  const text = waRenderForAppointment(appointment, { settings: effectiveSettings, doctorName, customText });

  const { data, error } = await supabase
    .from('wa_hatirlatma_loglari')
    .insert({
      randevu_id: appointment.id,
      hasta: appointment.hasta,
      telefon: phone.normalized,
      randevu_tarihi: appointment.tarih,
      randevu_saati: appointment.baslangicSaati,
      doktor_adi: doctorName,
      mesaj_metni: text,
      kanal: 'baileys',
      durum: 'bekliyor',
    })
    .select('*')
    .single();
  waThrowIfFailed(error, WA_DUPLICATE_MESSAGE);

  return {
    success: true,
    message: `${appointment.hasta} için hatırlatma kuyruğa alındı.`,
    log: mapWaLogRow(data),
  };
}

export async function sendTestWaReminder({ telefon, mesajMetni = '', klinikAdi = '' } = {}) {
  const phone = waRequireValidPhone(telefon);
  const text =
    String(mesajMetni || '').trim() ||
    renderReminderMessage(DEFAULT_REMINDER_TEMPLATES[0], {
      hasta: 'Test Hasta',
      tarih: addDaysIso(toIsoDateLocal(new Date()), 1),
      saat: '10:30',
      doktor: 'Dt. Örnek Hekim',
      klinik: String(klinikAdi || '').trim() || DEFAULT_REMINDER_SETTINGS.klinikAdi,
    });

  const { data, error } = await supabase
    .from('wa_hatirlatma_loglari')
    .insert({
      randevu_id: null,
      hasta: 'Test Mesajı',
      telefon: phone.normalized,
      randevu_tarihi: '',
      randevu_saati: '',
      doktor_adi: '',
      mesaj_metni: text,
      kanal: 'baileys',
      durum: 'bekliyor',
      tur: 'test',
    })
    .select('*')
    .single();
  waThrowIfFailed(error);

  return {
    success: true,
    message: 'Test mesajı kuyruğa alındı. Köprü çalışıyorsa kısa süre içinde gönderilecek.',
    log: mapWaLogRow(data),
  };
}

export async function markWaReminderManualSent(
  appointment,
  { phoneRaw = '', doctorName = '', mesajMetni = '' } = {}
) {
  if (!appointment?.id) throw new Error('Randevu bilgisi eksik.');
  const phone = normalizeTurkishPhoneToE164(phoneRaw);

  const { error } = await supabase.from('wa_hatirlatma_loglari').insert({
    randevu_id: appointment.id,
    hasta: appointment.hasta,
    telefon: phone.valid ? phone.normalized : String(phoneRaw || '').trim(),
    randevu_tarihi: appointment.tarih,
    randevu_saati: appointment.baslangicSaati,
    doktor_adi: doctorName,
    mesaj_metni: mesajMetni,
    kanal: 'manuel',
    durum: 'gonderildi',
    gonderim_zamani: new Date().toISOString(),
  });

  if (error && !isDuplicateKeyError(error)) waThrowIfFailed(error);
  return {
    success: true,
    message: `${appointment.hasta} için hatırlatma gönderildi olarak işaretlendi.`,
  };
}

export async function skipWaReminderForAppointment(appointment, { doctorName = '', phoneRaw = '' } = {}) {
  if (!appointment?.id) throw new Error('Randevu bilgisi eksik.');

  const { data: queued, error: findErr } = await supabase
    .from('wa_hatirlatma_loglari')
    .select('id')
    .eq('randevu_id', appointment.id)
    .eq('randevu_tarihi', appointment.tarih)
    .eq('randevu_saati', appointment.baslangicSaati)
    .eq('durum', 'bekliyor')
    .limit(1);
  waThrowIfFailed(findErr);

  if (queued && queued.length > 0) {
    const { error } = await supabase
      .from('wa_hatirlatma_loglari')
      .update({ durum: 'iptal', hata_mesaji: 'Kullanıcı tarafından atlandı' })
      .eq('id', queued[0].id)
      .eq('durum', 'bekliyor');
    waThrowIfFailed(error);
  } else {
    const phone = normalizeTurkishPhoneToE164(phoneRaw);
    const { error } = await supabase.from('wa_hatirlatma_loglari').insert({
      randevu_id: appointment.id,
      hasta: appointment.hasta,
      telefon: phone.valid ? phone.normalized : String(phoneRaw || '').trim(),
      randevu_tarihi: appointment.tarih,
      randevu_saati: appointment.baslangicSaati,
      doktor_adi: doctorName,
      kanal: 'baileys',
      durum: 'iptal',
      hata_mesaji: 'Kullanıcı tarafından atlandı',
    });
    waThrowIfFailed(error);
  }

  return { success: true, message: `${appointment.hasta} için hatırlatma atlandı.` };
}

export async function cancelQueuedWaReminder(logId) {
  if (!logId) throw new Error('Kayıt ID eksik.');
  const { data, error } = await supabase
    .from('wa_hatirlatma_loglari')
    .update({ durum: 'iptal', hata_mesaji: 'Kuyruktan çıkarıldı' })
    .eq('id', logId)
    .eq('durum', 'bekliyor')
    .select('id');
  waThrowIfFailed(error);

  if (!data || data.length === 0) {
    throw new Error('Kayıt artık kuyrukta değil (gönderilmeye başlanmış olabilir).');
  }
  return { success: true, message: 'Hatırlatma kuyruktan çıkarıldı.' };
}

export async function retryWaReminderLog(logItem) {
  if (!logItem?.id) throw new Error('Kayıt bilgisi eksik.');
  if (!['hata', 'atlandi', 'iptal'].includes(logItem.durum)) {
    throw new Error('Yalnızca hatalı, atlanan veya iptal edilen kayıtlar tekrar denenebilir.');
  }
  const isLabLog = String(logItem.tur || '').startsWith('lab');
  if (isLabLog && !String(logItem.mesajMetni || '').trim()) {
    throw new Error('Bu kayıtta gönderilecek iş listesi yok. Lab Bildirimi sekmesinden güncel listeyi gönderin.');
  }
  let rawPhone = logItem.telefon;
  if (!isLabLog && !normalizeTurkishPhoneToE164(rawPhone).valid && logItem.hasta) {
    try {
      const profile = await getPatientProfileByName(logItem.hasta);
      const pick = profile
        ? pickReminderPhoneRaw({
            telefon: profile.telefon,
            telefon2: profile.telefon2,
            hatirlatma_iletisim: profile.hatirlatmaIletisim,
          })
        : null;
      if (pick?.raw) rawPhone = pick.raw;
    } catch {
      // Profil okunamazsa mevcut telefonla devam edilir
    }
  }
  const phone = waRequireValidPhone(rawPhone);
  // Elle verilmiş bilgilendirme formu tekrar gönderilmez
  if (logItem.tur === CERRAHI_BILGI_TUR) {
    const hasta = await findPatientRowByName(logItem.hasta);
    if (hasta?.id && (await cerrahiBilgiElleVerildi(hasta.id, logItem.randevuTarihi))) {
      throw new Error('Bu ameliyatın formu hastaya zaten elle verilmiş; tekrar gönderilmez.');
    }
  }

  const { data, error } = await supabase
    .from('wa_hatirlatma_loglari')
    .insert({
      randevu_id: logItem.randevuId || null,
      hasta: logItem.hasta,
      telefon: phone.normalized,
      randevu_tarihi: logItem.randevuTarihi || '',
      randevu_saati: logItem.randevuSaati || '',
      doktor_adi: logItem.doktorAdi || '',
      mesaj_metni: logItem.mesajMetni || '',
      kanal: 'baileys',
      durum: 'bekliyor',
      // Otomatik lab listesi günde bir kayıtla sınırlı olduğundan tekrar deneme elle gönderim sayılır.
      tur: isLabLog ? LAB_DIGEST_TUR_MANUEL : logItem.tur || 'randevu',
      lab_adi: logItem.labAdi || '',
    })
    .select('*')
    .single();
  waThrowIfFailed(error, logItem.tur === ODEME_MESAJ_TUR ? ODEME_SIRADA_MESAJI : WA_DUPLICATE_MESSAGE);

  return {
    success: true,
    message: `${logItem.hasta} için hatırlatma yeniden kuyruğa alındı.`,
    log: mapWaLogRow(data),
  };
}

// --- Gelen kutusu: hastaların WhatsApp yanıtları (köprü yazar) -----------------

const GELEN_MESAJ_ALANLARI = '*, hastalar(hasta_adi, doktor_id)';

const mapGelenMesaj = (row) => ({
  id: row.id,
  hastaId: row.hasta_id,
  hasta: row.hastalar?.hasta_adi || '',
  doktorId: row.hastalar?.doktor_id || '',
  telefon: row.telefon || '',
  tur: row.tur,
  metin: row.metin || '',
  gelisZamani: row.gelis_zamani,
  ilgilenildiAt: row.ilgilenildi_at || '',
});

/** Mesajlara hastanın sıradaki planlı randevusunu ve aynı numaradaki öteki hastaları ekler. */
async function gelenMesajBaglami(mesajlar) {
  if (mesajlar.length === 0) return mesajlar;
  const adlar = [...new Set(mesajlar.map((m) => m.hasta))];
  const [randevular, hastalar, hekimler] = await Promise.all([
    supabase
      .from('randevular')
      .select('hasta, tarih, baslangic_saati, doktor_id')
      .in('hasta', adlar)
      .eq('durum', 'Planlandı')
      .gte('tarih', todayIsoIstanbul())
      .order('tarih')
      .order('baslangic_saati'),
    fetchAllRows(() =>
      supabase.from('hastalar').select('id, hasta_adi, telefon, telefon2').or('telefon.neq.,telefon2.neq.').order('id')
    ),
    supabase.from('doktorlar').select('id, ad_soyad, unvan'),
  ]);
  const ilkHata = randevular.error || hastalar.error || hekimler.error;
  if (ilkHata) throw ilkHata;
  const hekimAdi = new Map(hekimler.data.map((d) => [d.id, waDoctorFullName(d)]));
  const kartlar = hastalar.data.map((h) => ({ id: h.id, hastaAdi: h.hasta_adi, telefon: h.telefon, telefon2: h.telefon2 }));
  return mesajlar.map((m) => {
    const r = randevular.data.find((x) => x.hasta === m.hasta);
    return {
      ...m,
      randevu: r ? { tarih: r.tarih, saat: r.baslangic_saati || '', doktorAdi: hekimAdi.get(r.doktor_id) || '' } : null,
      ortaklar: numaraOrtaklari(m.telefon, kartlar, m.hastaId),
    };
  });
}

/** Bekleyen mesajların tümü (ne kadar eski olursa olsun). Tablo kurulmamışsa tabloVar = false. */
export async function getBekleyenMesajlar() {
  const { data, error } = await fetchAllRows(() =>
    supabase.from('wa_gelen_mesajlar').select(GELEN_MESAJ_ALANLARI).is('ilgilenildi_at', null).order('gelis_zamani').order('id')
  );
  if (isWaTableMissingError(error)) return { tabloVar: false, mesajlar: [] };
  if (error) throw error;
  return { tabloVar: true, mesajlar: await gelenMesajBaglami(data.map(mapGelenMesaj)) };
}

/** İlgilenilen son 100 mesaj */
export async function getIlgilenilenMesajlar() {
  const { data, error } = await supabase
    .from('wa_gelen_mesajlar')
    .select(GELEN_MESAJ_ALANLARI)
    .not('ilgilenildi_at', 'is', null)
    .order('gelis_zamani', { ascending: false })
    .limit(100);
  if (error) throw error;
  return gelenMesajBaglami(data.map(mapGelenMesaj));
}

/** Hastaya bağlı ya da hastanın numaralarından gelen son 200 mesaj */
export async function getHastaMesajlari({ id, telefon, telefon2 }) {
  if (!id) return [];
  const numaralar = [telefon, telefon2].map(normalizeTurkishPhoneToE164).filter((n) => n.valid).map((n) => n.normalized);
  const { data, error } = await supabase
    .from('wa_gelen_mesajlar')
    .select(GELEN_MESAJ_ALANLARI)
    .or([`hasta_id.eq.${id}`, numaralar.length > 0 && `telefon.in.(${numaralar.join(',')})`].filter(Boolean).join(','))
    .order('gelis_zamani', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data.map(mapGelenMesaj);
}

/** Yalnızca verilen mesajları işaretler: ekranda görülmeden gelen yeni mesaj yanlışlıkla kapanmaz. */
export async function mesajlariIsaretle(idler, ilgilenildi) {
  const { data, error } = await supabase
    .from('wa_gelen_mesajlar')
    .update({ ilgilenildi_at: ilgilenildi ? new Date().toISOString() : null })
    .in('id', idler)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(YETKI_YOK_MESAJI);
}

/** Finans > Tahsilatlar: tutarı olan bütün ödeme satırları (yalnızca anlaşılan toplamı yazan satırlar gelmez) */
export async function getTahsilatlar() {
  const { data, error } = await fetchAllRows(() => supabase.from('odemeler').select('*').gt('tutar', 0).order('id'));
  if (error) throw error;
  return data.map(mapPaymentRow);
}

/** Finans > Primler: prim getiren bütün işlem kayıtları (yalnızca yönetici) */
export async function getPrimKayitlari() {
  const { data, error } = await fetchAllRows(() =>
    supabase.from('kayitlar').select('*, prim_kontrolleri(durum, prim)').gt('toplam_prim', 0).order('id')
  );
  if (error) throw error;
  return data.map((row) => ({ ...mapRecordRow(row), kontrol: primKontrolu(row) }));
}

// Kayıt başına tek işaret; ilişki dizi olarak da dönebilir
const primKontrolu = (row) => gecerliKontrol([row.prim_kontrolleri || []].flat()[0], Number(row.toplam_prim) || 0);

/** durum: 'dogru' | 'yanlis' | '' (işareti kaldırır). Kaydın primine dokunmaz. */
export async function setPrimKontrol(kayit, durum) {
  const tablo = supabase.from('prim_kontrolleri');
  const { error } = durum
    ? await tablo.upsert({ kayit_id: kayit.id, durum, prim: kayit.toplamPrim }, { onConflict: 'kayit_id' })
    : await tablo.delete().eq('kayit_id', kayit.id);
  if (error) throw error;
}

/**
 * Yanlış işaretli kayıtların primini 0 yapar ve [Primsiz] etiketi koyar; hasta ücreti değişmez.
 * İşaret ve tutar yeniden okunur: bu sırada başka cihazda değişen kayıt atlanır.
 */
export async function primsizYap(kayitlar) {
  let adet = 0;
  for (let i = 0; i < kayitlar.length; i += 100) {
    const idler = kayitlar.slice(i, i + 100).map((k) => k.id);
    const { data, error } = await supabase
      .from('kayitlar')
      .select('id, not_text, toplam_prim, prim_kontrolleri(durum, prim)')
      .in('id', idler);
    if (error) throw error;
    for (const row of data.filter((r) => primKontrolu(r) === 'yanlis')) {
      const { data: yazilan, error: yazErr } = await supabase
        .from('kayitlar')
        .update({ birim_prim: 0, toplam_prim: 0, not_text: primsizNot(row.not_text) })
        .eq('id', row.id)
        .eq('toplam_prim', row.toplam_prim)
        .select('id');
      if (yazErr) throw yazErr;
      adet += yazilan.length;
    }
  }
  return { adet, atlanan: kayitlar.length - adet };
}

// --- Borçlar: ödeme mesajları, aramalar ve ödeme sözleri ----------------------

const ODEME_SIRADA_MESAJI = 'Bu hastanın sırada bekleyen bir ödeme mesajı zaten var.';

export async function getOdemeIletisimleri() {
  const { data, error } = await fetchAllRows(() =>
    supabase.from('wa_hatirlatma_loglari').select('*').in('tur', [ODEME_MESAJ_TUR, ODEME_ARAMA_TUR]).order('id')
  );
  if (error) throw error;
  return (data || []).map(mapWaLogRow);
}

/** Gönderim saatleri, günlük sınırdan bugün kalan ve WhatsApp bağlantısı. */
export async function getOdemeGonderimBilgisi() {
  const gunBasi = new Date();
  gunBasi.setHours(0, 0, 0, 0);
  const [ayar, { count, error }] = await Promise.all([
    getWaReminderSettings(),
    supabase
      .from('wa_hatirlatma_loglari')
      .select('id', { count: 'exact', head: true })
      .eq('durum', 'gonderildi')
      .not('tur', 'like', 'lab%')
      .neq('tur', ODEME_ARAMA_TUR)
      .gte('gonderim_zamani', gunBasi.toISOString()),
  ]);
  if (error) throw error;
  return {
    klinik: ayar.klinikAdi,
    baslangic: ayar.gonderimBaslangicSaati,
    bitis: ayar.gonderimBitisSaati,
    sinir: ayar.gunlukLimit,
    kalan: Math.max(0, ayar.gunlukLimit - (count || 0)),
    bagli: isBridgeOnline(ayar.kopruDurumu, ayar.kopruSonGorulme),
  };
}

/** Ödeme mesajını WhatsApp sırasına ekler; gönderim saatini, aralığı ve günlük sınırı köprü uygular. */
export async function queueOdemeMesaji({ hasta, telefon, mesajMetni }) {
  const name = String(hasta || '').trim();
  const text = String(mesajMetni || '').trim();
  if (!name) throw new Error('Hasta adı belirtilmelidir.');
  if (!text) throw new Error('Gönderilecek mesaj boş.');
  const phone = waRequireValidPhone(telefon);
  const { error } = await supabase.from('wa_hatirlatma_loglari').insert({
    hasta: name,
    telefon: phone.normalized,
    mesaj_metni: text,
    kanal: 'baileys',
    durum: 'bekliyor',
    tur: ODEME_MESAJ_TUR,
  });
  waThrowIfFailed(error, ODEME_SIRADA_MESAJI);
  return { success: true, message: 'Ödeme hatırlatması sıraya alındı.' };
}

/** Toplu ekleme. Liste açıkken başka cihazdan mesaj gitmiş olabilir: 7 gün kuralı burada yeniden denetlenir. */
export async function queueOdemeMesajlari(items = []) {
  const sinir = new Date(Date.now() - (MESAJ_BEKLEME_GUN - 1) * 86400000);
  sinir.setHours(0, 0, 0, 0);
  const { data: yakin, error } = await supabase
    .from('wa_hatirlatma_loglari')
    .select('hasta')
    .eq('tur', ODEME_MESAJ_TUR)
    .or(`durum.in.(bekliyor,gonderiliyor),and(durum.eq.gonderildi,gonderim_zamani.gte.${sinir.toISOString()})`);
  waThrowIfFailed(error);
  const key = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
  const yakinAdlar = new Set((yakin || []).map((r) => key(r.hasta)));

  let eklenen = 0;
  const atlanan = [];
  for (const item of items) {
    if (item.uyeler.some((ad) => yakinAdlar.has(key(ad)))) {
      atlanan.push(item.hasta);
      continue;
    }
    try {
      await queueOdemeMesaji(item);
      eklenen += 1;
    } catch {
      atlanan.push(item.hasta);
    }
  }
  const parts = [`${eklenen} hesap için ödeme hatırlatması sıraya alındı.`];
  if (atlanan.length) parts.push(`Sıraya alınamayan: ${atlanan.join(', ')}.`);
  return { success: atlanan.length === 0, eklenen, atlanan, message: parts.join(' ') };
}

/** Elle gönderilen WhatsApp mesajı (tip 'mesaj') ya da telefonla arama (tip 'arama') kaydı. */
export async function saveOdemeIletisimi({ hasta, tip, telefon = '', tarih = '', metin = '' }) {
  const name = String(hasta || '').trim();
  if (!name) throw new Error('Hasta adı belirtilmelidir.');
  const bugun = toIsoDateLocal(new Date());
  const gun = tarih || bugun;
  if (!ISO_DATE_RE.test(gun)) throw new Error('Geçerli bir tarih seçiniz.');
  if (gun > bugun) throw new Error('İleri tarihli arama kaydedilemez.');
  const arama = tip === 'arama';
  const { error } = await supabase.from('wa_hatirlatma_loglari').insert({
    hasta: name,
    telefon: normalizeTurkishPhoneToE164(telefon).normalized,
    mesaj_metni: String(metin || '').trim(),
    kanal: 'manuel',
    durum: 'gonderildi',
    gonderim_zamani: (gun === bugun ? new Date() : new Date(`${gun}T12:00:00`)).toISOString(),
    tur: arama ? ODEME_ARAMA_TUR : ODEME_MESAJ_TUR,
  });
  waThrowIfFailed(error);
  return { success: true, message: arama ? 'Arama kaydı eklendi.' : 'WhatsApp mesajı kaydedildi.' };
}

/** Yalnızca elle girilen kayıt silinir; otomatik gönderilen mesajın kaydı kalır. */
export async function deleteOdemeIletisimi(id) {
  const { data, error } = await supabase
    .from('wa_hatirlatma_loglari')
    .delete()
    .eq('id', id)
    .eq('kanal', 'manuel')
    .in('tur', [ODEME_MESAJ_TUR, ODEME_ARAMA_TUR])
    .select('id');
  waThrowIfFailed(error);
  if (!data?.length) throw new Error('Kayıt silinemedi; listeyi yenileyip tekrar deneyin.');
  return { success: true, message: 'Kayıt silindi.' };
}

/**
 * Ödeme sözü. Tarih değişirse bugünün tarihiyle yeni söz olur, eskisi geçmişte "ertelendi" kalır;
 * yalnızca not değişirse mevcut söz düzeltilir. mevcut: { id, tarih } | null
 */
export async function saveOdemeSozu({ hastaId, tarih, not = '', mevcut = null }) {
  if (!hastaId) throw new Error('Hasta kartı bulunamadı.');
  if (!ISO_DATE_RE.test(String(tarih || ''))) throw new Error('Söz tarihini seçiniz.');
  const notText = String(not || '').trim().slice(0, 200);
  const bugun = toIsoDateLocal(new Date());
  const ayniTarih = mevcut?.id && mevcut.tarih === tarih;
  if (!ayniTarih && tarih < bugun) throw new Error('Söz tarihi geçmiş bir gün olamaz.');
  const sorgu = ayniTarih
    ? supabase.from('odeme_sozleri').update({ not_text: notText }).eq('id', mevcut.id)
    : supabase
        .from('odeme_sozleri')
        .upsert(
          { hasta_id: hastaId, verilis_tarihi: bugun, soz_tarihi: tarih, not_text: notText },
          { onConflict: 'hasta_id,verilis_tarihi' }
        );
  const { data, error } = await sorgu.select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Söz kaydedilemedi; listeyi yenileyip tekrar deneyin.');
  return { success: true, message: 'Ödeme sözü kaydedildi.' };
}

export async function deleteOdemeSozu(id) {
  const { data, error } = await supabase.from('odeme_sozleri').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Söz kaldırılamadı; listeyi yenileyip tekrar deneyin.');
  return { success: true, message: 'Ödeme sözü kaldırıldı.' };
}

/** Listeden hızlı telefon girişi. eski: ekrandaki değer; kart bu arada değiştiyse üzerine yazılmaz. */
export async function saveHastaTelefonu({ hastaId, telefon, eski = '' }) {
  if (!hastaId) throw new Error('Hasta kartı bulunamadı.');
  waRequireValidPhone(telefon);
  const { data, error } = await supabase
    .from('hastalar')
    .update({ telefon: formatTurkishPhoneInput(telefon) })
    .eq('id', hastaId)
    .eq('telefon', eski)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Hasta kartı bu arada değişmiş; listeyi yenileyin.');
  return { success: true, message: 'Telefon kaydedildi.' };
}

// --- Lab WhatsApp iş listesi -------------------------------------------------

export async function saveWaLabDigestSettings({ aktif, saat, gunler, telefonlar } = {}) {
  const user = await getCurrentUser();
  const phones = normalizeLabPhones(telefonlar);
  for (const [lab, raw] of Object.entries(phones)) {
    const info = normalizeTurkishPhoneToE164(raw);
    if (!info.valid) throw new Error(`${lab} telefonu geçersiz: ${info.reason}`);
    phones[lab] = info.normalized;
  }
  const days = normalizeLabDigestDays(gunler);
  if (aktif === true && days.length === 0) throw new Error('En az bir gönderim günü seçiniz.');
  if (aktif === true && Object.keys(phones).length === 0) {
    throw new Error('Otomatik gönderim için en az bir lab telefonu giriniz.');
  }

  const patch = {
    lab_bildirim_aktif: aktif === true,
    lab_bildirim_saati: waCleanTime(saat, LAB_DIGEST_DEFAULTS.saat),
    lab_bildirim_gunleri: days,
    lab_telefonlari: phones,
    updated_at: new Date().toISOString(),
  };

  // Satır varsa yalnızca lab alanları güncellenir (hatırlatma ayarlarına dokunulmaz).
  let { data, error } = await supabase
    .from('wa_hatirlatma_ayarlari')
    .update(patch)
    .eq('user_id', user.id)
    .select('*');
  waThrowIfFailed(error);
  if (!data || data.length === 0) {
    ({ data, error } = await supabase
      .from('wa_hatirlatma_ayarlari')
      .insert({ user_id: user.id, aktif: false, ...patch })
      .select('*'));
    waThrowIfFailed(error);
  }

  return {
    success: true,
    message: 'Lab bildirim ayarları kaydedildi.',
    settings: mapWaSettingsRow(data[0]),
  };
}

/** Her lab için güncel bekleyen işleri ve gönderilecek mesajın önizlemesini döner. */
export async function getLabDigestPreview({ settings: givenSettings = null } = {}) {
  const [labRes, doctorRes, settings] = await Promise.all([
    fetchAllRows(() =>
      supabase.from('lab_isleri').select('*').order('created_at', { ascending: true }).order('id')
    ),
    supabase.from('doktorlar').select('id, ad_soyad, unvan'),
    givenSettings ? Promise.resolve(givenSettings) : getWaReminderSettings(),
  ]);
  if (labRes.error) throw labRes.error;
  if (doctorRes.error) throw doctorRes.error;

  const doctorNameById = new Map((doctorRes.data || []).map((d) => [d.id, waDoctorFullName(d)]));
  const groups = groupLabDigestItems(await withLabAppointmentTimes(labRes.data || [], { onlyOpen: true }));
  const todayIso = toIsoDateLocal(new Date());

  let todayLogs = [];
  if (settings.tableReady) {
    const { data, error } = await supabase
      .from('wa_hatirlatma_loglari')
      .select('*')
      .like('tur', 'lab%')
      .gte('created_at', (() => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        return d.toISOString();
      })())
      .order('created_at', { ascending: false });
    if (error && !isWaTableMissingError(error)) throw error;
    todayLogs = (data || []).map(mapWaLogRow);
  }

  const labNames = getLabDigestLabNames(settings.labTelefonlari, LABS);
  for (const lab of groups.keys()) if (!labNames.includes(lab)) labNames.push(lab);

  const labs = labNames.map((lab) => {
    const g = groups.get(lab) || { gidecek: [], beklenen: [] };
    return {
      lab,
      gidecekCount: g.gidecek.length,
      beklenenCount: g.beklenen.length,
      message: buildLabDigestMessage({
        lab,
        klinik: settings.klinikAdi,
        gidecek: g.gidecek,
        beklenen: g.beklenen,
        todayIso,
        doctorNameById,
      }),
      todayLog: todayLogs.find((l) => l.labAdi === lab) || null,
    };
  });

  return { labs, todayIso };
}

export async function queueLabDigestNow({ lab, telefon, mesajMetni } = {}) {
  const labName = String(lab || '').trim();
  if (!labName) throw new Error('Lab seçilmedi.');
  const text = String(mesajMetni || '').trim();
  if (!text) throw new Error(`${labName} için bildirilecek bekleyen iş yok.`);
  const phone = waRequireValidPhone(telefon);

  const { data: queued, error: findErr } = await supabase
    .from('wa_hatirlatma_loglari')
    .select('id')
    .like('tur', 'lab%')
    .eq('lab_adi', labName)
    .in('durum', ['bekliyor', 'gonderiliyor'])
    .limit(1);
  waThrowIfFailed(findErr);
  if (queued && queued.length > 0) {
    throw new Error(`${labName} için zaten kuyrukta bekleyen bir mesaj var.`);
  }

  const { data, error } = await supabase
    .from('wa_hatirlatma_loglari')
    .insert({
      randevu_id: null,
      hasta: labDigestLogTitle(labName),
      telefon: phone.normalized,
      randevu_tarihi: toIsoDateLocal(new Date()),
      randevu_saati: '',
      doktor_adi: '',
      mesaj_metni: text,
      kanal: 'baileys',
      durum: 'bekliyor',
      tur: LAB_DIGEST_TUR_MANUEL,
      lab_adi: labName,
    })
    .select('*')
    .single();
  waThrowIfFailed(error);

  return {
    success: true,
    message: `${labName} iş listesi kuyruğa alındı. Köprü çalışıyorsa kısa süre içinde gönderilecek.`,
    log: mapWaLogRow(data),
  };
}

export async function getScheduleReminderMeta(appointmentIds = []) {
  const emptyMeta = (tableReady, extra = {}) => ({
    summary: {
      active: false,
      bridgeOnline: false,
      kopruDurumu: 'bagli_degil',
      kopruSonGorulme: null,
      tableReady,
      ...extra,
    },
    statusByAppt: {},
  });

  let settings;
  try {
    settings = await getWaReminderSettings();
  } catch {
    return emptyMeta(false);
  }
  if (!settings.tableReady) return emptyMeta(false);

  const summary = {
    active: settings.aktif === true,
    bridgeOnline: isBridgeOnline(settings.kopruDurumu, settings.kopruSonGorulme),
    kopruDurumu: settings.kopruDurumu,
    kopruSonGorulme: settings.kopruSonGorulme,
    tableReady: true,
  };

  const ids = [...new Set((appointmentIds || []).filter(Boolean))];
  const statusByAppt = {};

  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const { data, error } = await supabase
      .from('wa_hatirlatma_loglari')
      .select('randevu_id, randevu_tarihi, randevu_saati, durum')
      .in('randevu_id', chunk);
    if (error) {
      if (isWaTableMissingError(error)) return emptyMeta(false);
      throw error;
    }
    (data || []).forEach((row) => {
      const key = waApptKey(row.randevu_id, row.randevu_tarihi, row.randevu_saati);
      const current = statusByAppt[key];
      const rank = (s) => {
        const idx = WA_STATUS_PRIORITY.indexOf(s);
        return idx === -1 ? WA_STATUS_PRIORITY.length : idx;
      };
      if (!current || rank(row.durum) < rank(current)) statusByAppt[key] = row.durum;
    });
  }

  return { summary, statusByAppt };
}

/**
 * Eski protez aşama adlarını (baştaki aşama numarasıyla kaydedilmiş) yeni adlara çevirir.
 * Kayıtlar, randevular ve tedavi planlarında yalnızca birebir eşleşen adlar güncellenir; tekrar çalıştırmak zararsızdır.
 */
export async function migrateLegacyProtezStageNames() {
  if (isDoctorRole()) return { total: 0, skipped: true };
  const nameMap = buildLegacyProtezNameMap();
  const result = { kayitlar: 0, randevular: 0, tedavi_planlari: 0 };
  for (const table of Object.keys(result)) {
    const { data, error } = await fetchAllRows(() =>
      supabase.from(table).select('id, islem').like('islem', '% — %').order('id')
    );
    if (error) throw error;
    const idsByNewName = new Map();
    (data || []).forEach((row) => {
      const next = nameMap.get(String(row.islem || '').trim().toLocaleLowerCase('tr-TR'));
      if (!next) return;
      if (!idsByNewName.has(next)) idsByNewName.set(next, []);
      idsByNewName.get(next).push(row.id);
    });
    for (const [islem, ids] of idsByNewName) {
      for (let i = 0; i < ids.length; i += 200) {
        const { error: upErr } = await supabase
          .from(table)
          .update({ islem })
          .in('id', ids.slice(i, i + 200));
        if (upErr) throw upErr;
      }
      result[table] += ids.length;
    }
  }
  result.total = result.kayitlar + result.randevular + result.tedavi_planlari;
  return result;
}
