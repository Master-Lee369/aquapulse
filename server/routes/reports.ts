import { Router, type Request, type Response } from 'express';
import { connectToMongo } from '../db.ts';
import { requireAuth } from '../middleware/auth.ts';
import { generateReportData, ReportHttpError } from '../utils/reportData.ts';
import {
  generateCsvBuffer,
  generatePdfBuffer,
  generateXlsxBuffer,
} from '../utils/reportExport.ts';

const router = Router();

router.use(requireAuth);

// GET /api/reports — Aggregated report JSON respecting user role, Asia/Kolkata dates, and active filters
router.get('/', async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const report = await generateReportData(req.auth!, req.query as Record<string, unknown>);
    return res.status(200).json({ ok: true, report });
  } catch (err) {
    if (err instanceof ReportHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to generate report.',
    });
  }
});

// GET /api/reports/export?format=csv|xlsx|pdf — Exports exact matching report dataset
router.get('/export', async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const format =
      typeof req.query.format === 'string' ? req.query.format.trim().toLowerCase() : 'csv';
    if (format !== 'csv' && format !== 'xlsx' && format !== 'pdf') {
      return res.status(400).json({ ok: false, error: 'Unsupported export format. Use csv, xlsx, or pdf.' });
    }

    const report = await generateReportData(req.auth!, req.query as Record<string, unknown>);
    const baseName = `AquaPulse_${report.type}_${report.startDateStr}_to_${report.endDateStr}`;

    if (format === 'csv') {
      const buf = generateCsvBuffer(report);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.csv"`);
      return res.status(200).send(buf);
    }

    if (format === 'xlsx') {
      const buf = await generateXlsxBuffer(report);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.xlsx"`);
      return res.status(200).send(buf);
    }

    const buf = await generatePdfBuffer(report);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${baseName}.pdf"`);
    return res.status(200).send(buf);
  } catch (err) {
    if (err instanceof ReportHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to export report.',
    });
  }
});

export default router;
