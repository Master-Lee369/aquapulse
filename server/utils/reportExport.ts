import ExcelJS from 'exceljs';
import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'url';
import { formatInrText, formatNumberText, type ReportPayload } from './reportData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DANGEROUS_FORMULA_PREFIX = /^[\s\u0000-\u001F]*[=+\-@\t\r]/;

export function sanitizeSpreadsheetText(raw: unknown): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  if (!str) return '';
  if (DANGEROUS_FORMULA_PREFIX.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(val: unknown): string {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return String(val);
  }
  const safe = sanitizeSpreadsheetText(val);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function csvLine(cells: Array<unknown>): string {
  return cells.map(escapeCsvCell).join(',');
}

export function generateCsvBuffer(report: ReportPayload): Buffer {
  const lines: string[] = [];
  lines.push(csvLine([report.title]));
  lines.push(csvLine(['Company', report.companyName, 'GSTIN', report.companyGstin || '-']));
  lines.push(
    csvLine([
      'Date Range (IST)',
      `${report.startDateStr} to ${report.endDateStr}`,
      'Period',
      report.period.toUpperCase(),
      'Sub-Brand',
      report.subBrandName || 'All Sub-Brands',
    ])
  );

  lines.push('');
  lines.push(csvLine(['Summary Metric', 'Value']));
  for (const m of report.summary) {
    lines.push(csvLine([m.label, m.value]));
  }
  if (report.quantitiesByUnit.length > 0) {
    lines.push(
      csvLine([
        'Quantities by Unit',
        report.quantitiesByUnit.map((q) => `${formatNumberText(q.quantity)} ${q.unit}`).join(' | '),
      ])
    );
  }

  lines.push('');
  lines.push(csvLine(report.columns.map((c) => c.label)));

  for (const row of report.rows) {
    lines.push(
      csvLine(
        report.columns.map((col) => {
          const val = row[col.key];
          if (col.format === 'currency') {
            return formatInrText(Number(val || 0));
          }
          if (col.format === 'number') {
            return Number(val || 0);
          }
          return val ?? '';
        })
      )
    );
  }

  // UTF-8 BOM so Microsoft Excel properly renders the ₹ symbol
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}

export async function generateXlsxBuffer(report: ReportPayload): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AquaPulse';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(report.type.slice(0, 31));

  // Header metadata
  const titleRow = sheet.addRow([sanitizeSpreadsheetText(report.title)]);
  titleRow.font = { bold: true, size: 14, color: { argb: 'FF005453' } };

  sheet.addRow([
    sanitizeSpreadsheetText('Company'),
    sanitizeSpreadsheetText(report.companyName),
    sanitizeSpreadsheetText('GSTIN'),
    sanitizeSpreadsheetText(report.companyGstin || '-'),
  ]);
  sheet.addRow([
    sanitizeSpreadsheetText('Date Range (Asia/Kolkata)'),
    sanitizeSpreadsheetText(`${report.startDateStr} to ${report.endDateStr}`),
    sanitizeSpreadsheetText('Sub-Brand Scope'),
    sanitizeSpreadsheetText(report.subBrandName || 'All Sub-Brands'),
  ]);
  sheet.addRow([]);

  // Summary block
  const sumHeader = sheet.addRow([
    sanitizeSpreadsheetText('Summary Metric'),
    sanitizeSpreadsheetText('Value'),
  ]);
  sumHeader.font = { bold: true, color: { argb: 'FF005453' } };

  for (const m of report.summary) {
    const isCurrency = m.value.includes('₹');
    const row = sheet.addRow([
      sanitizeSpreadsheetText(m.label),
      typeof m.numericValue === 'number' ? m.numericValue : sanitizeSpreadsheetText(m.value),
    ]);
    if (typeof m.numericValue === 'number') {
      const valCell = row.getCell(2);
      valCell.numFmt = isCurrency ? '"₹"#,##0.00' : '#,##0.##';
    }
  }

  if (report.quantitiesByUnit.length > 0) {
    sheet.addRow([
      sanitizeSpreadsheetText('Quantities by Unit'),
      sanitizeSpreadsheetText(
        report.quantitiesByUnit.map((q) => `${formatNumberText(q.quantity)} ${q.unit}`).join(' | ')
      ),
    ]);
  }

  sheet.addRow([]);

  // Table header
  const headerRow = sheet.addRow(report.columns.map((c) => sanitizeSpreadsheetText(c.label)));
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF005453' },
    };
    cell.alignment = { vertical: 'middle' };
  });

  // Table rows
  for (const r of report.rows) {
    const rowValues = report.columns.map((col) => {
      const val = r[col.key];
      if (col.format === 'currency' || col.format === 'number') {
        const num = Number(val ?? 0);
        return Number.isFinite(num) ? num : 0;
      }
      return sanitizeSpreadsheetText(val ?? '');
    });
    const addedRow = sheet.addRow(rowValues);
    report.columns.forEach((col, idx) => {
      const cell = addedRow.getCell(idx + 1);
      if (col.format === 'currency') {
        cell.numFmt = '"₹"#,##0.00';
        cell.alignment = { horizontal: 'right' };
      } else if (col.format === 'number') {
        cell.numFmt = '#,##0.##';
        cell.alignment = { horizontal: 'right' };
      }
    });
  }

  // Size columns cleanly
  report.columns.forEach((col, idx) => {
    let maxLen = col.label.length + 4;
    for (const r of report.rows) {
      const valStr =
        col.format === 'currency'
          ? formatInrText(Number(r[col.key] || 0))
          : String(r[col.key] ?? '');
      if (valStr.length + 3 > maxLen) {
        maxLen = valStr.length + 3;
      }
    }
    sheet.getColumn(idx + 1).width = Math.min(40, Math.max(14, maxLen));
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

function resolveFontPaths(): { regular: string; bold: string } {
  const candidates = [
    path.resolve(__dirname, '../assets/fonts'),
    '/usr/share/fonts/truetype/dejavu',
  ];
  for (const dir of candidates) {
    const reg = path.join(dir, 'DejaVuSans.ttf');
    const bold = path.join(dir, 'DejaVuSans-Bold.ttf');
    if (fs.existsSync(reg) && fs.existsSync(bold)) {
      return { regular: reg, bold };
    }
  }
  throw new Error('Unicode font (DejaVuSans.ttf) missing for PDF ₹ rendering.');
}

export async function generatePdfBuffer(report: ReportPayload): Promise<Buffer> {
  const fonts = resolveFontPaths();

  return await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 34,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.registerFont('Regular', fonts.regular);
    doc.registerFont('Bold', fonts.bold);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const startX = doc.page.margins.left;

    // Header
    doc.font('Bold').fontSize(15).fillColor('#005453').text(report.title, startX, 32);
    doc
      .font('Regular')
      .fontSize(9)
      .fillColor('#5E7A7A')
      .text(
        `${report.companyName}${report.companyGstin ? ` · GSTIN ${report.companyGstin}` : ''} · Period (${report.timezone}): ${report.startDateStr} to ${report.endDateStr}${
          report.subBrandName ? ` · Sub-Brand: ${report.subBrandName}` : ''
        }`,
        startX,
        52
      );

    // Summary boxes
    let y = 74;
    const colsCount = Math.max(1, report.summary.length);
    const gap = 10;
    const boxW = (pageWidth - gap * (colsCount - 1)) / colsCount;
    const boxH = 44;

    report.summary.forEach((m, idx) => {
      const bx = startX + idx * (boxW + gap);
      doc.roundedRect(bx, y, boxW, boxH, 5).fillAndStroke('#F4F8F8', '#DBE4E3');
      doc.font('Regular').fontSize(7.5).fillColor('#5E7A7A').text(m.label, bx + 8, y + 7, {
        width: boxW - 16,
        lineBreak: false,
      });
      doc.font('Bold').fontSize(11).fillColor('#005453').text(m.value, bx + 8, y + 21, {
        width: boxW - 16,
        lineBreak: false,
      });
    });

    y += boxH + 10;

    if (report.quantitiesByUnit.length > 0) {
      const unitLine = `Quantities by Unit: ${report.quantitiesByUnit
        .map((q) => `${formatNumberText(q.quantity)} ${q.unit}`)
        .join('  |  ')}`;
      doc.font('Regular').fontSize(8.5).fillColor('#1D3232').text(unitLine, startX, y);
      y += 16;
    }

    // Compute proportional column widths
    const weights = report.columns.map((c) => {
      if (c.key === 'particulars' || c.key === 'product' || c.key === 'vendorName' || c.key === 'name') {
        return 2.1;
      }
      if (c.key === 'subBrandName' || c.key === 'date') return 1.3;
      return 1;
    });
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const colWidths = weights.map((w) => (w / totalWeight) * pageWidth);

    const drawTableHeader = (headerY: number) => {
      doc.rect(startX, headerY, pageWidth, 22).fill('#005453');
      let cx = startX;
      report.columns.forEach((col, i) => {
        doc
          .font('Bold')
          .fontSize(7.5)
          .fillColor('#FFFFFF')
          .text(col.label, cx + 4, headerY + 7, {
            width: colWidths[i] - 8,
            align: col.align === 'right' ? 'right' : 'left',
            lineBreak: false,
          });
        cx += colWidths[i];
      });
      return headerY + 22;
    };

    y = drawTableHeader(y);
    const bottomLimit = doc.page.height - doc.page.margins.bottom - 20;

    if (report.rows.length === 0) {
      doc
        .font('Regular')
        .fontSize(9)
        .fillColor('#5E7A7A')
        .text('No records found for the selected date range and filters.', startX + 8, y + 12);
    } else {
      report.rows.forEach((row, rIdx) => {
        const rowH = 20;
        if (y + rowH > bottomLimit) {
          doc.addPage();
          y = drawTableHeader(doc.page.margins.top);
        }

        if (rIdx % 2 === 1) {
          doc.rect(startX, y, pageWidth, rowH).fill('#F8FAFA');
        }
        doc
          .moveTo(startX, y + rowH)
          .lineTo(startX + pageWidth, y + rowH)
          .lineWidth(0.4)
          .strokeColor('#E2EAEA')
          .stroke();

        let cx = startX;
        report.columns.forEach((col, i) => {
          const raw = row[col.key];
          const text =
            col.format === 'currency'
              ? formatInrText(Number(raw || 0))
              : col.format === 'number'
              ? formatNumberText(Number(raw || 0))
              : String(raw ?? '-');

          doc
            .font('Regular')
            .fontSize(7.5)
            .fillColor('#1D3232')
            .text(text, cx + 4, y + 6, {
              width: colWidths[i] - 8,
              align: col.align === 'right' ? 'right' : 'left',
              lineBreak: false,
              ellipsis: true,
            });
          cx += colWidths[i];
        });

        y += rowH;
      });
    }

    doc.end();
  });
}
