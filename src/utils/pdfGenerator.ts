import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { exportBinaryFile } from './nativeExport';
import { formatTimeWIB } from './time';
import type { AttendanceRecord, PeriodRecapRow, Student } from '../types';
import type { ClassSummaryRow } from './exportRecap';

// Load and resize /logo.png to a compact 128x128 PNG data URL so PDFs stay small & fast
async function loadCompactLogoDataUrl(): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('logo load failed'));
      img.src = '/logo.png';
    });
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

export async function generateQrCardsPdf(params: {
  schoolName: string;
  students: Student[];
  layout: 'print-3x3' | 'print-2x4';
  showCutGuide: boolean;
  classLabel: string;
}): Promise<void> {
  const { schoolName, students, layout, showCutGuide, classLabel } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoUrl = await loadCompactLogoDataUrl();

  const cols = layout === 'print-3x3' ? 3 : 2;
  const rows = layout === 'print-3x3' ? 3 : 4;
  const perPage = cols * rows;

  const cardW = layout === 'print-3x3' ? 60 : 90;
  const cardH = layout === 'print-3x3' ? 86 : 64;
  const gapX = layout === 'print-3x3' ? 6 : 8;
  const gapY = layout === 'print-3x3' ? 6 : 6;
  const totalW = cols * cardW + (cols - 1) * gapX;
  const totalH = rows * cardH + (rows - 1) * gapY;
  const startX = (210 - totalW) / 2;
  const startY = (297 - totalH) / 2;

  for (let i = 0; i < students.length; i++) {
    if (i > 0 && i % perPage === 0) {
      doc.addPage('a4', 'portrait');
    }

    const slot = i % perPage;
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const x = startX + col * (cardW + gapX);
    const y = startY + row * (cardH + gapY);
    const st = students[i];

    const qrUrl = await QRCode.toDataURL(st.qr_token, {
      width: 240,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });

    // Optional dashed scissor cut guide outside card
    if (showCutGuide) {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.25);
      doc.setLineDashPattern([2, 1.5], 0);
      doc.rect(x - 1.5, y - 1.5, cardW + 3, cardH + 3);
      doc.setLineDashPattern([], 0);
    }

    // Card outer border
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'FD');

    if (layout === 'print-3x3') {
      // Vertical ID Card (60 x 86 mm)
      doc.setFillColor(30, 58, 138); // Deep blue header
      doc.roundedRect(x, y, cardW, 17, 2.5, 2.5, 'F');
      doc.rect(x, y + 12, cardW, 5, 'F');

      if (logoUrl) {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(x + 3.5, y + 3.5, 10, 10, 1.5, 1.5, 'F');
        doc.addImage(logoUrl, 'PNG', x + 4.2, y + 4.2, 8.6, 8.6);
      }

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(truncateText(schoolName.toUpperCase(), 24), x + 15.5, y + 8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(191, 219, 254);
      doc.text('KARTU ABSENSI QR', x + 15.5, y + 12.5);

      // QR Code centered
      const qrSize = 39;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(x + (cardW - qrSize - 4) / 2, y + 21.5, qrSize + 4, qrSize + 4, 2, 2, 'S');
      doc.addImage(qrUrl, 'PNG', x + (cardW - qrSize) / 2, y + 23.5, qrSize, qrSize);

      // Footer
      doc.setFillColor(248, 250, 252);
      doc.rect(x + 0.3, y + 67.5, cardW - 0.6, 18.2, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.line(x, y + 67.5, x + cardW, y + 67.5);

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(truncateText(st.name, 22), x + cardW / 2, y + 74, { align: 'center' });

      doc.setFontSize(7.5);
      doc.setTextColor(30, 64, 175);
      doc.text(`${st.class_name}  •  NIS ${st.nis}`, x + cardW / 2, y + 80.5, {
        align: 'center',
      });
    } else {
      // Horizontal ID Card (90 x 64 mm)
      const leftW = 35;
      doc.setFillColor(30, 58, 138);
      doc.roundedRect(x, y, leftW, cardH, 2.5, 2.5, 'F');
      doc.rect(x + leftW - 4, y, 4, cardH, 'F');

      if (logoUrl) {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(x + (leftW - 14) / 2, y + 12, 14, 14, 2, 2, 'F');
        doc.addImage(logoUrl, 'PNG', x + (leftW - 12) / 2, y + 13, 12, 12);
      }

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      const wrappedSchool = doc.splitTextToSize(schoolName.toUpperCase(), leftW - 6);
      doc.text(wrappedSchool, x + leftW / 2, y + 33, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(191, 219, 254);
      doc.text('KARTU ABSENSI QR', x + leftW / 2, y + 52, { align: 'center' });

      // Right side QR + Identity
      const rightCenter = x + leftW + (cardW - leftW) / 2;
      const qrSize = 37;
      doc.addImage(qrUrl, 'PNG', rightCenter - qrSize / 2, y + 5.5, qrSize, qrSize);

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(truncateText(st.name, 22), rightCenter, y + 50, { align: 'center' });

      doc.setFontSize(7.5);
      doc.setTextColor(30, 64, 175);
      doc.text(`${st.class_name}  •  NIS ${st.nis}`, rightCenter, y + 56.5, {
        align: 'center',
      });
    }
  }

  const slug = classLabel.replace(/\s+/g, '-');
  const arrayBuf = doc.output('arraybuffer');
  await exportBinaryFile({
    filename: `Kartu-QR-${slug}.pdf`,
    data: arrayBuf,
    mimeType: 'application/pdf',
    title: `Kartu QR Siswa (${classLabel})`,
  });
}

export async function generateRecapPdf(params: {
  schoolName: string;
  mode: 'harian' | 'bulanan';
  periodTitle: string;
  classFilter: string;
  printedDateLabel: string;
  overallPercent: number;
  totals: { hadir: number; terlambat: number; izin: number; sakit: number; alphaOrBelum: number };
  classSummaries: ClassSummaryRow[];
  dailyStudents?: Student[];
  attendanceMap?: Map<string, AttendanceRecord>;
  periodRows?: PeriodRecapRow[];
}): Promise<void> {
  const {
    schoolName,
    mode,
    periodTitle,
    classFilter,
    printedDateLabel,
    overallPercent,
    totals,
    classSummaries,
    dailyStudents = [],
    attendanceMap = new Map(),
    periodRows = [],
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoUrl = await loadCompactLogoDataUrl();
  const pageW = 210;
  const margin = 14;
  const contentW = pageW - margin * 2;
  let y = 14;

  // Header / Kop Lembaga
  if (logoUrl) {
    doc.addImage(logoUrl, 'PNG', margin, y, 14, 14);
  }
  const textX = logoUrl ? margin + 18 : margin;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(schoolName.toUpperCase(), textX, y + 5);

  doc.setFontSize(10);
  doc.setTextColor(30, 64, 175);
  doc.text(
    mode === 'harian'
      ? `Laporan Rekap Kehadiran Harian — ${periodTitle}`
      : `Laporan Rekap Kehadiran Bulanan — ${periodTitle}`,
    textX,
    y + 10.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Kelas: ${classFilter}   •   Dicetak: ${printedDateLabel}`, textX, y + 15);

  y += 19;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  // KPI Boxes
  const kpis = [
    { label: '% Hadir', val: `${overallPercent}%`, bg: [239, 246, 255] as const, fg: [29, 78, 216] as const },
    { label: 'Hadir', val: String(totals.hadir), bg: [236, 253, 245] as const, fg: [5, 150, 105] as const },
    { label: 'Terlambat', val: String(totals.terlambat), bg: [255, 251, 235] as const, fg: [217, 119, 6] as const },
    { label: 'Izin', val: String(totals.izin), bg: [240, 249, 255] as const, fg: [2, 132, 199] as const },
    { label: 'Sakit', val: String(totals.sakit), bg: [245, 243, 255] as const, fg: [124, 58, 237] as const },
    { label: mode === 'harian' ? 'Belum' : 'Alpha', val: String(totals.alphaOrBelum), bg: [254, 242, 242] as const, fg: [220, 38, 38] as const },
  ];
  const boxW = (contentW - 10) / 6;
  kpis.forEach((k, idx) => {
    const bx = margin + idx * (boxW + 2);
    doc.setFillColor(k.bg[0], k.bg[1], k.bg[2]);
    doc.roundedRect(bx, y, boxW, 15, 2, 2, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(k.label, bx + boxW / 2, y + 5, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(k.fg[0], k.fg[1], k.fg[2]);
    doc.text(k.val, bx + boxW / 2, y + 12, { align: 'center' });
  });
  y += 21;

  // Vector Bar Charts side-by-side: Kehadiran per Kelas + Top Alpha (for bulanan)
  const chartColW = mode === 'bulanan' ? (contentW - 6) / 2 : contentW;
  let leftChartY = y;
  let rightChartY = y;

  if (classSummaries.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('Grafik Kehadiran per Kelas', margin, leftChartY);
    leftChartY += 4.5;

    classSummaries.slice(0, 6).forEach((c) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      doc.text(`${c.class_name} (${c.total_students})`, margin, leftChartY + 3);
      doc.setFont('helvetica', 'bold');
      doc.text(`${c.persen_hadir}%`, margin + chartColW, leftChartY + 3, { align: 'right' });

      const barY = leftChartY + 4.5;
      doc.setFillColor(226, 232, 240);
      doc.roundedRect(margin, barY, chartColW, 2.6, 1, 1, 'F');
      const fillW = Math.max(2, (Math.min(100, c.persen_hadir) / 100) * chartColW);
      if (c.persen_hadir >= 90) doc.setFillColor(5, 150, 105);
      else if (c.persen_hadir >= 75) doc.setFillColor(217, 119, 6);
      else doc.setFillColor(220, 38, 38);
      doc.roundedRect(margin, barY, fillW, 2.6, 1, 1, 'F');
      leftChartY += 9;
    });
  }

  if (mode === 'bulanan') {
    const rx = margin + chartColW + 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(185, 28, 28);
    doc.text('Top 5 Siswa Alpha Terbanyak', rx, rightChartY);
    rightChartY += 4.5;

    const topAlpha = [...periodRows]
      .filter((r) => r.alpha > 0)
      .sort((a, b) => b.alpha - a.alpha)
      .slice(0, 5);

    if (topAlpha.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(5, 150, 105);
      doc.text('Tidak ada siswa alpha pada periode ini.', rx, rightChartY + 4);
      rightChartY += 10;
    } else {
      const maxA = Math.max(...topAlpha.map((r) => r.alpha), 1);
      topAlpha.forEach((r, idx) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        doc.text(`${idx + 1}. ${truncateText(r.name, 20)} (${r.class_name})`, rx, rightChartY + 3);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(220, 38, 38);
        doc.text(`${r.alpha}x`, rx + chartColW, rightChartY + 3, { align: 'right' });

        const barY = rightChartY + 4.5;
        doc.setFillColor(254, 226, 226);
        doc.roundedRect(rx, barY, chartColW, 2.6, 1, 1, 'F');
        doc.setFillColor(220, 38, 38);
        doc.roundedRect(rx, barY, Math.max(3, (r.alpha / maxA) * chartColW), 2.6, 1, 1, 'F');
        rightChartY += 9;
      });
    }
  }

  y = Math.max(leftChartY, rightChartY) + 4;

  // Table Header Renderer
  function drawTableHeader() {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text('No', margin + 2, y + 4.8);
    doc.text('NIS', margin + 10, y + 4.8);
    doc.text('Nama Siswa', margin + 32, y + 4.8);
    doc.text('Kelas', margin + 90, y + 4.8);
    if (mode === 'harian') {
      doc.text('Status', margin + 114, y + 4.8);
      doc.text('Jam', margin + 138, y + 4.8);
      doc.text('Catatan', margin + 154, y + 4.8);
    } else {
      doc.text('H', margin + 118, y + 4.8, { align: 'center' });
      doc.text('T', margin + 129, y + 4.8, { align: 'center' });
      doc.text('I', margin + 140, y + 4.8, { align: 'center' });
      doc.text('S', margin + 151, y + 4.8, { align: 'center' });
      doc.text('A', margin + 162, y + 4.8, { align: 'center' });
      doc.text('%', margin + contentW - 2, y + 4.8, { align: 'right' });
    }
    y += 7;
  }

  drawTableHeader();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);

  const rowCount = mode === 'harian' ? dailyStudents.length : periodRows.length;
  for (let i = 0; i < rowCount; i++) {
    if (y > 272) {
      doc.addPage('a4', 'portrait');
      y = 16;
      drawTableHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
    }

    doc.setTextColor(30, 41, 59);
    if (mode === 'harian') {
      const st = dailyStudents[i];
      const rec = attendanceMap.get(st.id);
      doc.text(String(i + 1), margin + 2, y + 4.5);
      doc.text(st.nis, margin + 10, y + 4.5);
      doc.text(truncateText(st.name, 28), margin + 32, y + 4.5);
      doc.text(st.class_name, margin + 90, y + 4.5);
      doc.text((rec?.status ?? 'BELUM').toUpperCase(), margin + 114, y + 4.5);
      doc.text(rec ? formatTimeWIB(rec.scanned_at) : '-', margin + 138, y + 4.5);
      doc.text(truncateText(rec?.note ?? '', 18), margin + 154, y + 4.5);
    } else {
      const r = periodRows[i];
      doc.text(String(i + 1), margin + 2, y + 4.5);
      doc.text(r.nis, margin + 10, y + 4.5);
      doc.text(truncateText(r.name, 28), margin + 32, y + 4.5);
      doc.text(r.class_name, margin + 90, y + 4.5);
      doc.text(String(r.hadir), margin + 118, y + 4.5, { align: 'center' });
      doc.text(String(r.terlambat), margin + 129, y + 4.5, { align: 'center' });
      doc.text(String(r.izin), margin + 140, y + 4.5, { align: 'center' });
      doc.text(String(r.sakit), margin + 151, y + 4.5, { align: 'center' });
      if (r.alpha > 0) doc.setTextColor(220, 38, 38);
      doc.text(String(r.alpha), margin + 162, y + 4.5, { align: 'center' });
      doc.setTextColor(15, 23, 42);
      doc.text(`${r.persen_hadir}%`, margin + contentW - 2, y + 4.5, { align: 'right' });
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(margin, y + 6.2, pageW - margin, y + 6.2);
    y += 6.2;
  }

  // Signature block
  if (y > 250) {
    doc.addPage('a4', 'portrait');
    y = 24;
  } else {
    y += 12;
  }
  const sigX = pageW - margin - 52;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Mengetahui,', sigX + 26, y, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.text('Kepala Sekolah / Pengasuh', sigX + 26, y + 4.5, { align: 'center' });
  doc.line(sigX, y + 22, sigX + 52, y + 22);

  const safeSlug = periodTitle.replace(/[^a-zA-Z0-9]+/g, '-');
  const arrayBuf = doc.output('arraybuffer');
  await exportBinaryFile({
    filename: `Laporan-Rekap-${mode}-${safeSlug}.pdf`,
    data: arrayBuf,
    mimeType: 'application/pdf',
    title: `Laporan Rekap Kehadiran (${periodTitle})`,
  });
}
