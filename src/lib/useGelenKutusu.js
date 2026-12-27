import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getBekleyenMesajlar, mesajlariIsaretle } from './api';
import { mesajGruplari, yeniMesajBildirimi } from './gelenKutusu';
import { supabase } from './supabase';

const BOS = { tabloVar: null, mesajlar: [], hata: false };
const TOPLAMA_MS = 1000;
const SES_ARALIGI_MS = 5000;

/**
 * Bekleyen WhatsApp mesajları; canlı güncellenir. Doktor hesabında yalnızca sorumlusu olduğu hastalar.
 * surum: mesajlar her değiştiğinde artar (geçmişi ayrıca okuyan ekranlar yenilensin diye).
 */
export function useGelenKutusu({ userId, role, showToast, sesCal }) {
  const [durum, setDurum] = useState(BOS);
  const [surum, setSurum] = useState(0);
  const istekRef = useRef(0);
  const rol = role?.rol;
  const doktorId = role?.doktorId || '';
  const etkin = Boolean(userId) && (rol === 'yonetici' || rol === 'doktor');

  const yenile = useCallback(async () => {
    if (!etkin) return [];
    const istek = ++istekRef.current;
    try {
      const { tabloVar, mesajlar } = await getBekleyenMesajlar();
      const benim = rol === 'doktor' ? mesajlar.filter((m) => m.doktorId && m.doktorId === doktorId) : mesajlar;
      if (istek === istekRef.current) {
        setDurum({ tabloVar, mesajlar: benim, hata: false });
        setSurum((n) => n + 1);
      }
      return benim;
    } catch {
      if (istek === istekRef.current) setDurum((d) => ({ ...d, hata: true }));
      return [];
    }
  }, [etkin, rol, doktorId]);

  useEffect(() => {
    istekRef.current += 1; // önceki hesabın yanıtı gelirse yok sayılsın
    setDurum(BOS);
    yenile();
  }, [userId, yenile]);

  const { tabloVar } = durum;
  useEffect(() => {
    if (!etkin || !tabloVar) return undefined;
    const yeniler = new Set();
    let zamanlayici = null;
    let sonSes = 0;
    const topla = () => {
      clearTimeout(zamanlayici);
      zamanlayici = setTimeout(async () => {
        const liste = await yenile();
        const gelen = liste.filter((m) => yeniler.has(m.id));
        yeniler.clear();
        if (gelen.length === 0) return;
        showToast(yeniMesajBildirimi(gelen));
        if (Date.now() - sonSes > SES_ARALIGI_MS) {
          sonSes = Date.now();
          sesCal();
        }
      }, TOPLAMA_MS);
    };
    const kanal = supabase
      .channel(`klinik-gelen-mesajlar-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_gelen_mesajlar' }, (payload) => {
        if (payload.eventType === 'INSERT') yeniler.add(payload.new.id);
        topla();
      })
      // Bağlantı kopup geri gelince arada kaçan mesajlar da alınır
      .subscribe((s) => s === 'SUBSCRIBED' && topla());
    return () => {
      clearTimeout(zamanlayici);
      supabase.removeChannel(kanal);
    };
  }, [etkin, tabloVar, userId, yenile, showToast, sesCal]);

  /** Gruptaki mesajları işaretler; başarılıysa true. */
  const isaretle = useCallback(
    async (grup, ilgilenildi) => {
      const idler = grup.mesajlar.map((m) => m.id);
      const yaz = async (deger) => {
        try {
          await mesajlariIsaretle(idler, deger);
        } catch {
          showToast('Mesaj durumu güncellenemedi. Lütfen tekrar deneyin.', 'error');
          return false;
        }
        await yenile();
        return true;
      };
      const geriAlindi = () => showToast(`${grup.hasta} mesajları tekrar bekleyenlere alındı.`);
      if (!(await yaz(ilgilenildi))) return false;
      if (ilgilenildi) {
        showToast(`${grup.hasta} ilgilenildi olarak işaretlendi.`, 'success', {
          etiket: 'Geri Al',
          onClick: async () => (await yaz(false)) && geriAlindi(),
        });
      } else geriAlindi();
      return true;
    },
    [yenile, showToast]
  );

  const gruplar = useMemo(() => mesajGruplari(durum.mesajlar), [durum.mesajlar]);
  return useMemo(
    () => ({ tabloVar, hata: durum.hata, gruplar, surum, yenile, isaretle }),
    [tabloVar, durum.hata, gruplar, surum, yenile, isaretle]
  );
}
