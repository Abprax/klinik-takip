// Yeni sürüm yayınlanınca açık kalan eski sayfa, artık var olmayan bir parçayı isteyebilir. Sayfa kendiliğinden
// yenilenir. Yayın geçişinde ilk yenileme yine eski sayfayı getirebildiği için artan beklemeyle birkaç kez denenir;
// sonsuz döngü olmasın diye sınırı aşınca hata ekranı gösterilir.
const KEY = 'klinik_takip_chunk_reload';
const BEKLEMELER = [0, 3000, 8000];
const SIFIRLAMA_MS = 60000;

/** Sıradaki yenilemeden önce beklenecek süre (ms); deneme hakkı bittiyse null. */
export function sonrakiYenileme(storage, simdi = Date.now()) {
  let onceki = null;
  try {
    onceki = JSON.parse(storage.getItem(KEY));
  } catch {
    // bozuk değer: baştan başla
  }
  const deneme = onceki && simdi - onceki.zaman < SIFIRLAMA_MS ? onceki.deneme : 0;
  if (deneme >= BEKLEMELER.length) return null;
  storage.setItem(KEY, JSON.stringify({ deneme: deneme + 1, zaman: simdi }));
  return BEKLEMELER[deneme];
}

let yenileniyor = false;
export const surumYenileniyor = () => yenileniyor;

export function surumYenilemeyiBaslat() {
  window.addEventListener('vite:preloadError', (event) => {
    if (yenileniyor) {
      event.preventDefault();
      return;
    }
    const bekle = sonrakiYenileme(sessionStorage);
    if (bekle === null) return;
    event.preventDefault();
    yenileniyor = true;
    setTimeout(() => window.location.reload(), bekle);
  });
}
