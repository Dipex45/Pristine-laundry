import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { api, apiErrors } from './api';
import { paystackWebhook } from './moneyRoutes';
import { loadUser } from './auth';
import { setupDatabase } from './db/setup';
import { seed } from './db/seed';
import { prisma } from './db/client';
import { startEmailOutbox } from './updates';

const isProd = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT) || 3000;

async function main() {
  const embedded = await setupDatabase();
  await seed();

  const app = express();
  const httpServer = http.createServer(app);
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: isProd
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
              fontSrc: ["'self'", 'https://fonts.gstatic.com'],
              imgSrc: ["'self'", 'data:', 'blob:'],
              connectSrc: ["'self'"],
              frameSrc: ['https://www.google.com', 'https://www.openstreetmap.org'],
            },
          }
        : false,
    }),
  );
  // Paystack webhooks need the exact raw body to check the signature, so this comes
  // before the JSON parser.
  app.post('/api/v1/webhooks/paystack', express.raw({ type: '*/*', limit: '1mb' }), (req, res, next) => paystackWebhook(req, res).catch(next));
  app.use(express.json({ limit: '200kb' }));
  app.use('/api', loadUser);
  app.use('/api/v1', api);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use('/api', apiErrors);

  if (isProd) {
    const dist = path.resolve(process.cwd(), 'dist');
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    const { createServer } = await import('vite');
    // Live reload runs on the same port as the site.
    const vite = await createServer({ server: { middlewareMode: true, hmr: { server: httpServer } }, appType: 'spa' });
    app.use(vite.middlewares);
  }

  startEmailOutbox();
  const server = httpServer.listen(port, () => console.log(`Pristine Laundry running on http://localhost:${port}`));

  const shutdown = async () => {
    server.close();
    await prisma.$disconnect();
    if (embedded) await embedded.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
