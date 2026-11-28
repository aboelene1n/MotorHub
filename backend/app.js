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
const docsOptions = {
  swaggerOptions: {
    url: '/api-docs/openapi.json',
    validatorUrl: null,
    withCredentials: true,
    persistAuthorization: false,
  },
  customSiteTitle: 'MotorHub API documentation',
};
const docsHtml = docs
  .generateHTML(null, docsOptions)
  .replace('<head>', '<head><base href="/api-docs/">');
app.get('/api-docs', (req, res) => res.type('html').send(docsHtml));
const docsAssets = new Set([
  'swagger-ui.css',
  'swagger-ui-bundle.js',
  'swagger-ui-standalone-preset.js',
  'favicon-16x16.png',
  'favicon-32x32.png',
  'oauth2-redirect.html',
]);
app.get('/api-docs/:filename', async (req, res, next) => {
  if (!docsAssets.has(req.params.filename)) return next();
  try {
    const filename = require('path').join(
      require('swagger-ui-dist').getAbsoluteFSPath(),
      req.params.filename,
    );
    let content;
    try {
      // Keep documentation assets in the function even when the host extracts CSS/images.
      content = Buffer.from(require('./docs/swaggerAssets.json')[req.params.filename], 'base64');
    } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error;
      content = await require('fs/promises').readFile(filename);
    }
    res.type(req.params.filename).set('Cache-Control', 'public, max-age=86400').send(content);
  } catch (error) {
    next(error);
  }
});
app.use(
  '/api-docs',
  require('helmet').contentSecurityPolicy({ directives: { upgradeInsecureRequests: null } }),
  docs.serve,
  docs.setup(null, docsOptions),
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
const routes = {
  auth: require('./routes/authRoutes'),
  vehicles: require('./routes/vehicleRoutes'),
  bookings: require('./routes/bookingRoutes'),
  favorites: require('./routes/favoriteRoutes'),
  dashboard: require('./routes/dashboardRoutes'),
  notifications: require('./routes/notificationRoutes'),
  inquiries: require('./routes/inquiryRoutes'),
  reports: require('./routes/reportRoutes'),
  support: require('./routes/supportRoutes'),
  admin: require('./routes/adminRoutes'),
};
for (const [name, router] of Object.entries(routes)) app.use('/api/' + name, router);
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
