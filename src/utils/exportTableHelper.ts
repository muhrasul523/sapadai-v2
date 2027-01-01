import * as XLSX from 'xlsx';

function escapeHtmlCell(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFilename(name: string, ext: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');
  const base = cleaned.endsWith(ext) ? cleaned : `${cleaned}${ext}`;
  return base || `SAPADAI_Export${ext}`;
}

/**
 * Ekspor tabel ke file Microsoft Excel (.xlsx) dengan lebar kolom otomatis
 * agar data langsung rapi saat dibuka di Excel / Google Sheets.
 */
export function exportRowsToExcel(params: {
  filename: string;
  sheetName?: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
}): void {
  const { filename, sheetName = 'Data', headers, rows } = params;
  const aoa: (string | number)[][] = [
    headers,
    ...rows.map((r) =>
      r.map((cell) => {
        if (typeof cell === 'number' && Number.isFinite(cell)) return cell;
        if (typeof cell === 'boolean') return cell ? 'Ya' : 'Tidak';
        return cell == null ? '' : String(cell);
      })
    ),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Hitung lebar kolom otomatis (dibatasi 10..48 karakter agar enak dibaca)
  ws['!cols'] = headers.map((h, colIdx) => {
    let maxLen = h.length;
    const sampleLimit = Math.min(aoa.length, 250);
    for (let r = 1; r < sampleLimit; r++) {
      const val = String(aoa[r]?.[colIdx] ?? '');
      const firstLineLen = val.split(/\r?\n/)[0]?.length || 0;
      if (firstLineLen > maxLen) maxLen = firstLineLen;
    }
    return { wch: Math.max(10, Math.min(48, maxLen + 3)) };
  });

  const safeSheet = sheetName.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Data';
  XLSX.utils.book_append_sheet(wb, ws, safeSheet);
  XLSX.writeFile(wb, sanitizeFilename(filename, '.xlsx'));
}

/**
 * Ekspor tabel ke PDF siap cetak (landscape/portrait) lewat iframe tersembunyi
 * (tanpa window.open agar 100% kompatibel dengan iframe & mobile browser).
 */
export function exportRowsToPdf(params: {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
  orientation?: 'landscape' | 'portrait';
  columnWidths?: string[];
  summaryBadges?: { label: string; value: string }[];
}): void {
  if (typeof document === 'undefined') return;
  const {
    title,
    subtitle = '',
    headers,
    rows,
    orientation = 'landscape',
    columnWidths = [],
    summaryBadges = [],
  } = params;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const ths = headers
    .map((h, idx) => {
      const w = columnWidths[idx] ? `width:${columnWidths[idx]};` : '';
      return `<th style="${w}">${escapeHtmlCell(h)}</th>`;
    })
    .join('');

  const trs = rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell) => `<td>${escapeHtmlCell(cell).replace(/\n/g, '<br/>')}</td>`)
          .join('')}</tr>`
    )
    .join('');

  const badgesHtml =
    summaryBadges.length > 0
      ? `<div class="badges">${summaryBadges
          .map(
            (b) =>
              `<div class="badge"><span class="badge-lbl">${escapeHtmlCell(b.label)}</span><strong>${escapeHtmlCell(b.value)}</strong></div>`
          )
          .join('')}</div>`
      : '';

  const printedAt = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtmlCell(title)}</title>
  <style>
    @page { size: A4 ${orientation}; margin: 11mm 10mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 0;
      font-size: 9.5px;
      line-height: 1.42;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header {
      border-bottom: 2px solid #0f766e;
      padding-bottom: 8px;
      margin-bottom: 10px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
    }
    .header h1 {
      margin: 0;
      font-size: 15px;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.01em;
    }
    .header .sub {
      margin: 3px 0 0;
      font-size: 10px;
      color: #475569;
    }
    .header .meta {
      text-align: right;
      font-size: 9px;
      color: #64748b;
      white-space: nowrap;
    }
    .badges {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 10px;
    }
    .badge {
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 9px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .badge-lbl { color: #64748b; }
    .badge strong { color: #0f172a; font-weight: 700; }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: auto;
    }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th {
      background: #0f766e;
      color: #ffffff;
      font-weight: 700;
      text-align: left;
      padding: 6px 6px;
      border: 1px solid #0d9488;
      font-size: 9px;
      vertical-align: middle;
    }
    td {
      padding: 5px 6px;
      border: 1px solid #cbd5e1;
      vertical-align: top;
      word-break: break-word;
      font-size: 8.8px;
    }
    tbody tr:nth-child(even) td {
      background: #f8fafc;
    }
    .footer-note {
      margin-top: 10px;
      font-size: 8.5px;
      color: #64748b;
      text-align: right;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtmlCell(title)}</h1>
      ${subtitle ? `<p class="sub">${escapeHtmlCell(subtitle)}</p>` : ''}
    </div>
    <div class="meta">
      Total: <strong>${rows.length}</strong> data<br/>
      Dicetak: ${escapeHtmlCell(printedAt)}
    </div>
  </div>
  ${badgesHtml}
  <table>
    <thead><tr>${ths}</tr></thead>
    <tbody>${trs}</tbody>
  </table>
  <div class="footer-note">SAPADAI · Sistem Aplikasi Penataan &amp; Pelaporan Dai Wahdah Islamiyah</div>
</body>
</html>`;

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 1200);
  }, 260);
}
