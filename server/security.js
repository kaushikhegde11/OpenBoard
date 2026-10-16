import crypto from 'node:crypto';
import os from 'node:os';

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);
export const isLoopback = (host) => LOOPBACK.has(String(host).replace(/^\[|\]$/g, ''));

// Host names this server answers to. Anything else is refused, which blocks DNS-rebinding attacks
// where a web page you visit points its own domain at 127.0.0.1 to reach OpenBoard.
export function allowedHostnames({ host, extra = '' }) {
  const names = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
  if (host && !['0.0.0.0', '::'].includes(host)) names.add(host);
  if (['0.0.0.0', '::'].includes(host)) {
    // Listening on every interface: allow this machine's own name and LAN addresses.
    names.add(os.hostname().toLowerCase());
    names.add(`${os.hostname().toLowerCase()}.local`);
    for (const list of Object.values(os.networkInterfaces())) {
      for (const a of list || []) names.add(a.family === 'IPv6' ? `[${a.address}]` : a.address);
    }
  }
  for (const n of extra.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) names.add(n);
  return names;
}

const hostnameOf = (hostHeader = '') => {
  const h = hostHeader.toLowerCase();
  return h.startsWith('[') ? h.slice(0, h.indexOf(']') + 1) : h.split(':')[0];
};

export function hostGuard(names) {
  return (req, res, next) => {
    if (names.has(hostnameOf(req.headers.host))) return next();
    res.status(421).type('text/plain').send('This host name is not allowed. Add it to OPENBOARD_ALLOWED_HOSTS if it is yours.');
  };
}

// State-changing requests must come from OpenBoard's own pages (blocks cross-site request forgery).
export function originGuard(names) {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (!origin) return next(); // non-browser clients (curl) send no Origin
    try {
      const u = new URL(origin);
      const host = u.hostname.includes(':') ? `[${u.hostname}]` : u.hostname;
      if (names.has(host.toLowerCase())) return next();
    } catch { /* malformed origin */ }
    res.status(403).json({ error: 'Cross-site request refused' });
  };
}

// Baseline browser protections for every response.
export function securityHeaders({ isProd }) {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  return (_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    });
    // The dev server injects inline scripts for hot reload, so the strict policy applies to production builds.
    if (isProd) res.set('Content-Security-Policy', csp);
    next();
  };
}

// Images are user content. A sandboxed, script-free policy means an uploaded SVG can't run code
// even when opened directly in the browser.
export function mediaHeaders(_req, res, next) {
  res.set('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox");
  next();
}

// Optional passcode (HTTP Basic auth, any user name). Required before exposing OpenBoard beyond this computer.
export function passcodeGuard(passcode) {
  if (!passcode) return (_req, _res, next) => next();
  const expected = crypto.createHash('sha256').update(passcode).digest();
  return (req, res, next) => {
    const [scheme, value] = (req.headers.authorization || '').split(' ');
    if (scheme === 'Basic' && value) {
      const given = Buffer.from(value, 'base64').toString('utf8');
      const pass = given.slice(given.indexOf(':') + 1);
      const digest = crypto.createHash('sha256').update(pass).digest();
      if (crypto.timingSafeEqual(digest, expected)) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="OpenBoard", charset="UTF-8"').status(401).type('text/plain').send('Passcode required.');
  };
}
