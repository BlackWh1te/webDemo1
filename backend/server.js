const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const isDevelopment = process.env.NODE_ENV !== 'production';

const RATE_LIMIT_WINDOW = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 100;
const rateLimitMap = new Map();

function rateLimitMiddleware(req, res, next) {
  if (isDevelopment) {
    return next();
  }
  
  const ip = req.ip || req.connection.remoteAddress;
  const now = Date.now();
  
  if (!rateLimitMap.has(ip)) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return next();
  }
  
  const record = rateLimitMap.get(ip);
  if (now > record.resetTime) {
    record.count = 1;
    record.resetTime = now + RATE_LIMIT_WINDOW;
    return next();
  }
  
  if (record.count >= RATE_LIMIT_MAX) {
    return res.status(429).json({ error: 'Too many requests' });
  }
  
  record.count++;
  next();
}

function sanitizeInput(str, maxLength = 200) {
  if (typeof str !== 'string') return '';
  return str
    .slice(0, maxLength)
    .replace(/[<>]/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+=/gi, '')
    .trim();
}

function validateNumber(value, min = 0, max = Infinity) {
  const num = parseFloat(value);
  if (isNaN(num) || num < min || num > max) return null;
  return num;
}

function validateId(id) {
  const num = parseInt(id, 10);
  if (isNaN(num) || num <= 0 || num > Number.MAX_SAFE_INTEGER) return null;
  return num;
}

app.use(rateLimitMiddleware);
app.use(cors({
  origin: isDevelopment ? '*' : process.env.ALLOWED_ORIGIN,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type']
}));
app.use(express.json({ limit: '10kb', strict: true }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
app.use(express.static(path.join(__dirname, '..', 'public'), {
  maxAge: isDevelopment ? '0' : '1d',
  etag: true,
  lastModified: true
}));

app.get('/', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.use((req, res, next) => {
  const requestId = crypto.randomBytes(8).toString('hex');
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.removeHeader('X-Powered-By');
  if (!isDevelopment) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  req.requestId = requestId;
  next();
});

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (!isDevelopment && res.statusCode >= 400) {
      console.log(`[${req.requestId}] ${req.method} ${req.url} ${res.statusCode} ${duration}ms`);
    }
  });
  next();
});

app.get('/api/offers', (req, res) => {
  try {
    const offers = db.prepare(`
      SELECT id, title, description, original_price, discounted_price, 
             discount_code, expiry_date, is_active, created_at, category_name
      FROM (
        SELECT o.id, o.title, o.description, o.original_price, o.discounted_price, 
               o.discount_code, o.expiry_date, o.is_active, o.created_at, c.name as category_name
        FROM offers o
        LEFT JOIN categories c ON o.category_id = c.id
        WHERE o.is_active = 1
        ORDER BY o.created_at DESC
        LIMIT 100
      )
    `).all();
    res.json(offers);
  } catch (error) {
    console.error(`[${req.requestId}] GET /api/offers error:`, error.message);
    res.status(500).json({ error: 'Failed to fetch offers' });
  }
});

