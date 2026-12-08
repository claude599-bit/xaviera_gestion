import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { db } from './src/db/index.ts';
import { hotelSettings } from './src/db/schema.ts';
import { DEFAULT_SEED_BATCH_ID, seedValidationDataset } from './src/db/seedValidation.ts';
import { requireAuth } from './src/middleware/auth.ts';
import { cockpitStructureRouter } from './src/server/routes/cockpitAndStructure.ts';
import { pmsCrmRouter } from './src/server/routes/pmsAndCrm.ts';
import { operationsRouter } from './src/server/routes/operations.ts';
import { commercialBackofficeRouter } from './src/server/routes/commercialAndBackoffice.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let bootstrapPromise: Promise<void> | null = null;
let bootstrapDone = false;

async function ensureLazyValidationBootstrap() {
  if (bootstrapDone) return;
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      try {
        const existing = await db.select({ id: hotelSettings.id }).from(hotelSettings).limit(1);
        if (existing.length === 0) {
          await seedValidationDataset(DEFAULT_SEED_BATCH_ID);
        }
        bootstrapDone = true;
      } catch (err) {
        console.error('Lazy bootstrap failed:', err);
        bootstrapPromise = null;
      }
    })();
  }
  await bootstrapPromise;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '4mb' }));

  // Lightweight health check without DB probe on startup
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'xaviera-gestion', timestamp: new Date().toISOString() });
  });

  // Protected API routes with lazy DB bootstrap + Firebase Auth + RBAC
  app.use(
    '/api',
    async (_req, _res, next) => {
      await ensureLazyValidationBootstrap();
      next();
    },
    requireAuth,
    cockpitStructureRouter,
    pmsCrmRouter,
    operationsRouter,
    commercialBackofficeRouter
  );

  // Unknown API routes return JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Point de terminaison API introuvable.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Xaviera Gestion server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
