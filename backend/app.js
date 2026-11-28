const express = require('express');
const cors = require('cors');
const app = express();
if (process.env.VERCEL === '1' || process.env.MOTORHUB_HOSTED === '1') {
  process.env.NODE_ENV ||= 'production';
  app.use(require('./middleware/hostedDatabase'));
}
app.disable('x-powered-by');
const trust = process.env.TRUST_PROXY || 'loopback';
app.set('trust proxy', /^\d+$/.test(trust) ? Number(trust) : trust === 'false' ? false : trust);
app.use(require('helmet')({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(require('cookie-parser')());
app.use(
  cors({
    credentials: true,
    origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim()),
  }),
);
app.use(express.json({ limit: '8mb' }));
const docs = require('swagger-ui-express'),
  spec = require('./docs/openapi');
app.get('/api-docs/openapi.json', (req, res) => res.json(spec));
app.use(
  '/api-docs',
  require('helmet').contentSecurityPolicy({ directives: { upgradeInsecureRequests: null } }),
  docs.serve,
  docs.setup(null, {
    swaggerOptions: {
      url: '/api-docs/openapi.json',
      validatorUrl: null,
      withCredentials: true,
      persistAuthorization: false,
    },
    customSiteTitle: 'MotorHub API documentation',
  }),
);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

app.use((req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.cookies?.motorhub_session) {
    const allowed = (process.env.CLIENT_URL || 'http://localhost:5173')
      .split(',')
      .map((s) => s.trim());
    const docsOrigin =
      process.env.API_DOCS_ORIGIN ||
      (process.env.NODE_ENV !== 'production'
        ? 'http://localhost:' + (process.env.PORT || 5000)
        : null);
    if (docsOrigin) allowed.push(docsOrigin);
    // Browsers supply this forbidden header: a site cannot forge "same-origin"
    // when posting to another site's API. This also works through a new tunnel
    // hostname without trusting every domain owned by the tunnel provider.
    let sameOrigin = false;
    if (req.headers['sec-fetch-site'] === 'same-origin') {
      try {
        const origin = new URL(req.headers.origin);
        sameOrigin =
          ['http:', 'https:'].includes(origin.protocol) && origin.origin === req.headers.origin;
      } catch {
        /* Missing/opaque origins must use the explicit allowlist. */
      }
    }
    if (!sameOrigin && !allowed.includes(req.headers.origin))
      return res.status(403).json({ message: 'Request origin is not allowed.' });
  }
  next();
});
app.get('/', (req, res) => res.json({ message: 'MotorHub API is running' }));
app.get('/api/health', (req, res) =>
  res.json({ status: 'ok', database: require('mongoose').connection.name }),
);
app.use('/api/auth', require('./lib/rateLimit')(500));
for (const name of ['auth', 'vehicles', 'bookings', 'favorites', 'dashboard'])
  app.use(
    '/api/' + name,
    require(
      './routes/' +
        (name === 'vehicles'
          ? 'vehicle'
          : name === 'bookings'
            ? 'booking'
            : name === 'favorites'
              ? 'favorite'
              : name) +
        'Routes',
    ),
  );
for (const name of ['notifications', 'inquiries', 'reports', 'support', 'admin'])
  app.use(
    '/api/' + name,
    require(
      './routes/' +
        {
          notifications: 'notification',
          inquiries: 'inquiry',
          reports: 'report',
          support: 'support',
          admin: 'admin',
        }[name] +
        'Routes',
    ),
  );
app.use('/uploads', require('./lib/uploads').middleware());
app.use('/api/uploads', require('./routes/uploadRoutes'));
app.use((req, res) => res.status(404).json({ message: 'Endpoint not found' }));
app.use((err, req, res, _next) => {
  let status = err.status || 500;
  if (err.name === 'ValidationError' || err.name === 'CastError') status = 400;
  if (err.code === 11000) status = 409;
  const message =
    status >= 500
      ? 'Server error. Please try again.'
      : err.code === 11000
        ? 'This record already exists'
        : err.message;
  if (status >= 500) console.error(err.message);
  res.status(status).json({ message });
});
module.exports = app;
