# Polyhouse management prototype

This repository contains a minimal cross-platform IoT prototype for polyhouse management.

Components:
- `server/` - Node.js backend that connects to an MQTT broker, logs sensor data with FIFO rotation, provides a plant DB search API, and serves a static dashboard.
- `server/public/` - Static frontend (HTML/JS/CSS) that displays real-time data, comparative differentials, toggle controls for actuators, and a searchable plant DB.

Quick start (local):

1. Install dependencies:

```bash
cd "server"
npm install
```

2. Start a local MQTT broker (recommended):
- On Windows, install Mosquitto or use Docker: `docker run -it -p 1883:1883 eclipse-mosquitto`

3. Start the server:

```bash
npm start
```

4. (Optional) Start the simulator to publish fake sensor data:

```bash
npm run sim
```

5. Open `http://localhost:3000` in your browser.

Notes:
- Storage rotation keeps total logged sensor files under 10GB (configurable with `MAX_STORAGE_BYTES`). Uses FIFO deletion of oldest files.
- Control commands are published to `polyhouse/control/<device>` topics as JSON payloads `{ "state": "on" }`.
- Plant DB is a small SQLite database seeded with samples and searchable at `/plants?q=...`.
