const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
// default 500MB unless MAX_STORAGE_BYTES env provided
const MAX_BYTES = parseInt(process.env.MAX_STORAGE_BYTES || String(500 * 1024 * 1024), 10); // default 500MB

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function sensorsFilenameForNow() {
  const d = new Date();
  const name = `sensors-${d.getUTCFullYear()}-${(d.getUTCMonth()+1)
    .toString().padStart(2,'0')}-${d.getUTCDate().toString().padStart(2,'0')}-${d.getUTCHours()}.jsonl`;
  return path.join(DATA_DIR, name);
}

async function appendSensorRecord(obj) {
  const file = sensorsFilenameForNow();
  const line = JSON.stringify(obj) + '\n';
  return fs.promises.appendFile(file, line, 'utf8');
}

function dirSizeBytes() {
  const files = fs.readdirSync(DATA_DIR).map(f => path.join(DATA_DIR, f));
  let total = 0;
  for (const f of files) {
    try {
      total += fs.statSync(f).size;
    } catch (e) {}
  }
  return total;
}

function storageStatus() {
  const total = dirSizeBytes();
  return { total, maxBytes: MAX_BYTES };
}

function ensureRotation() {
  // Delete oldest files until total size <= MAX_BYTES
  try {
    let files = fs.readdirSync(DATA_DIR).map(f => ({
      name: f,
      path: path.join(DATA_DIR, f),
      mtime: fs.statSync(path.join(DATA_DIR, f)).mtimeMs,
      size: fs.statSync(path.join(DATA_DIR, f)).size
    }));
    files.sort((a,b) => a.mtime - b.mtime);
    let total = files.reduce((s,f) => s + f.size, 0);
    while (total > MAX_BYTES && files.length > 0) {
      const oldest = files.shift();
      try {
        fs.unlinkSync(oldest.path);
        total -= oldest.size;
        console.log('Rotated out', oldest.name);
      } catch (err) {
        console.error('Failed to delete', oldest.path, err);
        break;
      }
    }
  } catch (err) {
    console.error('rotation error', err);
  }
}

module.exports = { appendSensorRecord, ensureRotation, DATA_DIR, storageStatus };
