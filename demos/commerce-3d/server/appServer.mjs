import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORT = Number(process.env.PORT || 4343);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_FILE = path.resolve(process.cwd(), '.data/store.json');
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const PRODUCTS = [
  {
    "id": "prod-1",
    "label": "AeroChrono Titanium Watch",
    "colorHex": "#00f3ff",
    "sku": "XDN-W100",
    "price": 349,
    "category": "Wearables",
    "stock": 18,
    "finish": "Cyan Anodized"
  },
  {
    "id": "prod-2",
    "label": "Helios Spatial XR Visor",
    "colorHex": "#a855f7",
    "sku": "XDN-XR20",
    "price": 799,
    "category": "Spatial XR",
    "stock": 9,
    "finish": "Violet Carbon"
  },
  {
    "id": "prod-3",
    "label": "Pulse Acoustic Core",
    "colorHex": "#10b981",
    "sku": "XDN-AU08",
    "price": 229,
    "category": "Audio",
    "stock": 27,
    "finish": "Emerald Ceramic"
  },
  {
    "id": "prod-4",
    "label": "Vertex Studio Control Dock",
    "colorHex": "#f59e0b",
    "sku": "XDN-DK04",
    "price": 169,
    "category": "Accessories",
    "stock": 34,
    "finish": "Solar Gold"
  }
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

function loadStore() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const initial = { orders: [], users: [], updatedAt: new Date().toISOString() };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function saveStore(store) {
  store.updatedAt = new Date().toISOString();
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin) {
    if (!isAllowedOrigin(origin)) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Origin not allowed' }));
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.end();
    return;
  }

  const reqPath = (req.url || '/').split('?')[0];
  if (reqPath === '/api/health') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, app: "complete-3d-e-commerce-experience", products: PRODUCTS.length }));
    return;
  }
  if (reqPath === '/api/products' && req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ products: PRODUCTS }));
    return;
  }
  if (reqPath === '/api/orders' && req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ orders: loadStore().orders }));
    return;
  }
  if (reqPath === '/api/orders' && req.method === 'POST') {
    let body = '';
    let size = 0;
    let rejected = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        rejected = true;
        res.statusCode = 413;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Payload too large' }));
        req.destroy();
        return;
      }
      body += chunk;
    });
    req.on('end', () => {
      if (rejected) return;
      try {
        const parsed = JSON.parse(body || '{}');
        if (!Array.isArray(parsed.items) || parsed.items.length === 0 || typeof parsed.total !== 'number') {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'items array and numeric total are required' }));
          return;
        }
        const store = loadStore();
        const order = {
          orderId: 'ord-' + Date.now(),
          customer: typeof parsed.customer === 'string' && parsed.customer.trim() ? parsed.customer.trim().slice(0, 80) : 'Guest Buyer',
          items: parsed.items,
          total: parsed.total,
          createdAt: new Date().toISOString(),
        };
        store.orders.unshift(order);
        saveStore(store);
        res.statusCode = 201;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ orderId: order.orderId, order }));
      } catch {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
      }
    });
    return;
  }

  if (fs.existsSync(DIST_DIR) && req.method === 'GET' && !reqPath.startsWith('/api/')) {
    const clean = reqPath === '/' ? '/index.html' : reqPath;
    const candidate = path.resolve(DIST_DIR, '.' + clean);
    const prefix = DIST_DIR.endsWith(path.sep) ? DIST_DIR : DIST_DIR + path.sep;
    const target = candidate.startsWith(prefix) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? candidate
      : path.join(DIST_DIR, 'index.html');
    const ext = path.extname(target);
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    fs.createReadStream(target).pipe(res);
    return;
  }

  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ error: 'Not found' }));
});

if (import.meta.url === 'file://' + process.argv[1]) {
  server.listen(PORT, HOST, () => {
    console.log('complete-3d-e-commerce-experience API listening on http://' + HOST + ':' + PORT);
  });
}

export { server };
