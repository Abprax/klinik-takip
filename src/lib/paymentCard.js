import { formatDateTR, formatTL } from './utils.js';

const FALLBACK_TOPLAM_RE = /\n?<!--TOPLAM:([0-9]+(?:\.[0-9]+)?)-->/g;

/**
 * Kuruş hassasiyetinde yuvarlama yapar (-0 oluşumunu engeller).
 */
export function roundCurrency(val) {
  const num = Math.round((Number(val) || 0) * 100) / 100;
  return num === 0 ? 0 : num;
}

/**
 * Veritabanı satırından toplam tutar ve temizlenmiş açıklamayı ayıklar.
 * Yerel `toplam_tutar` sütunu henüz açılmadıysa `aciklama` içindeki fallback işaretçisinden okur.
 */
export function unpackPaymentRowFields(row = {}) {
  const rawAciklama = String(row?.aciklama || '');
  let fallbackToplam = 0;

  for (const match of rawAciklama.matchAll(FALLBACK_TOPLAM_RE)) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed >= 0) {
      fallbackToplam = roundCurrency(parsed);
    }
  }

  const aciklama = rawAciklama.replace(FALLBACK_TOPLAM_RE, '').trim();
  const nativeToplam = roundCurrency(Math.max(0, Number(row?.toplam_tutar) || 0));
  const toplamTutar = nativeToplam > 0 ? nativeToplam : fallbackToplam;

  return { toplamTutar, aciklama };
}

/**
 * Veritabanında `toplam_tutar` sütunu yoksa açıklamaya gizli TOPLAM işaretçisi ekler.
 */
export function packAciklamaWithFallbackToplam(aciklama, toplamTutar) {
  const base = String(aciklama || '').replace(FALLBACK_TOPLAM_RE, '').trim();
  const num = roundCurrency(Math.max(0, Number(toplamTutar) || 0));
  if (num <= 0) return base;
  const marker = `<!--TOPLAM:${num}-->`;
  return base ? `${base}\n${marker}` : marker;
}

/**
 * Ödeme kartı satırlarını kronolojik olarak eskiden yeniye sıralar.
 */
