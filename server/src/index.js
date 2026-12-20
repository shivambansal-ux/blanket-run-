import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { getDb } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { errorHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import inventoryRoutes from './routes/inventory.js';
import shelterRoutes from './routes/shelters.js';
import taskRoutes from './routes/tasks.js';
import notificationRoutes from './routes/notifications.js';
import mapRoutes from './routes/map.js';
import userRoutes from './routes/users.js';
import streamRoutes from './routes/stream.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Initialize DB & auto-seed sample data on first launch
getDb();
const seedRes = seedDatabase({ reset: false });
if (seedRes.seeded) {
  console.log('[DB] Auto-seeded realistic demo data (5 collection points, 8 shelters, 15 volunteers, 30 bundles).');
}

const app = express();

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    if (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:') || origin === env.clientOrigin) {
      return cb(null, true);
    }
    return cb(null, true);
  },
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'BLANKET RUN API',
    mode: env.isSupabaseConfigured ? 'supabase' : 'local_sqlite_sse',
    timestamp: new Date().toISOString()
  });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/shelters', shelterRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/map', mapRoutes);
app.use('/api/users', userRoutes);
app.use('/api/stream', streamRoutes);

// Serve built frontend in production if present
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API endpoint not found.' });
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use(errorHandler);

app.listen(env.port, () => {
  console.log(`BLANKET RUN API listening on http://localhost:${env.port}`);
  console.log(`Database mode: ${env.isSupabaseConfigured ? 'Supabase/PostgreSQL' : 'Local ACID SQLite (WAL + BEGIN IMMEDIATE)'}`);
});
