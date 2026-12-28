// Filmi cihaza kaydetme / panoya kopyalama. Yalnızca okur: depolamaya yeni dosya yazmaz.

const TURLER = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

function uzanti(film) {
  const ext = String(film?.storagePath || '').split('.').pop().toLowerCase();
  return TURLER[ext] ? ext : 'jpg';
}

export function filmDosyaAdi(film) {
  const ad = [film?.hasta, film?.filmTuru, film?.filmTarihi]
    .map((p) => String(p || '').replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' - ');
  return `${ad || 'Film'}.${uzanti(film)}`;
}

async function filmBlobGetir(urlGetir) {
  const url = await urlGetir();
  if (!url) throw new Error('Film dosyasına ulaşılamadı.');
  const res = await fetch(url);
  if (!res.ok) throw new Error('Film indirilemedi.');
  return res.blob();
}

// Pano yalnızca PNG kabul eder
async function pngYap(blob) {
  if (blob.type === 'image/png') return blob;
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext('2d').drawImage(bmp, 0, 0);
  bmp.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Film dönüştürülemedi.'))), 'image/png');
  });
}

export async function filmiKopyala(urlGetir) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    throw new Error('Bu tarayıcı görsel kopyalamayı desteklemiyor.');
  }
  // Promise olarak verilir: indirme sürerken tıklama izni düşmesin
  const png = filmBlobGetir(urlGetir).then(pngYap);
  png.catch(() => {});
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
}

function indir(blob, ad) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = ad;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Kaydedildiyse true, kullanıcı vazgeçtiyse false döner
export async function filmiKaydet(urlGetir, film) {
  const ad = filmDosyaAdi(film);
  const ext = uzanti(film);
  const indirme = filmBlobGetir(urlGetir);
  indirme.catch(() => {});

  let hedef = null;
  if (window.showSaveFilePicker) {
    try {
      hedef = await window.showSaveFilePicker({
        suggestedName: ad,
        types: [{ description: 'Görsel', accept: { [TURLER[ext]]: [`.${ext}`] } }],
      });
    } catch (err) {
      if (err?.name === 'AbortError') return false;
      // Pencere açılamadıysa normal indirmeye düş
    }
  }

  const blob = await indirme;
  if (!hedef) {
    indir(blob, ad);
    return true;
  }
  const yazici = await hedef.createWritable();
  await yazici.write(blob);
  await yazici.close();
  return true;
}
