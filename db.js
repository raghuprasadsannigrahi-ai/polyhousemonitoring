const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');

function openDb(dbPath) {
  return new sqlite3.Database(dbPath);
}

function initDb(dbPath) {
  return new Promise((resolve, reject) => {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const db = openDb(dbPath);
    db.serialize(() => {
      db.run(
        `CREATE TABLE IF NOT EXISTS plants (
          id INTEGER PRIMARY KEY,
          name TEXT,
          min_temp REAL,
          max_temp REAL,
          min_humidity REAL,
          max_humidity REAL,
          light_required TEXT,
          notes TEXT
        )`
      );

      db.get('SELECT COUNT(1) as c FROM plants', (err, row) => {
        if (err) {
          db.close();
          return reject(err);
        }
        if (row.c === 0) {
          const stmt = db.prepare('INSERT INTO plants (name, min_temp, max_temp, min_humidity, max_humidity, light_required, notes) VALUES (?,?,?,?,?,?,?)');
          const sample = [
            ['Tomato', 18, 30, 60, 80, 'Full sun', 'Prefers daytime temps around 24°C'],
            ['Lettuce', 10, 24, 50, 70, 'Partial sun', 'Cool-season crop'],
            ['Cucumber', 18, 28, 70, 90, 'Full sun', 'High humidity beneficial'],
            ['Bell Pepper', 20, 30, 60, 80, 'Full sun', 'Warmth-loving']
          ];
          for (const s of sample) stmt.run(...s);
          stmt.finalize(() => { db.close(); resolve(); });
        } else {
          db.close();
          resolve();
        }
      });
    });
  });
}

function searchPlants(query) {
  return new Promise((resolve, reject) => {
    const dbPath = path.join(__dirname, 'data', 'plants.db');
    const db = openDb(dbPath);
    const q = `%${query}%`;
    db.all('SELECT id, name, min_temp, max_temp, min_humidity, max_humidity, light_required, notes FROM plants WHERE name LIKE ? OR notes LIKE ? LIMIT 50', [q, q], (err, rows) => {
      db.close();
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

module.exports = { initDb, searchPlants };
