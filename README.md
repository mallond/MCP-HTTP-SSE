

# HTTP + SSE Demo (All Memory Resident)

## What is this?

A **plain Node.js demo** showing how to use **Server-Sent Events (SSE)**:

* SSE streams **server → client** messages over HTTP.
* Clients stay connected, receiving updates in real-time.
* Everything here is **memory resident**: no files, no databases.

---

## Why is this powerful?

* **Simplicity:** SSE is just HTTP — no WebSocket handshake, no extra libraries.
* **Unidirectional clarity:** The server pushes updates; the client just listens.
* **Learning value:** Shows how to:

  * Hold live client connections.
  * Broadcast messages.
  * Track metrics like uptime, connections, and activity.
* **Transparency:** A `/dashboard` route gives visibility into what’s happening.

---

## Key Concepts

### 1. SSE Connections

* Clients connect to `/events`.
* The server holds their connection open.
* Messages are sent in plain text using the SSE format.

### 2. Broadcasting

* `broadcast()` pushes messages to **all connected clients**.
* Examples:

  * User messages (`POST /send`).
  * Periodic “tick” events every 5 seconds.
  * Connection open/close events.

### 3. Dashboard

* `/dashboard` shows:

  * Active connections
  * Opens & closes
  * User messages sent
  * Tick counts
  * Recent events (last 10)
* Available as **plain text** or **JSON** (`/dashboard?json=1`).

### 4. In-Memory Metrics

* Tracks session stats:

  * When server started
  * Counters for messages & ticks
  * Last 25 events (rolling log)

### 5. Client Page

* Served at `/` (built into memory).
* Lets you:

  * See live updates from `/events`.
  * Send messages via `POST /send`.

---

## How to Run

```bash
node index.js
```

Then open:

* Client UI → [http://localhost:3000](http://localhost:3000)
* Event stream → [http://localhost:3000/events](http://localhost:3000/events)
* Dashboard → [http://localhost:3000/dashboard](http://localhost:3000/dashboard)

CLI test:

```bash
# Watch events
curl -N http://localhost:3000/events

# Send a message
curl -X POST http://localhost:3000/send \
     -H "Content-Type: text/plain" \
     --data "hello from curl"
```

---

## Learning Takeaways

* SSE is **old but underused** tech — perfect for real-time updates where only the server talks.
* It avoids the **complexity of WebSockets** when you don’t need two-way streaming.
* Good exercise in:

  * HTTP basics
  * Managing client sets
  * Tracking metrics
  * Broadcasting state

---

Want me to also make a **diagram-style visualization** (boxes/arrows) showing the flow:
`Client → /send → Server → /events → All Clients` — so this README doubles as a quick teaching aid?



RESOURCES:
📄 Guide/walkthrough (with MCP prompt example): https://github.com/theNetworkChuck/do...

🐳 Docker Desktop Install Docs: https://docs.docker.com/desktop

🤖 Model Context Protocol Official Site (Anthropic): https://modelcontextprotocol.io

🐙 Docker MCP Gateway (github): https://github.com/docker/mcp-gateway