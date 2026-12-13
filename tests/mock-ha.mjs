// Servidor simulado de Home Assistant (solo pruebas): REST (/api/, /api/states, /api/services) y WebSocket (/api/websocket).
// Uso en tests: const ha = await startMockHa({ token: 'tok', states }); ... await ha.stop();
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function frame(text) {
  const p = Buffer.from(text);
  const head = p.length < 126 ? Buffer.from([0x81, p.length]) : Buffer.from([0x81, 126, p.length >> 8, p.length & 255]);
  return Buffer.concat([head, p]);
}

function decode(buf) {
  // Mensajes de cliente pequeños, enmascarados.
  if (buf.length < 6) return null;
  const op = buf[0] & 15;
  if (op === 8) return { close: true };
  let len = buf[1] & 127;
  let off = 2;
  if (len === 126) {
    len = buf.readUInt16BE(2);
    off = 4;
  }
  const mask = buf.subarray(off, off + 4);
  const data = Buffer.from(buf.subarray(off + 4, off + 4 + len));
  for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
  return { text: data.toString('utf8'), used: off + 4 + len };
}

export async function startMockHa({ token = 'test-token', states = [], rooms = {} } = {}) {
  const sockets = new Set();
  const calls = [];
  let current = states.map((s) => ({ ...s }));
  const send = (sock, obj) => sock.write(frame(JSON.stringify(obj)));
  const authorized = (req) => req.headers.authorization === `Bearer ${token}`;

  const server = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    if (!authorized(req)) return res.writeHead(401).end('{"message":"401: Unauthorized"}');
    const json = (obj, code = 200) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(obj));
    if (req.url === '/api/') return json({ message: 'API running.' });
    if (req.url === '/api/states') return json(current);
    if (req.url === '/api/template' && req.method === 'POST') return res.writeHead(200, { 'Content-Type': 'text/plain' }).end(JSON.stringify(rooms));
    const m = req.url.match(/^\/api\/services\/(\w+)\/(\w+)$/);
    if (m && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const data = body ? JSON.parse(body) : {};
        calls.push({ domain: m[1], service: m[2], data });
        ha.applyService(m[1], m[2], data);
        json([]);
      });
      return;
    }
    json({ message: 'not found' }, 404);
  });

  server.on('upgrade', (req, sock) => {
    if (req.url !== '/api/websocket') return sock.destroy();
    const key = createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64');
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n`);
    sockets.add(sock);
    sock.on('close', () => sockets.delete(sock));
    sock.on('error', () => {});
    send(sock, { type: 'auth_required', ha_version: 'mock' });
    sock.on('data', (chunk) => {
      let buf = chunk;
      while (buf.length) {
      const f = decode(buf);
      if (!f || f.close) return sock.end();
      buf = buf.subarray(f.used);
      const msg = JSON.parse(f.text);
      if (msg.type === 'auth') send(sock, msg.access_token === token ? { type: 'auth_ok', ha_version: 'mock' } : { type: 'auth_invalid', message: 'Invalid access token' });
      else if (msg.type === 'subscribe_events') send(sock, { id: msg.id, type: 'result', success: true, result: null });
      else if (msg.type === 'get_states') send(sock, { id: msg.id, type: 'result', success: true, result: current });
      }
    });
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const ha = {
    url: `http://127.0.0.1:${server.address().port}`,
    token,
    calls,
    get states() {
      return current;
    },
    /** Cambia una entidad y avisa por WebSocket a los clientes conectados. */
    setState(entity_id, state, attributes) {
      const old = current.find((s) => s.entity_id === entity_id);
      const next = { entity_id, state, attributes: attributes ?? old?.attributes ?? {} };
      current = current.filter((s) => s.entity_id !== entity_id).concat(next);
      for (const s of sockets) send(s, { id: 1, type: 'event', event: { event_type: 'state_changed', data: { entity_id, new_state: next } } });
    },
    /** Efecto mínimo de servicios para que los controles se reflejen en el estado. */
    applyService(domain, service, data) {
      const id = data.entity_id;
      const cur = current.find((s) => s.entity_id === id);
      if (!cur) return;
      if (service === 'turn_on') ha.setState(id, 'on', { ...cur.attributes, ...Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'entity_id')) });
      else if (service === 'turn_off') ha.setState(id, 'off');
      else if (service === 'set_temperature') ha.setState(id, cur.state, { ...cur.attributes, temperature: data.temperature });
      else if (service === 'set_hvac_mode') ha.setState(id, data.hvac_mode);
      else if (service === 'set_fan_mode') ha.setState(id, cur.state, { ...cur.attributes, fan_mode: data.fan_mode });
    },
    dropSockets() {
      for (const s of sockets) s.destroy();
    },
    stop() {
      ha.dropSockets();
      server.closeAllConnections?.();
      return new Promise((r) => server.close(r));
    },
  };
  return ha;
}