app.get('/api/categories', (req, res) => {
  try {
    const categories = db.prepare('SELECT id, name, description FROM categories ORDER BY name').all();
    res.json(categories);
  } catch (error) {
    console.error(`[${req.requestId}] GET /api/categories error:`, error.message);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

app.post('/api/offers', (req, res) => {
  try {
    const { title, description, original_price, discounted_price, discount_code, category_id, expiry_date } = req.body;
    
    const titleSanitized = sanitizeInput(title, 200);
    if (!titleSanitized || titleSanitized.length < 3) {
      return res.status(400).json({ error: 'Title is required (min 3 characters)' });
    }
    
    const descriptionSanitized = sanitizeInput(description, 1000);
    
    const originalPrice = validateNumber(original_price, 0.01, 1000000);
    const discountedPrice = validateNumber(discounted_price, 0.01, 1000000);
    
    if (!originalPrice || !discountedPrice) {
      return res.status(400).json({ error: 'Valid prices are required' });
    }
    
    if (discountedPrice >= originalPrice) {
      return res.status(400).json({ error: 'Discounted price must be less than original price' });
    }
    
    const discountCodeSanitized = sanitizeInput(discount_code, 20);
    const categoryId = category_id ? validateId(category_id) : null;
    
    const result = db.prepare(`
      INSERT INTO offers (title, description, original_price, discounted_price, discount_code, category_id, expiry_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(titleSanitized, descriptionSanitized, originalPrice, discountedPrice, discountCodeSanitized || null, categoryId, expiry_date);
    
    res.status(201).json({ id: result.lastInsertRowid, message: 'Offer created successfully' });
  } catch (error) {
    console.error(`[${req.requestId}] POST /api/offers error:`, error.message);
    res.status(500).json({ error: 'Failed to create offer' });
  }
});

app.put('/api/offers/:id', (req, res) => {
  try {
    const id = validateId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid offer ID' });
    }
    
    const { title, description, original_price, discounted_price, discount_code, category_id, expiry_date, is_active } = req.body;
    
    const titleSanitized = title ? sanitizeInput(title, 200) : null;
    const descriptionSanitized = description ? sanitizeInput(description, 1000) : null;
    const originalPrice = original_price ? validateNumber(original_price, 0.01, 1000000) : null;
    const discountedPrice = discount_price ? validateNumber(discounted_price, 0.01, 1000000) : null;
    const discountCodeSanitized = discount_code ? sanitizeInput(discount_code, 20) : null;
    const categoryId = category_id ? validateId(category_id) : null;
    const isActive = is_active !== undefined ? (is_active ? 1 : 0) : null;
    
    if ((originalPrice !== null || discountedPrice !== null) && originalPrice && discountedPrice) {
      if (discountedPrice >= originalPrice) {
        return res.status(400).json({ error: 'Discounted price must be less than original price' });
      }
    }
    
    db.prepare(`
      UPDATE offers
      SET title = COALESCE(?, title),
          description = COALESCE(?, description),
          original_price = COALESCE(?, original_price),
          discounted_price = COALESCE(?, discounted_price),
          discount_code = COALESCE(?, discount_code),
          category_id = COALESCE(?, category_id),
          expiry_date = COALESCE(?, expiry_date),
          is_active = COALESCE(?, is_active)
      WHERE id = ?
    `).run(titleSanitized, descriptionSanitized, originalPrice, discountedPrice, discountCodeSanitized, categoryId, expiry_date, isActive, id);
    
    res.json({ message: 'Offer updated successfully' });
  } catch (error) {
    console.error(`[${req.requestId}] PUT /api/offers error:`, error.message);
    res.status(500).json({ error: 'Failed to update offer' });
  }
});

app.delete('/api/offers/:id', (req, res) => {
  try {
    const id = validateId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid offer ID' });
    }
    
    const result = db.prepare('DELETE FROM offers WHERE id = ?').run(id);
    
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Offer not found' });
    }
    
    res.json({ message: 'Offer deleted successfully' });
  } catch (error) {
    console.error(`[${req.requestId}] DELETE /api/offers error:`, error.message);
    res.status(500).json({ error: 'Failed to delete offer' });
  }
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'admin', 'index.html'));
});

app.get('/offers', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'offers.html'));
});

app.get('/about', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'about.html'));
});

app.get('/categories', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'about.html'));
});

app.get('/contact', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'about.html'));
});

app.get('/faq', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'about.html'));
});

app.get('/privacy', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'about.html'));
});

app.get('/terms', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'about.html'));
});

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, next) => {
  console.error(`[${req.requestId}] Unhandled error:`, err);
  res.status(500).json({ error: 'Internal server error' });
});

setInterval(() => {
  const now = Date.now();
  for (const [ip, record] of rateLimitMap) {
    if (now > record.resetTime) {
      rateLimitMap.delete(ip);
    }
  }
}, RATE_LIMIT_WINDOW);

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log(`Admin panel at http://localhost:${PORT}/admin`);
});