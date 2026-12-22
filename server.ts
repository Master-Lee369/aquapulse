import 'dotenv/config';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { createServer as createViteServer } from 'vite';
import mongoose from 'mongoose';
import { connectToMongo, getMongoStatus } from './server/db.ts';
import { requireAuth, requireCsrf, requireRole } from './server/middleware/auth.ts';
import authRouter from './server/routes/auth.ts';
import auditLogsRouter from './server/routes/auditLogs.ts';
import companyRouter from './server/routes/company.ts';
import dashboardRouter from './server/routes/dashboard.ts';
import inventoryRouter from './server/routes/inventory.ts';
import invoicesRouter from './server/routes/invoices.ts';
import notificationsRouter from './server/routes/notifications.ts';
import paymentsRouter from './server/routes/payments.ts';
import productionRecordsRouter from './server/routes/productionRecords.ts';
import purchasesRouter from './server/routes/purchases.ts';
import razorpayRouter from './server/routes/razorpay.ts';
import reportsRouter from './server/routes/reports.ts';
import subBrandsRouter from './server/routes/subBrands.ts';
import {
  AuditLog,
  Company,
  GstInvoice,
  InventoryItem,
  Notification,
  Payment,
  ProductionRecord,
  Purchase,
  StockMovement,
  SubBrand,
  User,
} from './server/models/index.ts';
void [AuditLog, GstInvoice, InventoryItem, Notification, Payment, Purchase, StockMovement, SubBrand];

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  // Skip compression for Range requests and already-compressed binary media (images/fonts)
  const shouldSkipCompression = (req: express.Request, res: express.Response) => {
    if (req.headers.range) return true;
    const reqPath = req.path.toLowerCase();
    if (/\.(jpg|jpeg|png|gif|webp|avif|woff2?)$/i.test(reqPath)) return true;
    return !compression.filter(req, res);
  };
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => !shouldSkipCompression(req, res),
      // Prefer Node built-in brotli when client advertises Accept-Encoding: br
      brotli: { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
    } as compression.CompressionOptions)
  );
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api/')) {
      next();
      return;
    }
    const startedAt = performance.now();
    const originalEnd = res.end.bind(res);
    res.end = ((...args: Parameters<typeof originalEnd>) => {
      const durationMs = Math.round((performance.now() - startedAt) * 10) / 10;
      if (!res.headersSent) {
        res.setHeader('Server-Timing', `api;dur=${durationMs}`);
      }
      if (
        req.path === '/api/dashboard' ||
        req.path === '/api/sub-brands' ||
        req.path === '/api/production-records' ||
        req.path === '/api/invoices' ||
        req.path === '/api/payments' ||
        req.path === '/api/purchases' ||
        req.path === '/api/inventory' ||
        req.path === '/api/notifications'
      ) {
        console.log(`[API Timing] ${req.method} ${req.path} ${res.statusCode} - ${durationMs}ms`);
      }
      return originalEnd(...args);
    }) as typeof res.end;
    next();
  });
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(cookieParser());

  // Attempt MongoDB Atlas connection on server startup (server-only)
  try {
    await connectToMongo();
  } catch {
    // Error logged in connectToMongo; /api/health reports live disconnected state (503)
  }

  app.use('/api/auth', authRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/sub-brands', subBrandsRouter);
  app.use('/api/production-records', productionRecordsRouter);
  app.use('/api/invoices', invoicesRouter);
  app.use('/api/payments/razorpay', razorpayRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/purchases', purchasesRouter);
  app.use('/api/inventory', inventoryRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/audit-logs', auditLogsRouter);
  app.use('/api/company', companyRouter);

  app.get('/api/health', async (_req, res) => {
    const status = getMongoStatus();
    if (!status.connected) {
      try {
        await connectToMongo();
      } catch {
        // Keep live error status without fallback
      }
    }
    const latest = getMongoStatus();
    if (!latest.connected) {
      return res.status(503).json({
        ok: false,
        database: latest,
      });
    }
    return res.status(200).json({
      ok: true,
      database: latest,
    });
  });

  app.all('/api/dev/test-models', async (_req, res) => {
    if (process.env.NODE_ENV === 'production') {
      return res.status(404).json({ ok: false, error: 'Not found' });
    }
    try {
      await connectToMongo();
      if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ ok: false, error: 'MongoDB Atlas is not connected.' });
      }

      const companyId = new mongoose.Types.ObjectId();
      const userId = new mongoose.Types.ObjectId();
      const subBrandId = new mongoose.Types.ObjectId();

      await Company.create({
        _id: companyId,
        ownerId: userId,
        name: 'Atlas Model Test Plant',
        gstin: '27AABCS1429B1Z5',
        state: 'Maharashtra',
        city: 'Pune',
        bisLicense: 'CM/L-7800145210',
        fssaiLicense: '11523036000412',
        plantCode: 'TEST-ATLAS-01',
      });

      await User.create({
        _id: userId,
        email: `step2_verify_${Date.now()}@aquapulse.test`,
        passwordHash: '$2b$10$step2verificationplaceholderhash000000000000000000000',
        displayName: 'Step 2 Verifier',
        role: 'admin',
        companyId,
        subBrandId,
      });

      // Test: 1000 units at ₹8 with ₹3000 paid -> totalAmount 8000, balanceAmount 5000
      const prodDoc = await ProductionRecord.create({
        companyId,
        ownerId: userId,
        subBrandId,
        subBrandName: 'Sahyadri Pure',
        batchCode: 'SP-TEST-1000',
        productType: '1L',
        quantity: 1000,
        unit: 'bottles',
        unitPrice: 8,
        paidAmount: 3000,
        productionDate: new Date(),
        productionTime: '09:30',
        notes: 'Verification batch',
        tdsPpm: 65,
        phLevel: 7.3,
        status: 'qc_pending',
      });

      // Test rejecting paidAmount 9000 on update
      let overpaymentRejectedOnUpdate = false;
      let overpaymentMessage = '';
      try {
        await ProductionRecord.findOneAndUpdate(
          { _id: prodDoc._id },
          { $set: { paidAmount: 9000 } },
          { new: true, runValidators: true }
        );
      } catch (err) {
        overpaymentRejectedOnUpdate = true;
        overpaymentMessage = err instanceof Error ? err.message : 'Rejected';
      }

      // Test Purchase & Payment new fields
      const purchaseDoc = await Purchase.create({
        companyId,
        subBrandId,
        recordedBy: userId,
        vendorName: 'Sahyadri Packaging',
        invoiceNumber: 'PUR-001',
        itemCategory: 'bottles',
        quantity: 500,
        unitPrice: 4,
        gstAmount: 360,
        totalAmount: 2360,
        paidAmount: 1000,
        paymentMode: 'razorpay',
        purchaseDate: new Date(),
      });

      const paymentDoc = await Payment.create({
        companyId,
        subBrandId,
        productionRecordId: prodDoc._id,
        recordedBy: userId,
        amount: 3000,
        mode: 'razorpay',
        referenceNumber: 'pay_test_ref',
        razorpayOrderId: `order_${Date.now()}`,
        razorpayPaymentId: `pay_${Date.now()}`,
        status: 'cleared',
      });

      const readCompany = await Company.findById(companyId);
      const readUser = await User.findById(userId);
      const readProd = await ProductionRecord.findById(prodDoc._id);
      const userJson = readUser ? (readUser.toJSON() as Record<string, unknown>) : {};
      const prodJson = readProd ? (readProd.toJSON() as Record<string, unknown>) : {};

      await Payment.deleteOne({ _id: paymentDoc._id });
      await Purchase.deleteOne({ _id: purchaseDoc._id });
      await ProductionRecord.deleteOne({ _id: prodDoc._id });
      await Company.deleteOne({ _id: companyId });
      await User.deleteOne({ _id: userId });
      const afterDelete = await ProductionRecord.findById(prodDoc._id);

      return res.status(200).json({
        ok: true,
        readCompanyName: readCompany?.name ?? null,
        passwordHashExcluded: !('passwordHash' in userJson),
        productionCalculation: {
          quantity: prodJson.quantity,
          casesProducedVirtual: prodJson.casesProduced,
          unitPrice: prodJson.unitPrice,
          paidAmount: prodJson.paidAmount,
          totalAmount: prodJson.totalAmount,
          balanceAmount: prodJson.balanceAmount,
        },
        overpaymentRejectedOnUpdate,
        overpaymentMessage,
        purchaseBalanceAmount: purchaseDoc.balanceAmount,
        paymentModeVerified: paymentDoc.mode,
        deletedVerified: afterDelete === null,
        registeredModels: Object.keys(mongoose.models).sort(),
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Model test failed.',
      });
    }
  });

  app.post(
    '/api/dev/test-auth-subbrand',
    requireCsrf,
    requireAuth,
    requireRole(['admin']),
    async (req, res) => {
      if (process.env.NODE_ENV === 'production') {
        return res.status(404).json({ ok: false, error: 'Not found' });
      }
      try {
        await connectToMongo();
        const subBrand = await SubBrand.create({
          companyId: req.auth!.companyId,
          ownerId: req.auth!.userId,
          brandName: `Step3 Test Brand ${Date.now()}`,
          partnerContact: 'Test Partner',
          gstin: '27AABCS1429B1Z5',
          primarySku: '1L Mineral Bottle (12-pack)',
          monthlyQuotaCases: 5000,
          ratePerCase: 150,
          status: 'active',
        });
        return res.status(201).json({ ok: true, subBrandId: String(subBrand._id) });
      } catch (err) {
        return res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to create test sub-brand.',
        });
      }
    }
  );

  app.post(
    '/api/dev/test-auth-cleanup',
    requireCsrf,
    requireAuth,
    requireRole(['admin']),
    async (req, res) => {
      if (process.env.NODE_ENV === 'production') {
        return res.status(404).json({ ok: false, error: 'Not found' });
      }
      try {
        await connectToMongo();
        const companyId = req.auth!.companyId;
        await AuditLog.deleteMany({ companyId });
        await Notification.deleteMany({ companyId });
        await StockMovement.deleteMany({ companyId });
        await Purchase.deleteMany({ companyId });
        await InventoryItem.deleteMany({ companyId });
        await Payment.deleteMany({ companyId });
        await GstInvoice.deleteMany({ companyId });
        await ProductionRecord.deleteMany({ companyId });
        await SubBrand.deleteMany({ companyId });
        await User.deleteMany({ companyId });
        await Company.deleteOne({ _id: companyId });
        return res.status(200).json({ ok: true, cleanedCompanyId: companyId });
      } catch (err) {
        return res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to cleanup test records.',
        });
      }
    }
  );

  const setMediaHeaders = (res: express.Response) => {
    res.setHeader('Cache-Control', 'public, max-age=604800');
  };

  // Serve /images and uploaded /assets/aistudio with 7-day cache in all modes
  const publicDir = path.resolve(__dirname, 'public');
  app.use(
    '/images',
    express.static(path.join(publicDir, 'images'), { setHeaders: setMediaHeaders })
  );
  app.use(
    '/assets/aistudio',
    express.static(path.join(publicDir, 'assets/aistudio'), {
      setHeaders: setMediaHeaders,
    })
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        acceptRanges: true,
        setHeaders: (res, filePath) => {
          const normalized = filePath.split(path.sep).join('/');
          const ext = path.extname(filePath).toLowerCase();
          if (
            normalized.includes('/assets/aistudio/') ||
            normalized.includes('/images/') ||
            /\.(jpg|jpeg|png|gif|webp|avif)$/i.test(ext)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=604800');
            return;
          }
          if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            return;
          }
          if (ext === '.html') {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache');
        return res.sendFile(indexHtml);
      }
      return res.status(404).send('Build output not found.');
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[AquaPulse] Express server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
