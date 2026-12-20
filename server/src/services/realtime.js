// Real-Time Server-Sent Events (SSE) Broadcast Hub
// Mirrors Supabase Realtime postgres_changes when running in zero-config local mode.

const clients = new Set();

export function registerSseClient({ id, res, user }) {
  const client = { id, res, user };
  clients.add(client);

  res.write(`event: connected\n`);
  res.write(`data: ${JSON.stringify({ clientId: id, userId: user?.id || null, role: user?.role || null, ts: new Date().toISOString() })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(keepAlive);
      clients.delete(client);
    }
  }, 25000);

  return () => {
    clearInterval(keepAlive);
    clients.delete(client);
  };
}

export function broadcastEvent(eventType, payload = {}, target = {}) {
  const message = `event: ${eventType}\ndata: ${JSON.stringify({ ...payload, ts: new Date().toISOString() })}\n\n`;

  for (const client of clients) {
    try {
      const { userId, role } = target;
      if (userId && client.user?.id !== userId) continue;
      if (role && role !== 'all' && client.user?.role !== role && client.user?.role !== 'admin') continue;
      client.res.write(message);
    } catch {
      clients.delete(client);
    }
  }
}

export function getActiveConnectionsCount() {
  return clients.size;
}