export function sortPaymentsChronologicalAsc(payments = []) {
  return [...(Array.isArray(payments) ? payments : [])].sort((a, b) => {
    const tCmp = String(a?.tarih || '').localeCompare(String(b?.tarih || ''));
    if (tCmp !== 0) return tCmp;
    const cCmp = String(a?.createdAt || '').localeCompare(String(b?.createdAt || ''));
    if (cCmp !== 0) return cCmp;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
}

/**
 * Ödeme kartı satırlarından kümülatif kalan bakiye ve özet değerleri hesaplar.
 * Kartta en az bir `toplamTutar > 0` varsa kart toplamı esas alınır; aksi halde eski hastalar
 * için işlem kayıtlarının toplam ücreti (`recordsTotalUcret`) başlangıç toplamı olarak kullanılır.
 */
export function computePaymentCardLedger({ payments = [], recordsTotalUcret = 0 } = {}) {
  const sorted = sortPaymentsChronologicalAsc(payments);
  const cardTotal = roundCurrency(
    sorted.reduce((sum, p) => sum + Math.max(0, Number(p?.toplamTutar) || 0), 0)
  );
  const recTotal = roundCurrency(Math.max(0, Number(recordsTotalUcret) || 0));
  const usesRecordsFallback = cardTotal === 0 && recTotal > 0;
  const effectiveTotal = cardTotal > 0 ? cardTotal : recTotal;
  const totalOdenen = roundCurrency(
    sorted.reduce((sum, p) => sum + Math.max(0, Number(p?.tutar) || 0), 0)
  );
  const bakiye = roundCurrency(effectiveTotal - totalOdenen);
  const missingTotalWarning = cardTotal === 0 && recTotal === 0 && totalOdenen > 0;
  const paidRowCount = sorted.filter((p) => (Number(p?.tutar) || 0) > 0).length;

  let running = usesRecordsFallback ? recTotal : 0;
  let seenToplam = false;

  const rows = sorted.map((p) => {
    const rowToplam = roundCurrency(Math.max(0, Number(p?.toplamTutar) || 0));
    const rowOdenen = roundCurrency(Math.max(0, Number(p?.tutar) || 0));
    running = roundCurrency(running + rowToplam - rowOdenen);
    const isExtraTotal = rowToplam > 0 && seenToplam;
    if (rowToplam > 0) seenToplam = true;
    return {
      ...p,
      toplamTutar: rowToplam,
      tutar: rowOdenen,
      runningKalan: running,
      isExtraTotal,
    };
  });

  return {
    rows,
    cardTotal,
    recordsTotalUcret: recTotal,
    effectiveTotal,
    totalOdenen,
    bakiye,
    usesRecordsFallback,
    missingTotalWarning,
    paidRowCount,
  };
}

function formatRemainingText(amount) {
  const num = roundCurrency(amount);
  if (num < 0) return `${formatTL(Math.abs(num))} (Avans)`;
  return formatTL(num);
}

/**
 * Fiziksel klinik ödeme kartı düzeninde güvenli DOM API'si ile yazdırma penceresi açar.
 */
export function printPaymentCardDocument({ hastaAdi = '', protokolNo = '', ledger = null }) {
  const w = window.open('', '_blank', 'width=760,height=640');
  if (!w) return false;

  const doc = w.document;
  doc.open();
  doc.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body></body></html>');
  doc.close();
  doc.title = `Ödeme Kartı - ${hastaAdi || ''}`;

  const safeLedger = ledger || computePaymentCardLedger();

  const style = doc.createElement('style');
  style.textContent = `
    @page { size: A5; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 16px;
      font-size: 13px;
    }
    .card {
      border: 2px solid #334155;
      background: #fff;
    }
    .card-head {
      padding: 12px 14px 10px;
      border-bottom: 1.5px solid #334155;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .field-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .field-label {
      min-width: 92px;
      font-weight: 600;
      color: #1e293b;
      font-size: 13px;
    }
    .field-val {
      flex: 1;
      border-bottom: 1.5px dotted #475569;
      padding: 0 4px 2px;
      font-weight: 700;
      font-size: 14px;
      min-height: 20px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    th, td {
      border-top: 1px solid #475569;
      border-right: 1px solid #475569;
      padding: 6px 8px;
      height: 28px;
      font-size: 12.5px;
      font-variant-numeric: tabular-nums;
    }
    th:last-child, td:last-child {
      border-right: none;
    }
    thead th {
      border-top: none;
      background: #f8fafc;
      font-weight: 700;
      text-align: center;
      color: #0f172a;
    }
    tbody td.date-cell {
      text-align: center;
      font-weight: 600;
    }
    tbody td.num-cell {
      text-align: right;
      font-weight: 600;
    }
    tbody tr.info-row td {
      color: #475569;
      font-style: italic;
      background: #f8fafc;
    }
    .summary-bar {
      margin-top: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: #334155;
      padding: 6px 10px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
    }
  `;
  doc.head.appendChild(style);

  const card = doc.createElement('div');
  card.className = 'card';

  const head = doc.createElement('div');
  head.className = 'card-head';

  const makeFieldRow = (labelText, valueText) => {
    const row = doc.createElement('div');
    row.className = 'field-row';
    const label = doc.createElement('span');
    label.className = 'field-label';
    label.textContent = labelText;
    const val = doc.createElement('span');
    val.className = 'field-val';
    val.textContent = valueText || '';
    row.append(label, val);
    return row;
  };

  head.append(
    makeFieldRow('Adı Soyadı :', hastaAdi),
    makeFieldRow('Protokol No :', protokolNo)
  );

  const table = doc.createElement('table');
  const thead = doc.createElement('thead');
  const headTr = doc.createElement('tr');
  ['Tarih', 'Toplam', 'Ödenen', 'Kalan'].forEach((col) => {
    const th = doc.createElement('th');
    th.textContent = col;
    headTr.appendChild(th);
  });
  thead.appendChild(headTr);

  const tbody = doc.createElement('tbody');

  const appendTableRow = (cells, className = '') => {
    const tr = doc.createElement('tr');
    if (className) tr.className = className;
    cells.forEach((txt, idx) => {
      const td = doc.createElement('td');
      td.className = idx === 0 ? 'date-cell' : 'num-cell';
      td.textContent = txt;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  };

  let renderedRows = 0;

  if (safeLedger.usesRecordsFallback && safeLedger.recordsTotalUcret > 0) {
    appendTableRow(
      [
        'İşlemler Toplamı',
        formatTL(safeLedger.recordsTotalUcret),
        '',
        formatTL(safeLedger.recordsTotalUcret),
      ],
      'info-row'
    );
    renderedRows += 1;
  }

  (safeLedger.rows || []).forEach((row) => {
    appendTableRow([
      formatDateTR(row.tarih) || row.tarih || '',
      row.toplamTutar > 0 ? formatTL(row.toplamTutar) : '',
      row.tutar > 0 ? formatTL(row.tutar) : '',
      formatRemainingText(row.runningKalan),
    ]);
    renderedRows += 1;
  });

  const emptyRows = Math.max(4, 8 - renderedRows);
  for (let i = 0; i < emptyRows; i += 1) {
    appendTableRow(['', '', '', '']);
  }

  table.append(thead, tbody);
  card.append(head, table);

  const summaryBar = doc.createElement('div');
  summaryBar.className = 'summary-bar';
  const summaryText = doc.createElement('span');
  summaryText.textContent = `Toplam: ${formatTL(safeLedger.effectiveTotal)} · Ödenen: ${formatTL(safeLedger.totalOdenen)} · Kalan: ${formatRemainingText(safeLedger.bakiye)}`;
  summaryBar.appendChild(summaryText);

  doc.body.append(card, summaryBar);
  w.focus();
  w.print();
  return true;
}
