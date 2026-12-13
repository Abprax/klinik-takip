// Protez zaman çizelgesi olayı → aşama simgesi (ProtezAsamaIkon tip adı); eşleşme yoksa ''.
// Lab, cerrahi ve planlı satırlar kendi simgelerini korur.
// Yalnız e.label'a bakılır: e.islem'deki "2. Ölçü" gibi numaralar aşama sıra numarasıdır, ölçü numarası değil.
export function protezAsamaTipi(e, aile = '') {
  if (e.teslimAdimi) return 'delivery';
  if (e.tur !== 'klinik' && e.tur !== 'sonrasi') return '';
  const s = String(e.label || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[’‘´`]/g, "'");
  const var_ = (...kelimeler) => kelimeler.some((k) => s.includes(k));
  const implant = aile === 'implant';

  if (var_('iyileşme başlığı', 'gingiva former', 'healing')) return 'healing';
  // "Teslim Edilmedi" işaretli adıma teslim simgesi verilmez; aşamasına göre simgelenir
  if (var_('teslim') && String(e.teslimDurumu || '').toLocaleLowerCase('tr-TR') !== 'teslim edilmedi') return 'delivery';
  if (var_('vuruk', 'aşındırma', 'rahatlatma', 'kontrol')) return 'sore';
  if (var_('iskelet', 'kroşe')) return 'rpd_frame';
  if (var_('zirkon') && (var_('altyapı', 'alt yapı', 'core') || (var_('prova') && !var_('monolitik')))) {
    return 'zirkon_core';
  }
  if (var_('metal prova', 'metal altyapı', 'döküm prova')) return 'metal_tryin';
  if (var_('dentin') || var_('monolitik zirkon prova')) {
    const mat = var_("glaze'siz", 'glazesiz');
    return !mat && var_("glaze'li", 'glazeli', 'cila', 'parlak') ? 'dentin_glaze' : 'dentin_matte';
  }
  if (var_('dikey boyut', 'kapanış', 'mum duvar', 'sentrik')) return 'vdo';
  if (var_('dişli prova', 'diş dizimi')) return 'teeth_tryin';
  if (var_('ölçü postu', 'transfer post', 'kapalı kaşık', 'açık kaşık') || (implant && var_('1. ölçü', 'birinci ölçü'))) {
    return 'post_imp';
  }
  if (var_('abutment ölçüsü') || (var_('abutment') && var_('ölçü')) || (implant && var_('2. ölçü', 'ikinci ölçü'))) {
    return 'abut_imp';
  }
  if (
    var_('kişisel kaşık', 'bireysel kaşık', 'fonksiyonel ölçü') ||
    (aile === 'hareketli' && var_('2. ölçü', 'ikinci ölçü'))
  ) {
    return 'custom_tray';
  }
  if (var_('metal kaşık', 'aljinat', 'ölçü')) return 'metal_tray';
  return '';
}
