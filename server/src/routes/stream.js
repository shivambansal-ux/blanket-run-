import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getActiveConnectionsCount, registerSseClient } from '../services/realtime.js';
import { generateId } from '../utils/crypto.js';

const router = Router();

router.get('/events', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const cleanup = registerSseClient({
    id: generateId('sse'),
    res,
    user: req.safeUser
  });

  req.on('close', () => {
    cleanup();
    res.end();
  });
});

router.get('/status', (req, res) => {
  res.json({ connected_clients: getActiveConnectionsCount() });
});

export default router;
