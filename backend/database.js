const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'database', 'offers.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    original_price REAL NOT NULL,
    discounted_price REAL NOT NULL,
    discount_code TEXT,
    category_id INTEGER,
    expiry_date TEXT,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id)
  );
`);

const categoryCount = db.prepare('SELECT COUNT(*) as count FROM categories').get();
if (categoryCount.count === 0) {
  const insert = db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)');
  insert.run('General', 'General offers and deals');
  insert.run('Electronics', 'Electronic gadgets and devices');
  insert.run('Fashion', 'Clothing and accessories');
  insert.run('Food', 'Food and dining deals');
}

const offerCount = db.prepare('SELECT COUNT(*) as count FROM offers').get();
if (offerCount.count === 0) {
  const insert = db.prepare(`
    INSERT INTO offers (title, description, original_price, discounted_price, discount_code, category_id, expiry_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insert.run('Summer Sale 50% Off', 'Amazing summer discounts on all items', 100, 50, 'SUMMER50', 1, '2026-06-30');
  insert.run('Laptop Deal', 'High-performance laptop at great price', 999, 799, 'LAPTOP20', 2, '2026-05-15');
  insert.run('New Collection', 'Fresh fashion arrivals with discount', 150, 90, 'NEW20', 3, '2026-04-30');
}

module.exports = db;