import { formatNumberId, formatRupiah } from './formatters';

export interface RekapTerminBreakdownItem {
  terminLabel: string;
  daiCount: number;
  totalKafalahDpp: number;
  totalKafalahBruto: number;
  disalurkan: number;
  sisa: number;
}

export interface RekapKelompokComparisonRow {
  id: string;
  namaKelompok: string;
  pjNama?: string;
  totalDai: number;
  daiAktif: number;
  daiPunyaTermin: number;
  daiDikafalahiBulanIni: number;
  totalKafalahDpp: number;
  lunasCount: number;
  sebagianCount: number;
  belumSamaSekaliCount: number;
  totalDisalurkan: number;
  totalBelumDisalurkan: number;
}

export interface MonthlyRekapPngPayload {
  appName: string;
  monthYm: string;
  monthLabel: string;
  genderLabel: string;
  kelompokLabel: string;
  entityLabel: string; // "Dai" / "Daiyah" / "Dai & Daiyah"
  // Bagian 1: Data Dai
  totalDai: number;
  daiAktif: number;
  daiPunyaTermin: number;
  // Bagian 2: Dai Dikafalahi
  daiDikafalahiBulanIni: number;
  totalKafalahDpp: number;
  totalKafalahBruto: number;
  totalTanggunganDaerah: number;
  showTerminBreakdown: boolean;
  terminRows: RekapTerminBreakdownItem[];
  // Bagian 3: Penyaluran Kafalah
  lunasCount: number;
  sebagianCount: number;
  belumSamaSekaliCount: number;
  totalDisalurkan: number;
  totalBelumDisalurkan: number;
  // Opsional: Perbandingan Seluruh Kelompok
  includeKelompokComparison: boolean;
  kelompokRows: RekapKelompokComparisonRow[];
  kelompokGrandTotal?: Omit<RekapKelompokComparisonRow, 'id' | 'namaKelompok' | 'pjNama'>;
}

export interface MultiMonthRekapItem {
  ym: string;
  label: string;
  shortLabel: string;
  daiPunyaTermin: number;
  daiDikafalahi: number;
  totalKafalahDpp: number;
  totalKafalahBruto: number;
  totalDisalurkan: number;
  totalBelumDisalurkan: number;
  lunasCount: number;
  sebagianCount: number;
  belumSamaSekaliCount: number;
}

export interface MultiMonthComparisonPngPayload {
  appName: string;
  fromYm: string;
  toYm: string;
  fromLabel: string;
  toLabel: string;
  genderLabel: string;
  kelompokLabel: string;
  entityLabel: string;
  rows: MultiMonthRekapItem[];
}

const FONT_FAMILY = '"Montserrat", "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 1
) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

function formatCompactRp(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  if (abs >= 1_000) {
    return `${Math.round(value / 1_000)} Rb`;
  }
  return String(Math.round(value));
}

function formatPct(num: number, denom: number): string {
  if (denom <= 0) return '0%';
  const pct = (num / denom) * 100;
  return `${pct.toFixed(pct >= 100 || pct === 0 ? 0 : 1).replace('.', ',')}%`;
}

function formatPrintTimestamp(): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

function sanitizeFileSlug(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'Semua';
}

function triggerCanvasDownload(canvas: HTMLCanvasElement, filename: string) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png', 1.0);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function drawHeaderBanner(
  ctx: CanvasRenderingContext2D,
  width: number,
  pad: number,
  appName: string,
  title: string,
  subtitle: string,
  badges: string[]
): number {
  const bannerH = 128;
  const grad = ctx.createLinearGradient(pad, pad, width - pad, pad + bannerH);
  grad.addColorStop(0, '#014d43');
  grad.addColorStop(0.65, '#016a5c');
  grad.addColorStop(1, '#0d8a7b');

  roundRectPath(ctx, pad, pad, width - pad * 2, bannerH, 18);
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle top-right decorative circle accent
  ctx.save();
  roundRectPath(ctx, pad, pad, width - pad * 2, bannerH, 18);
  ctx.clip();
  ctx.beginPath();
  ctx.arc(width - pad - 45, pad + 24, 96, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(width - pad - 110, pad + 115, 72, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(217, 164, 4, 0.14)';
  ctx.fill();
  ctx.restore();

  // Brand tag
  ctx.font = `700 12px ${FONT_FAMILY}`;
  ctx.fillStyle = '#fde68a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(appName.toUpperCase(), pad + 26, pad + 20);

  // Main Title
  ctx.font = `800 24px ${FONT_FAMILY}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(title, pad + 26, pad + 40);

  // Subtitle
  ctx.font = `500 13px ${FONT_FAMILY}`;
  ctx.fillStyle = '#d1fae5';
  ctx.fillText(subtitle, pad + 26, pad + 72);

  // Filter badges on bottom of banner
  let bx = pad + 26;
  const by = pad + 94;
  ctx.font = `600 11px ${FONT_FAMILY}`;
  badges.forEach((b) => {
    const tw = ctx.measureText(b).width;
    const bw = tw + 20;
    drawRoundedBox(ctx, bx, by, bw, 22, 6, 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0.28)');
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(b, bx + 10, by + 11);
    bx += bw + 8;
  });

  return pad + bannerH + 20;
}

function drawSectionHeading(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  numberLabel: string,
  title: string,
  accentColor: string
): number {
  drawRoundedBox(ctx, x, y, 24, 24, 7, accentColor);
  ctx.font = `800 12px ${FONT_FAMILY}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numberLabel, x + 12, y + 12.5);

  ctx.font = `800 15px ${FONT_FAMILY}`;
  ctx.fillStyle = '#0f2523';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, x + 34, y + 12.5);

  return y + 34;
}

function drawKpiBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    label: string;
    value: string;
    subtext?: string;
    accentColor: string;
    bgTint?: string;
  }
) {
  drawRoundedBox(ctx, x, y, w, h, 14, opts.bgTint || '#ffffff', '#dbe7e4', 1);
  // Left accent bar
  drawRoundedBox(ctx, x + 12, y + 14, 4, h - 28, 2, opts.accentColor);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 11px ${FONT_FAMILY}`;
  ctx.fillStyle = '#4b6864';
  ctx.fillText(truncateText(ctx, opts.label.toUpperCase(), w - 34), x + 26, y + 14);

  ctx.font = `800 24px ${FONT_FAMILY}`;
  ctx.fillStyle = '#0f2523';
  ctx.fillText(truncateText(ctx, opts.value, w - 34), x + 26, y + 34);

  if (opts.subtext) {
    ctx.font = `500 11.5px ${FONT_FAMILY}`;
    ctx.fillStyle = '#5a7874';
    ctx.fillText(truncateText(ctx, opts.subtext, w - 34), x + 26, y + 66);
  }
}

export function exportMonthlyRekapPng(payload: MonthlyRekapPngPayload): void {
  const W = 1280;
  const PAD = 32;
  const CONTENT_W = W - PAD * 2;
  const SCALE = 2;

  const hasTerminTable = payload.showTerminBreakdown && payload.terminRows.length > 0;
  const hasKelompokTable = payload.includeKelompokComparison && payload.kelompokRows.length > 0;

  // Measure dynamic height before creating canvas
  let totalH = PAD + 128 + 20; // banner
  totalH += 34 + 98 + 22; // Bagian 1: Data Dai
  totalH += 34 + 104 + 16; // Bagian 2: Dai Dikafalahi cards
  if (hasTerminTable) {
    totalH += 42 + payload.terminRows.length * 34 + 38 + 18;
  } else {
    totalH += 8;
  }
  totalH += 34 + 132 + 54 + 22; // Bagian 3: Penyaluran Kafalah + progress bar
  if (hasKelompokTable) {
    totalH += 34 + 44 + payload.kelompokRows.length * 36 + 40 + 22;
  }
  totalH += 44 + PAD; // footer

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = Math.ceil(totalH) * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#f3f7f6';
  ctx.fillRect(0, 0, W, totalH);

  // Header Banner
  let y = drawHeaderBanner(
    ctx,
    W,
    PAD,
    payload.appName || 'SAPADAI',
    `REKAP BULANAN — ${payload.monthLabel.toUpperCase()}`,
    `Ringkasan Data ${payload.entityLabel}, Tagihan Kafalah, dan Status Penyaluran Bulanan`,
    [
      `Periode: ${payload.monthLabel}`,
      `Kategori: ${payload.genderLabel}`,
      `Kelompok: ${payload.kelompokLabel}`,
    ]
  );

  // =========================================================================
  // BAGIAN 1: DATA DAI
  // =========================================================================
  y = drawSectionHeading(ctx, PAD, y, '1', `Data ${payload.entityLabel}`, '#016a5c');
  const col3W = (CONTENT_W - 28) / 3;
  drawKpiBox(ctx, PAD, y, col3W, 94, {
    label: `Jumlah ${payload.entityLabel}`,
    value: `${formatNumberId(payload.totalDai)} Orang`,
    subtext: `Total terdaftar pada cakupan filter`,
    accentColor: '#016a5c',
  });
  drawKpiBox(ctx, PAD + col3W + 14, y, col3W, 94, {
    label: `Jumlah ${payload.entityLabel} Aktif`,
    value: `${formatNumberId(payload.daiAktif)} Orang`,
    subtext: `${formatPct(payload.daiAktif, payload.totalDai)} aktif · ${formatNumberId(Math.max(0, payload.totalDai - payload.daiAktif))} nonaktif`,
    accentColor: '#059669',
  });
  drawKpiBox(ctx, PAD + (col3W + 14) * 2, y, col3W, 94, {
    label: `${payload.entityLabel} Dikafalahi (Memiliki Termin)`,
    value: `${formatNumberId(payload.daiPunyaTermin)} Orang`,
    subtext: `${formatPct(payload.daiPunyaTermin, payload.daiAktif)} dari ${formatNumberId(payload.daiAktif)} ${payload.entityLabel.toLowerCase()} aktif bertermin`,
    accentColor: '#0284c7',
  });
  y += 94 + 24;

  // =========================================================================
  // BAGIAN 2: DAI DIKAFALAHI (SESUAI BULAN DIPILIH)
  // =========================================================================
  y = drawSectionHeading(
    ctx,
    PAD,
    y,
    '2',
    `${payload.entityLabel} Dikafalahi (${payload.monthLabel})`,
    '#0284c7'
  );
  const col2W = (CONTENT_W - 14) / 2;
  drawKpiBox(ctx, PAD, y, col2W, 100, {
    label: `Memiliki Termin & Ada Nominal (${payload.monthLabel})`,
    value: `${formatNumberId(payload.daiDikafalahiBulanIni)} Orang`,
    subtext: `Dari ${formatNumberId(payload.daiPunyaTermin)} ${payload.entityLabel.toLowerCase()} yang memiliki termin`,
    accentColor: '#0284c7',
    bgTint: '#ffffff',
  });
  drawKpiBox(ctx, PAD + col2W + 14, y, col2W, 100, {
    label: `Total Nominal Kafalah (Beban Lajnah DPP)`,
    value: formatRupiah(payload.totalKafalahDpp),
    subtext:
      payload.totalTanggunganDaerah > 0
        ? `Total Kafalah Bruto ${formatRupiah(payload.totalKafalahBruto)} · Tangg. DPW/DPD ${formatRupiah(payload.totalTanggunganDaerah)}`
        : `Total keseluruhan kafalah yang ditanggung Lajnah Dai`,
    accentColor: '#016a5c',
    bgTint: '#ffffff',
  });
  y += 100 + 14;

  // Rincian per Termin (jika diaktifkan)
  if (hasTerminTable) {
    const tblH = 38 + payload.terminRows.length * 34 + 38;
    drawRoundedBox(ctx, PAD, y, CONTENT_W, tblH, 14, '#ffffff', '#dbe7e4');

    // Table header
    drawRoundedBox(ctx, PAD, y, CONTENT_W, 38, 14, '#ebf3f1');
    ctx.fillStyle = '#ebf3f1';
    ctx.fillRect(PAD, y + 20, CONTENT_W, 18);

    const cols = [
      { label: 'TERMIN PENCAIRAN', x: PAD + 18, align: 'left' as CanvasTextAlign },
      { label: 'JML DAI', x: PAD + 480, align: 'right' as CanvasTextAlign },
      { label: 'TOTAL KAFALAH (DPP)', x: PAD + 740, align: 'right' as CanvasTextAlign },
      { label: 'SUDAH DISALURKAN', x: PAD + 980, align: 'right' as CanvasTextAlign },
      { label: 'BELUM DISALURKAN', x: PAD + CONTENT_W - 18, align: 'right' as CanvasTextAlign },
    ];

    ctx.font = `700 10.5px ${FONT_FAMILY}`;
    ctx.fillStyle = '#375753';
    ctx.textBaseline = 'middle';
    cols.forEach((c) => {
      ctx.textAlign = c.align;
      ctx.fillText(c.label, c.x, y + 19);
    });

    let ry = y + 38;
    payload.terminRows.forEach((row, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fbfa';
        ctx.fillRect(PAD + 1, ry, CONTENT_W - 2, 34);
      }
      ctx.strokeStyle = '#edf3f1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD, ry);
      ctx.lineTo(PAD + CONTENT_W, ry);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      ctx.font = `700 12px ${FONT_FAMILY}`;
      ctx.fillStyle = '#0f2523';
      ctx.textAlign = 'left';
      ctx.fillText(truncateText(ctx, row.terminLabel, 340), PAD + 18, ry + 17);

      ctx.font = `700 12px ${FONT_FAMILY}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#375753';
      ctx.fillText(`${formatNumberId(row.daiCount)}`, PAD + 480, ry + 17);

      ctx.fillStyle = '#0f2523';
      ctx.fillText(formatRupiah(row.totalKafalahDpp), PAD + 740, ry + 17);

      ctx.fillStyle = '#059669';
      ctx.fillText(formatRupiah(row.disalurkan), PAD + 980, ry + 17);

      ctx.fillStyle = row.sisa > 0 ? '#b45309' : '#059669';
      ctx.fillText(formatRupiah(row.sisa), PAD + CONTENT_W - 18, ry + 17);

      ry += 34;
    });

    // Total Row
    ctx.fillStyle = '#e6f4f1';
    ctx.fillRect(PAD + 1, ry, CONTENT_W - 2, 37);
    ctx.strokeStyle = '#016a5c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD, ry);
    ctx.lineTo(PAD + CONTENT_W, ry);
    ctx.stroke();

    const sumDai = payload.terminRows.reduce((s, r) => s + r.daiCount, 0);
    const sumKaf = payload.terminRows.reduce((s, r) => s + r.totalKafalahDpp, 0);
    const sumDis = payload.terminRows.reduce((s, r) => s + r.disalurkan, 0);
    const sumSis = payload.terminRows.reduce((s, r) => s + r.sisa, 0);

    ctx.font = `800 12.5px ${FONT_FAMILY}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#014d43';
    ctx.fillText('TOTAL SELURUH TERMIN', PAD + 18, ry + 19);

    ctx.textAlign = 'right';
    ctx.fillText(`${formatNumberId(sumDai)}`, PAD + 480, ry + 19);
    ctx.fillText(formatRupiah(sumKaf), PAD + 740, ry + 19);
    ctx.fillStyle = '#047857';
    ctx.fillText(formatRupiah(sumDis), PAD + 980, ry + 19);
    ctx.fillStyle = sumSis > 0 ? '#b45309' : '#047857';
    ctx.fillText(formatRupiah(sumSis), PAD + CONTENT_W - 18, ry + 19);

    y += tblH + 20;
  } else {
    y += 10;
  }

  // =========================================================================
  // BAGIAN 3: PENYALURAN KAFALAH DAI
  // =========================================================================
  y = drawSectionHeading(
    ctx,
    PAD,
    y,
    '3',
    `Penyaluran Kafalah ${payload.entityLabel} (${payload.monthLabel})`,
    '#059669'
  );

  const col4W = (CONTENT_W - 42) / 4;
  const sudahTotalCount = payload.lunasCount + payload.sebagianCount;
  const belumTotalCount = payload.belumSamaSekaliCount;

  // Box 1: Sudah Disalurkan (Lunas & Sebagian dipisah)
  const drawSplitCountBox = (
    bx: number,
    by: number,
    bw: number,
    bh: number,
    title: string,
    totalVal: number,
    accent: string,
    leftLabel: string,
    leftVal: number,
    leftColor: string,
    rightLabel: string,
    rightVal: number,
    rightColor: string
  ) => {
    drawRoundedBox(ctx, bx, by, bw, bh, 14, '#ffffff', '#dbe7e4');
    drawRoundedBox(ctx, bx + 12, by + 14, 4, 44, 2, accent);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 10.5px ${FONT_FAMILY}`;
    ctx.fillStyle = '#4b6864';
    ctx.fillText(truncateText(ctx, title.toUpperCase(), bw - 34), bx + 24, by + 13);

    ctx.font = `800 22px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0f2523';
    ctx.fillText(`${formatNumberId(totalVal)} Orang`, bx + 24, by + 31);

    // Split sub-boxes
    const subY = by + 68;
    const subW = (bw - 32) / 2;
    drawRoundedBox(ctx, bx + 12, subY, subW, 48, 9, '#f8fafc', '#e2e8f0');
    ctx.font = `600 10px ${FONT_FAMILY}`;
    ctx.fillStyle = '#5a7874';
    ctx.fillText(truncateText(ctx, leftLabel, subW - 14), bx + 20, subY + 8);
    ctx.font = `800 16px ${FONT_FAMILY}`;
    ctx.fillStyle = leftColor;
    ctx.fillText(`${formatNumberId(leftVal)}`, bx + 20, subY + 24);

    drawRoundedBox(ctx, bx + 12 + subW + 8, subY, subW, 48, 9, '#f8fafc', '#e2e8f0');
    ctx.font = `600 10px ${FONT_FAMILY}`;
    ctx.fillStyle = '#5a7874';
    ctx.fillText(truncateText(ctx, rightLabel, subW - 14), bx + 20 + subW + 8, subY + 8);
    ctx.font = `800 16px ${FONT_FAMILY}`;
    ctx.fillStyle = rightColor;
    ctx.fillText(`${formatNumberId(rightVal)}`, bx + 20 + subW + 8, subY + 24);
  };

  drawSplitCountBox(
    PAD,
    y,
    col4W,
    126,
    'Sudah Disalurkan',
    sudahTotalCount,
    '#059669',
    'Lunas',
    payload.lunasCount,
    '#059669',
    'Sebagian',
    payload.sebagianCount,
    '#0284c7'
  );

  drawSplitCountBox(
    PAD + col4W + 14,
    y,
    col4W,
    126,
    'Belum Disalurkan',
    belumTotalCount,
    '#d97706',
    'Belum Sama Sekali',
    payload.belumSamaSekaliCount,
    '#dc2626',
    'Belum Lunas (Seb.)',
    payload.sebagianCount,
    '#d97706'
  );

  drawKpiBox(ctx, PAD + (col4W + 14) * 2, y, col4W, 126, {
    label: 'Total Nominal Disalurkan',
    value: formatRupiah(payload.totalDisalurkan),
    subtext: `${formatPct(payload.totalDisalurkan, payload.totalKafalahDpp)} dari total tagihan DPP`,
    accentColor: '#059669',
    bgTint: '#f0fdf9',
  });

  drawKpiBox(ctx, PAD + (col4W + 14) * 3, y, col4W, 126, {
    label: 'Total Nominal Belum Disalurkan',
    value: formatRupiah(payload.totalBelumDisalurkan),
    subtext: `${formatPct(payload.totalBelumDisalurkan, payload.totalKafalahDpp)} sisa tagihan bulan ini`,
    accentColor: '#d97706',
    bgTint: '#fffbeb',
  });

  y += 126 + 12;

  // Progress bar penyaluran
  drawRoundedBox(ctx, PAD, y, CONTENT_W, 42, 12, '#ffffff', '#dbe7e4');
  const pctNum =
    payload.totalKafalahDpp > 0
      ? Math.min(100, Math.max(0, (payload.totalDisalurkan / payload.totalKafalahDpp) * 100))
      : 0;
  ctx.font = `700 11.5px ${FONT_FAMILY}`;
  ctx.fillStyle = '#375753';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Progres Penyaluran Nominal Kafalah', PAD + 16, y + 14);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#016a5c';
  ctx.fillText(
    `${pctNum.toFixed(1).replace('.', ',')}% Tersalurkan (${formatRupiah(payload.totalDisalurkan)} / ${formatRupiah(payload.totalKafalahDpp)})`,
    PAD + CONTENT_W - 16,
    y + 14
  );

  const barX = PAD + 16;
  const barY = y + 26;
  const barW = CONTENT_W - 32;
  drawRoundedBox(ctx, barX, barY, barW, 8, 4, '#e2e8f0');
  if (pctNum > 0) {
    drawRoundedBox(ctx, barX, barY, Math.max(8, (barW * pctNum) / 100), 8, 4, '#059669');
  }

  y += 42 + 22;

  // =========================================================================
  // OPSIONAL BAGIAN 4: PERBANDINGAN SELURUH KELOMPOK
  // =========================================================================
  if (hasKelompokTable) {
    y = drawSectionHeading(
      ctx,
      PAD,
      y,
      '4',
      `Perbandingan Seluruh Kelompok (${payload.monthLabel})`,
      '#7c3aed'
    );

    const kTblH = 42 + payload.kelompokRows.length * 36 + 40;
    drawRoundedBox(ctx, PAD, y, CONTENT_W, kTblH, 14, '#ffffff', '#dbe7e4');
    drawRoundedBox(ctx, PAD, y, CONTENT_W, 42, 14, '#ebf3f1');
    ctx.fillStyle = '#ebf3f1';
    ctx.fillRect(PAD, y + 22, CONTENT_W, 20);

    const kCols = [
      { label: 'KELOMPOK', x: PAD + 16, align: 'left' as CanvasTextAlign },
      { label: 'DAI / AKTIF', x: PAD + 315, align: 'right' as CanvasTextAlign },
      { label: 'DIKAF. / LAPORAN', x: PAD + 445, align: 'right' as CanvasTextAlign },
      { label: 'TOTAL KAFALAH', x: PAD + 625, align: 'right' as CanvasTextAlign },
      { label: 'LUNAS / SEB / BLM', x: PAD + 775, align: 'right' as CanvasTextAlign },
      { label: 'DISALURKAN', x: PAD + 955, align: 'right' as CanvasTextAlign },
      { label: 'BELUM DISALURKAN', x: PAD + CONTENT_W - 16, align: 'right' as CanvasTextAlign },
    ];

    ctx.font = `700 10px ${FONT_FAMILY}`;
    ctx.fillStyle = '#375753';
    ctx.textBaseline = 'middle';
    kCols.forEach((c) => {
      ctx.textAlign = c.align;
      ctx.fillText(c.label, c.x, y + 21);
    });

    let ry = y + 42;
    payload.kelompokRows.forEach((kr, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fbfa';
        ctx.fillRect(PAD + 1, ry, CONTENT_W - 2, 36);
      }
      ctx.strokeStyle = '#edf3f1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD, ry);
      ctx.lineTo(PAD + CONTENT_W, ry);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      ctx.font = `700 11.5px ${FONT_FAMILY}`;
      ctx.fillStyle = '#0f2523';
      ctx.textAlign = 'left';
      ctx.fillText(truncateText(ctx, kr.namaKelompok, 210), PAD + 16, ry + 18);

      ctx.font = `600 11.5px ${FONT_FAMILY}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#375753';
      ctx.fillText(`${formatNumberId(kr.totalDai)} / ${formatNumberId(kr.daiAktif)}`, PAD + 315, ry + 18);
      ctx.fillText(`${formatNumberId(kr.daiPunyaTermin)} / ${formatNumberId(kr.daiDikafalahiBulanIni)}`, PAD + 445, ry + 18);

      ctx.font = `700 11.5px ${FONT_FAMILY}`;
      ctx.fillStyle = '#0f2523';
      ctx.fillText(formatRupiah(kr.totalKafalahDpp), PAD + 625, ry + 18);

      ctx.font = `600 11px ${FONT_FAMILY}`;
      ctx.fillStyle = '#475569';
      ctx.fillText(
        `${formatNumberId(kr.lunasCount)} / ${formatNumberId(kr.sebagianCount)} / ${formatNumberId(kr.belumSamaSekaliCount)}`,
        PAD + 775,
        ry + 18
      );

      ctx.font = `700 11.5px ${FONT_FAMILY}`;
      ctx.fillStyle = '#059669';
      ctx.fillText(formatRupiah(kr.totalDisalurkan), PAD + 955, ry + 18);

      ctx.fillStyle = kr.totalBelumDisalurkan > 0 ? '#b45309' : '#059669';
      ctx.fillText(formatRupiah(kr.totalBelumDisalurkan), PAD + CONTENT_W - 16, ry + 18);

      ry += 36;
    });

    // Grand total row
    const gt = payload.kelompokGrandTotal || {
      totalDai: payload.totalDai,
      daiAktif: payload.daiAktif,
      daiPunyaTermin: payload.daiPunyaTermin,
      daiDikafalahiBulanIni: payload.daiDikafalahiBulanIni,
      totalKafalahDpp: payload.totalKafalahDpp,
      lunasCount: payload.lunasCount,
      sebagianCount: payload.sebagianCount,
      belumSamaSekaliCount: payload.belumSamaSekaliCount,
      totalDisalurkan: payload.totalDisalurkan,
      totalBelumDisalurkan: payload.totalBelumDisalurkan,
    };

    ctx.fillStyle = '#e6f4f1';
    ctx.fillRect(PAD + 1, ry, CONTENT_W - 2, 39);
    ctx.strokeStyle = '#016a5c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD, ry);
    ctx.lineTo(PAD + CONTENT_W, ry);
    ctx.stroke();

    ctx.font = `800 12px ${FONT_FAMILY}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#014d43';
    ctx.fillText('TOTAL SELURUH KELOMPOK (UNIK)', PAD + 16, ry + 20);

    ctx.textAlign = 'right';
    ctx.fillText(`${formatNumberId(gt.totalDai)} / ${formatNumberId(gt.daiAktif)}`, PAD + 315, ry + 20);
    ctx.fillText(`${formatNumberId(gt.daiPunyaTermin)} / ${formatNumberId(gt.daiDikafalahiBulanIni)}`, PAD + 445, ry + 20);
    ctx.fillText(formatRupiah(gt.totalKafalahDpp), PAD + 625, ry + 20);
    ctx.fillText(
      `${formatNumberId(gt.lunasCount)} / ${formatNumberId(gt.sebagianCount)} / ${formatNumberId(gt.belumSamaSekaliCount)}`,
      PAD + 775,
      ry + 20
    );
    ctx.fillStyle = '#047857';
    ctx.fillText(formatRupiah(gt.totalDisalurkan), PAD + 955, ry + 20);
    ctx.fillStyle = gt.totalBelumDisalurkan > 0 ? '#b45309' : '#047857';
    ctx.fillText(formatRupiah(gt.totalBelumDisalurkan), PAD + CONTENT_W - 16, ry + 20);

    y += kTblH + 20;
  }

  // Footer
  ctx.font = `500 11px ${FONT_FAMILY}`;
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `Dicetak dari ${payload.appName || 'SAPADAI'} · ${formatPrintTimestamp()}`,
    PAD,
    y + 14
  );
  ctx.textAlign = 'right';
  ctx.fillText('Rekap Otomatis Terverifikasi Sistem', PAD + CONTENT_W, y + 14);

  const fileName = `Rekap_Bulanan_${payload.monthYm}_${sanitizeFileSlug(payload.genderLabel)}_${sanitizeFileSlug(payload.kelompokLabel)}.png`;
  triggerCanvasDownload(canvas, fileName);
}

export function exportMultiMonthComparisonPng(payload: MultiMonthComparisonPngPayload): void {
  const W = 1280;
  const PAD = 32;
  const CONTENT_W = W - PAD * 2;
  const SCALE = 2;
  const rows = payload.rows;

  const chartBoxH = 290;
  const tableH = 40 + rows.length * 36 + 78; // header + rows + total + avg
  const totalH = PAD + 128 + 20 + 96 + 20 + chartBoxH + 20 + tableH + 44 + PAD;

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = Math.ceil(totalH) * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#f3f7f6';
  ctx.fillRect(0, 0, W, totalH);

  let y = drawHeaderBanner(
    ctx,
    W,
    PAD,
    payload.appName || 'SAPADAI',
    'REKAP PERBANDINGAN KAFALAH PER BULAN',
    `Periode ${payload.fromLabel} s/d ${payload.toLabel} (${rows.length} Bulan)`,
    [
      `Rentang: ${payload.fromLabel} – ${payload.toLabel}`,
      `Kategori: ${payload.genderLabel}`,
      `Kelompok: ${payload.kelompokLabel}`,
    ]
  );

  // Summary 4 cards
  const sumKaf = rows.reduce((s, r) => s + r.totalKafalahDpp, 0);
  const sumDis = rows.reduce((s, r) => s + r.totalDisalurkan, 0);
  const sumSisa = rows.reduce((s, r) => s + r.totalBelumDisalurkan, 0);
  const avgDai = rows.length > 0 ? Math.round(rows.reduce((s, r) => s + r.daiDikafalahi, 0) / rows.length) : 0;

  const col4W = (CONTENT_W - 42) / 4;
  drawKpiBox(ctx, PAD, y, col4W, 92, {
    label: `Rata² ${payload.entityLabel} Dikafalahi`,
    value: `${formatNumberId(avgDai)} / Bln`,
    subtext: `Rata-rata dalam ${rows.length} bulan`,
    accentColor: '#0284c7',
  });
  drawKpiBox(ctx, PAD + col4W + 14, y, col4W, 92, {
    label: 'Akumulasi Total Kafalah',
    value: formatRupiah(sumKaf),
    subtext: `Rata² ${formatRupiah(rows.length ? Math.round(sumKaf / rows.length) : 0)} / bln`,
    accentColor: '#016a5c',
  });
  drawKpiBox(ctx, PAD + (col4W + 14) * 2, y, col4W, 92, {
    label: 'Akumulasi Sudah Disalurkan',
    value: formatRupiah(sumDis),
    subtext: `${formatPct(sumDis, sumKaf)} dari akumulasi tagihan`,
    accentColor: '#059669',
    bgTint: '#f0fdf9',
  });
  drawKpiBox(ctx, PAD + (col4W + 14) * 3, y, col4W, 92, {
    label: 'Akumulasi Sisa Tagihan',
    value: formatRupiah(sumSisa),
    subtext: `${formatPct(sumSisa, sumKaf)} belum tersalurkan`,
    accentColor: '#d97706',
    bgTint: '#fffbeb',
  });
  y += 92 + 20;

  // =========================================================================
  // VISUAL GROUPED BAR CHART ON CANVAS
  // =========================================================================
  drawRoundedBox(ctx, PAD, y, CONTENT_W, chartBoxH, 16, '#ffffff', '#dbe7e4');

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 14px ${FONT_FAMILY}`;
  ctx.fillStyle = '#0f2523';
  ctx.fillText('Grafik Perbandingan Total Kafalah, Sudah Disalurkan & Sisa per Bulan', PAD + 22, y + 18);

  // Legend
  const legendItems = [
    { label: 'Total Kafalah', color: '#0284c7' },
    { label: 'Sudah Disalurkan', color: '#059669' },
    { label: 'Sisa Tagihan', color: '#f59e0b' },
  ];
  let lx = PAD + CONTENT_W - 22;
  ctx.font = `600 11px ${FONT_FAMILY}`;
  ctx.textBaseline = 'middle';
  for (let i = legendItems.length - 1; i >= 0; i--) {
    const it = legendItems[i];
    const tw = ctx.measureText(it.label).width;
    lx -= tw;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#375753';
    ctx.fillText(it.label, lx, y + 25);
    lx -= 16;
    drawRoundedBox(ctx, lx, y + 20, 10, 10, 3, it.color);
    lx -= 18;
  }

  const plotX = PAD + 88;
  const plotY = y + 58;
  const plotW = CONTENT_W - 116;
  const plotH = chartBoxH - 102;
  const maxVal = Math.max(
    1,
    ...rows.map((r) => Math.max(r.totalKafalahDpp, r.totalDisalurkan, r.totalBelumDisalurkan))
  );

  // Horizontal grid lines (4 steps)
  ctx.font = `600 10.5px ${FONT_FAMILY}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let step = 0; step <= 4; step++) {
    const ratio = step / 4;
    const gy = plotY + plotH - ratio * plotH;
    ctx.strokeStyle = step === 0 ? '#cbd5e1' : '#eef2f6';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotX, gy);
    ctx.lineTo(plotX + plotW, gy);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.fillText(formatCompactRp(maxVal * ratio), plotX - 10, gy);
  }

  // Bars per month
  if (rows.length > 0) {
    const slotW = plotW / rows.length;
    const groupW = Math.min(82, slotW * 0.72);
    const barGap = 4;
    const barW = Math.max(6, (groupW - barGap * 2) / 3);

    rows.forEach((row, idx) => {
      const cx = plotX + slotW * idx + slotW / 2;
      const gx = cx - groupW / 2;

      const vals = [
        { v: row.totalKafalahDpp, c: '#0284c7' },
        { v: row.totalDisalurkan, c: '#059669' },
        { v: row.totalBelumDisalurkan, c: '#f59e0b' },
      ];

      vals.forEach((item, bi) => {
        const bh = Math.max(item.v > 0 ? 4 : 0, (item.v / maxVal) * plotH);
        const bx = gx + bi * (barW + barGap);
        const by = plotY + plotH - bh;
        if (bh > 0) {
          drawRoundedBox(ctx, bx, by, barW, bh, 4, item.c);
        }
      });

      // Dai count pill label above bar group
      const maxBarH = (Math.max(row.totalKafalahDpp, row.totalDisalurkan) / maxVal) * plotH;
      ctx.font = `700 10px ${FONT_FAMILY}`;
      ctx.fillStyle = '#014d43';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        `${formatNumberId(row.daiDikafalahi)} Dai`,
        cx,
        Math.max(plotY + 2, plotY + plotH - maxBarH - 5)
      );

      // Month label below axis
      ctx.font = `700 11px ${FONT_FAMILY}`;
      ctx.fillStyle = '#334155';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(row.shortLabel, cx, plotY + plotH + 10);
    });
  }

  y += chartBoxH + 20;

  // =========================================================================
  // TABEL RINCIAN PER BULAN
  // =========================================================================
  drawRoundedBox(ctx, PAD, y, CONTENT_W, tableH, 14, '#ffffff', '#dbe7e4');
  drawRoundedBox(ctx, PAD, y, CONTENT_W, 40, 14, '#ebf3f1');
  ctx.fillStyle = '#ebf3f1';
  ctx.fillRect(PAD, y + 20, CONTENT_W, 20);

  const tCols = [
    { label: 'BULAN', x: PAD + 18, align: 'left' as CanvasTextAlign },
    { label: `${payload.entityLabel.toUpperCase()} DIKAFALAHI`, x: PAD + 350, align: 'right' as CanvasTextAlign },
    { label: 'TOTAL KAFALAH (DPP)', x: PAD + 585, align: 'right' as CanvasTextAlign },
    { label: 'SUDAH DISALURKAN', x: PAD + 820, align: 'right' as CanvasTextAlign },
    { label: 'SISA BELUM DISALURKAN', x: PAD + 1055, align: 'right' as CanvasTextAlign },
    { label: 'CAPAIAN', x: PAD + CONTENT_W - 18, align: 'right' as CanvasTextAlign },
  ];

  ctx.font = `700 10.5px ${FONT_FAMILY}`;
  ctx.fillStyle = '#375753';
  ctx.textBaseline = 'middle';
  tCols.forEach((c) => {
    ctx.textAlign = c.align;
    ctx.fillText(c.label, c.x, y + 20);
  });

  let ry = y + 40;
  rows.forEach((row, idx) => {
    if (idx % 2 === 1) {
      ctx.fillStyle = '#f8fbfa';
      ctx.fillRect(PAD + 1, ry, CONTENT_W - 2, 36);
    }
    ctx.strokeStyle = '#edf3f1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, ry);
    ctx.lineTo(PAD + CONTENT_W, ry);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.font = `700 12px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0f2523';
    ctx.textAlign = 'left';
    ctx.fillText(row.label, PAD + 18, ry + 18);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0284c7';
    ctx.fillText(`${formatNumberId(row.daiDikafalahi)} Orang`, PAD + 350, ry + 18);

    ctx.fillStyle = '#0f2523';
    ctx.fillText(formatRupiah(row.totalKafalahDpp), PAD + 585, ry + 18);

    ctx.fillStyle = '#059669';
    ctx.fillText(formatRupiah(row.totalDisalurkan), PAD + 820, ry + 18);

    ctx.fillStyle = row.totalBelumDisalurkan > 0 ? '#b45309' : '#059669';
    ctx.fillText(formatRupiah(row.totalBelumDisalurkan), PAD + 1055, ry + 18);

    ctx.fillStyle = '#014d43';
    ctx.fillText(formatPct(row.totalDisalurkan, row.totalKafalahDpp), PAD + CONTENT_W - 18, ry + 18);

    ry += 36;
  });

  // Total Row
  ctx.fillStyle = '#e6f4f1';
  ctx.fillRect(PAD + 1, ry, CONTENT_W - 2, 38);
  ctx.strokeStyle = '#016a5c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, ry);
  ctx.lineTo(PAD + CONTENT_W, ry);
  ctx.stroke();

  ctx.font = `800 12px ${FONT_FAMILY}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#014d43';
  ctx.fillText(`TOTAL (${rows.length} BULAN)`, PAD + 18, ry + 19);

  ctx.textAlign = 'right';
  ctx.fillText(`Rata² ${formatNumberId(avgDai)}`, PAD + 350, ry + 19);
  ctx.fillText(formatRupiah(sumKaf), PAD + 585, ry + 19);
  ctx.fillStyle = '#047857';
  ctx.fillText(formatRupiah(sumDis), PAD + 820, ry + 19);
  ctx.fillStyle = sumSisa > 0 ? '#b45309' : '#047857';
  ctx.fillText(formatRupiah(sumSisa), PAD + 1055, ry + 19);
  ctx.fillStyle = '#014d43';
  ctx.fillText(formatPct(sumDis, sumKaf), PAD + CONTENT_W - 18, ry + 19);
  ry += 38;

  // Average Row
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(PAD + 1, ry, CONTENT_W - 2, 38);
  ctx.strokeStyle = '#dbe7e4';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, ry);
  ctx.lineTo(PAD + CONTENT_W, ry);
  ctx.stroke();

  const div = Math.max(1, rows.length);
  ctx.font = `700 11.5px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.fillText('RATA-RATA PER BULAN', PAD + 18, ry + 19);

  ctx.textAlign = 'right';
  ctx.fillText(`${formatNumberId(avgDai)} Orang`, PAD + 350, ry + 19);
  ctx.fillText(formatRupiah(Math.round(sumKaf / div)), PAD + 585, ry + 19);
  ctx.fillStyle = '#059669';
  ctx.fillText(formatRupiah(Math.round(sumDis / div)), PAD + 820, ry + 19);
  ctx.fillStyle = sumSisa > 0 ? '#b45309' : '#059669';
  ctx.fillText(formatRupiah(Math.round(sumSisa / div)), PAD + 1055, ry + 19);
  ctx.fillStyle = '#475569';
  ctx.fillText(formatPct(sumDis, sumKaf), PAD + CONTENT_W - 18, ry + 19);

  y += tableH + 16;

  // Footer
  ctx.font = `500 11px ${FONT_FAMILY}`;
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `Dicetak dari ${payload.appName || 'SAPADAI'} · ${formatPrintTimestamp()}`,
    PAD,
    y + 14
  );
  ctx.textAlign = 'right';
  ctx.fillText('Rekap Perbandingan Bulanan Otomatis', PAD + CONTENT_W, y + 14);

  const fileName = `Rekap_Perbandingan_${payload.fromYm}_sd_${payload.toYm}_${sanitizeFileSlug(payload.genderLabel)}_${sanitizeFileSlug(payload.kelompokLabel)}.png`;
  triggerCanvasDownload(canvas, fileName);
}
