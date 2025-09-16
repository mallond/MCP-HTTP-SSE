// index.js — Plain Node.js HTTP + SSE demo (all memory resident)
// Run: node index.js  → open http://localhost:3000

const http = require('http');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;

// In-memory "connections" for SSE clients
const clients = new Set();
let nextEventId = 1;

/* NEW: simple in-memory metrics */
const metrics = {
  startedAt: Date.now(),
  opens: 0,
  closes: 0,
  userMessages: 0,
  ticks: 0,
  lastEvents: [], // newest first
  push(evt) {
    this.lastEvents.unshift({ at: new Date().toISOString(), ...evt });
    if (this.lastEvents.length > 25) this.lastEvents.pop();
  }
};

// Simple in-memory client page (served at "/")
const indexHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>SSE Echo Demo (All Memory Resident)</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    html,body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Ubuntu,Arial,sans-serif;margin:0;}
    header{padding:12px 16px;background:#111;color:#fff}
    main{padding:16px;max-width:800px;margin:0 auto}
    .row{display:flex;gap:8px;margin:8px 0}
    input[type=text]{flex:1;padding:10px;border:1px solid #ccc;border-radius:8px}
    button{padding:10px 14px;border:0;background:#0a7cff;color:#fff;border-radius:8px;cursor:pointer}
    button:disabled{opacity:.6;cursor:not-allowed}
    .log{margin-top:12px;border:1px solid #ddd;border-radius:8px;padding:12px;height:300px;overflow:auto;background:#fafafa}
    .badge{display:inline-block;padding:2px 8px;border-radius:999px;background:#eaeaea;margin-left:8px;font-size:12px}
    .ok{background:#d9f6df}
    .warn{background:#ffe7c2}
    .err{background:#ffd2d2}
    code{background:#f2f2f2;padding:2px 6px;border-radius:6px}
  </style>
</head>
<body>
  <header>
    <strong>HTTP / Server-Sent Events Demo</strong>
    <span id="status" class="badge warn">connecting…</span>
  </header>
  <main>
    <p>
      This page demonstrates SSE's <em>unidirectional</em> stream (server → client).
      To send data <em>to</em> the server, we use a normal <code>POST /send</code>.
    </p>

    <div class="row">
      <input id="msg" type="text" placeholder="Type a message to broadcast…" />
      <button id="sendBtn">Send</button>
    </div>

    <div class="log" id="log" aria-live="polite"></div>

    <p>
      CLI test:
      <br />
      <code>curl -N http://localhost:${PORT}/events</code>
      <br />
      <code>curl -X POST http://localhost:${PORT}/send -H "Content-Type: text/plain" --data "hello from curl"</code>
      <br/><br/>
      Dashboard (text): <code>curl http://localhost:${PORT}/dashboard</code><br/>
      Dashboard (json): <code>curl http://localhost:${PORT}/dashboard?json=1</code>
    </p>
  </main>

  <script>
    const log = document.getElementById('log');
    const statusEl = document.getElementById('status');
    const input = document.getElementById('msg');
    const sendBtn = document.getElementById('sendBtn');

    function addLine(text) {
      const p = document.createElement('div');
      p.textContent = text;
      log.appendChild(p);
      log.scrollTop = log.scrollHeight;
    }

    // Connect SSE
    let es;
    function connectSSE() {
      es = new EventSource('/events');
      es.onopen = () => { statusEl.textContent = 'connected'; statusEl.className = 'badge ok'; };
      es.onerror = () => { statusEl.textContent = 'connecting…'; statusEl.className = 'badge warn'; };
      es.onmessage = (evt) => {
        addLine(\`[event #\${evt.lastEventId || '?'}] \${evt.data}\`);
      };
    }
    connectSSE();

    // Send message via POST /send
    async function sendMessage() {
      const text = input.value.trim();
      if (!text) return;
      sendBtn.disabled = true;
      try {
        const res = await fetch('/send', {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: text
        });
        if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
        input.value = '';
      } catch (e) {
        statusEl.textContent = 'send failed';
        statusEl.className = 'badge err';
        addLine('[client] send error: ' + e.message);
      } finally {
        sendBtn.disabled = false;
        input.focus();
      }
    }

    sendBtn.addEventListener('click', sendMessage);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendMessage();
    });
  </script>
</body>
</html>`;

// Helper: write SSE event to a single client
function writeSSE(res, dataObj) {
  const id = String(nextEventId++);
  const data = typeof dataObj === 'string' ? dataObj : JSON.stringify(dataObj);
  res.write(`id: ${id}\n`);
  res.write(`data: ${data}\n\n`);
}

// Broadcast to all connected clients
function broadcast(payload) {
  for (const c of clients) {
    try { writeSSE(c.res, payload); } catch {}
  }
  // NEW: record activity counters
  if (payload && typeof payload === 'object') {
    if (payload.type === 'tick') metrics.ticks++;
    if (payload.type === 'user') metrics.userMessages++;
    metrics.push({ kind: payload.type || 'event', details: payload.message ?? null });
  } else {
    metrics.push({ kind: 'event', details: String(payload) });
  }
}

// Periodic demo tick to show unidirectional server→client flow
const TICK_MS = 5000; // every 5s
setInterval(() => {
  broadcast({ type: 'tick', at: new Date().toISOString() });
}, TICK_MS);

// HTTP server
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  // Serve the in-memory client page
  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(indexHtml);
    return;
  }

  // NEW: Simple dashboard (connections + activity)
  if (req.method === 'GET' && url.pathname === '/dashboard') {
    const uptimeSec = Math.floor((Date.now() - metrics.startedAt) / 1000);
    const payload = {
      now: new Date().toISOString(),
      uptimeSec,
      connections: clients.size,
      opens: metrics.opens,
      closes: metrics.closes,
      userMessages: metrics.userMessages,
      ticks: metrics.ticks,
      recent: metrics.lastEvents.slice(0, 10)
    };

    if (url.searchParams.get('json')) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(payload, null, 2));
    }

    // plain text (simple)
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    const lines = [
      `now:           ${payload.now}`,
      `uptime(sec):   ${payload.uptimeSec}`,
      `connections:   ${payload.connections}`,
      `opens:         ${payload.opens}`,
      `closes:        ${payload.closes}`,
      `userMessages:  ${payload.userMessages}`,
      `ticks:         ${payload.ticks}`,
      `recent(10):`
    ];
    payload.recent.forEach((e, i) => {
      lines.push(`  ${i + 1}. ${e.at}  kind=${e.kind}${e.details ? `  details=${JSON.stringify(e.details)}` : ''}`);
    });
    return res.end(lines.join('\n'));
  }

  // SSE endpoint
  if (req.method === 'GET' && url.pathname === '/events') {
    // SSE headers
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      // Tip: same-origin so no CORS needed; add if you split origins:
      // 'Access-Control-Allow-Origin': '*',
    });

    // Send a welcome event and remember client
    writeSSE(res, { type: 'hello', note: 'SSE connected' });

    const client = { res };
    clients.add(client);
    metrics.opens++;
    metrics.push({ kind: 'open' });

    // Heartbeat to keep proxies happy
    const hb = setInterval(() => res.write(': heartbeat\n\n'), 15000);
    req.on('close', () => {
      clearInterval(hb);
      clients.delete(client);
      metrics.closes++;
      metrics.push({ kind: 'close' });
    });
    return;
  }

  // Accept messages via POST /send (text/plain or JSON)
  if (req.method === 'OPTIONS' && url.pathname === '/send') {
    // Minimal CORS preflight support if you later split origins
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  if (req.method === 'POST' && url.pathname === '/send') {
    try {
      const chunks = [];
      for await (const ch of req) chunks.push(ch);
      const raw = Buffer.concat(chunks).toString('utf8').trim();

      let message = '';
      if (req.headers['content-type']?.startsWith('application/json')) {
        const obj = JSON.parse(raw || '{}');
        message = typeof obj.message === 'string' ? obj.message : '';
      } else {
        message = raw;
      }

      if (!message) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Empty message' }));
      }

      // Broadcast to all SSE clients
      broadcast({ type: 'user', message, at: new Date().toISOString() });

      res.writeHead(202, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: true }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Bad request', detail: String(err) }));
    }
  }

  // Fallback 404
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

server.listen(PORT, () => {
  console.log(`SSE demo running: http://localhost:${PORT}`);
  console.log(`SSE stream:      http://localhost:${PORT}/events`);
  console.log(`Dashboard:       http://localhost:${PORT}/dashboard   (or add ?json=1)`);
});
