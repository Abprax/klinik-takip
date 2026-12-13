// Ortak Excel dışa aktarımı: bütün sayfalar aynı okunaklı tablo biçiminde.
// exceljs yalnızca dışa aktarma sırasında yüklenir (ana paketi büyütmesin).

const HEADER_FILL = 'FF0F766E';
const ZEBRA_FILL = 'FFE6F4F1';
const BORDER_COLOR = 'FFCBD5E1';
const MIN_WIDTH = 10;
const MAX_WIDTH = 55;
const LINE_HEIGHT = 15;
const MAX_CELL_CHARS = 32767;

const solid = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const side = { style: 'thin', color: { argb: BORDER_COLOR } };
const BORDER = { top: side, left: side, bottom: side, right: side };

function safeSheetName(name, used) {
  const clean =
    String(name || '')
      .replace(/[\\/?*[\]:]/g, '-')
      .replace(/^'+|'+$/g, '')
      .trim() || 'Sayfa';
  let result = clean.slice(0, 31);
  // Excel sayfa adlarında büyük / küçük harf ayrımı yapmaz
  for (let n = 2; used.has(result.toLowerCase()); n += 1) {
    const suffix = ` (${n})`;
    result = `${clean.slice(0, 31 - suffix.length)}${suffix}`;
  }
  used.add(result.toLowerCase());
  return result;
}

function cellValue(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean' || value instanceof Date) return value;
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  return text.slice(0, MAX_CELL_CHARS);
}

const textLines = (value) => String(value ?? '').split(/\r?\n/);

function addSheet(wb, name, { rows = [], emptyHeaders, currencyColumns = [] }) {
  let data = rows;
  if (!data.length && !emptyHeaders?.length) data = [{ Bilgi: 'Kayıt bulunmuyor' }];
  const headers = data.length ? [...new Set(data.flatMap((row) => Object.keys(row)))] : emptyHeaders;
  const values = data.map((row) => headers.map((h) => cellValue(row[h])));

  const columns = headers.map((header, col) => {
    const filled = values.map((v) => v[col]).filter((v) => v !== null);
    const numeric = filled.length > 0 && filled.every((v) => typeof v === 'number');
    const currency = header.includes('₺') || currencyColumns.includes(header);
    let numFmt;
    // Yıl / numara sütunlarına binlik ayracı konmaz
    if (currency || (numeric && !/(yıl|yil|year|no|id)$/i.test(header))) {
      numFmt = filled.every((v) => typeof v !== 'number' || Number.isInteger(v)) ? '#,##0' : '#,##0.00';
    }
    let longest = header.length;
    filled.forEach((v) => {
      textLines(v).forEach((line) => {
        longest = Math.max(longest, line.length);
      });
    });
    return {
      width: Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, longest + 4)),
      right: numeric || currency,
      numFmt,
    };
  });

  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  columns.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width;
  });

  const headerRow = ws.addRow(headers);
  headerRow.height = 24;
  headerRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.fill = solid(HEADER_FILL);
    cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = BORDER;
  });

  values.forEach((rowValues, index) => {
    const row = ws.addRow(rowValues);
    let lineCount = 1;
    columns.forEach((c, col) => {
      const cell = row.getCell(col + 1);
      cell.fill = solid(index % 2 === 1 ? ZEBRA_FILL : 'FFFFFFFF');
      cell.border = BORDER;
      cell.alignment = { vertical: 'middle', wrapText: true, ...(c.right ? { horizontal: 'right' } : {}) };
      if (c.numFmt && typeof rowValues[col] === 'number') cell.numFmt = c.numFmt;
      const fit = Math.max(1, c.width - 2);
      const lines = textLines(rowValues[col]).reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / fit)), 0);
      lineCount = Math.max(lineCount, lines);
    });
    row.height = Math.min(409, Math.max(18, lineCount * LINE_HEIGHT + 3));
  });

  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
}

/**
 * sheets: [{ name, rows: [{ 'Sütun': değer }], emptyHeaders?: [], currencyColumns?: [] }]
 */
export async function exportWorkbookToExcel({ fileName, sheets }) {
  const mod = await import('exceljs');
  const ExcelJS = mod.default || mod;
  const wb = new ExcelJS.Workbook();
  const used = new Set();
  sheets.forEach((sheet) => addSheet(wb, safeSheetName(sheet.name, used), sheet));

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
