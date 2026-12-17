import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { connectToMongo, getMongoStatus } from './server/db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Attempt MongoDB Atlas connection on server startup (server-only)
  try {
    await connectToMongo();
  } catch {
    // Error logged in connectToMongo; /api/health reports live disconnected state (503)
  }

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

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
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
