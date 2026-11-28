const net = require('net');
function validateEnv(env = process.env) {
  const errors = [];
  const port = (name, fallback) => {
    const value = env[name] || fallback;
    if (!/^\d+$/.test(String(value)) || +value < 1 || +value > 65535)
      errors.push(`${name} must be a port between 1 and 65535`);
    return Number(value);
  };
  const origin = (value, label) => {
    try {
      const url = new URL(value);
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.pathname !== '/' ||
        url.search ||
        url.hash
      )
        throw Error();
      return url.origin;
    } catch {
      errors.push(`${label} must be an http(s) origin, for example http://localhost:5173`);
      return '';
    }
  };
  if (!/^mongodb(?:\+srv)?:\/\/\S+$/.test(env.MONGO_URI || ''))
    errors.push('MONGO_URI must be a MongoDB connection URI (mongodb:// or mongodb+srv://)');
  if (
    !env.JWT_SECRET ||
    env.JWT_SECRET.length < 32 ||
    /replace_|your_secret|changeme/i.test(env.JWT_SECRET)
  )
    errors.push('JWT_SECRET must be a new random secret of at least 32 characters');
  const serverPort = port('PORT', 5000);
  const clients = (env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((v, i) => origin(v.trim(), `CLIENT_URL entry ${i + 1}`));
  origin(env.APP_URL || clients[0], 'APP_URL');
  if (env.API_DOCS_ORIGIN) origin(env.API_DOCS_ORIGIN, 'API_DOCS_ORIGIN');
  if (env.NODE_ENV && !['development', 'test', 'production'].includes(env.NODE_ENV))
    errors.push('NODE_ENV must be development, test or production');
  const mail =
    env.MAIL_MODE || (env.SMTP_HOST ? 'smtp' : env.NODE_ENV === 'production' ? 'disabled' : 'demo');
  if (!['demo', 'smtp', 'disabled'].includes(mail))
    errors.push('MAIL_MODE must be demo, smtp or disabled');
  if (mail === 'smtp') {
    if (!env.SMTP_HOST) errors.push('SMTP_HOST is required for SMTP delivery');
    if (!env.MAIL_FROM || !/@/.test(env.MAIL_FROM))
      errors.push('MAIL_FROM must contain a sender email for SMTP delivery');
    if (env.SMTP_USER && !env.SMTP_PASS) errors.push('SMTP_PASS is required when SMTP_USER is set');
    port('SMTP_PORT', 587);
  }
  if (env.SMTP_SECURE && !['true', 'false'].includes(env.SMTP_SECURE))
    errors.push('SMTP_SECURE must be true or false');
  const trust = env.TRUST_PROXY || 'loopback';
  if (!/^(?:false|\d+)$/.test(trust)) {
    for (const item of trust.split(',').map((x) => x.trim())) {
      if (['loopback', 'linklocal', 'uniquelocal'].includes(item)) continue;
      const [ip, prefix] = item.split('/');
      const version = net.isIP(ip);
      if (
        !version ||
        (prefix !== undefined && (!/^\d+$/.test(prefix) || +prefix > (version === 4 ? 32 : 128)))
      )
        errors.push(
          'TRUST_PROXY must be a known hop count, false, trusted IP/CIDR, or loopback/linklocal/uniquelocal',
        );
    }
  }
  if (errors.length)
    throw new Error(
      'Invalid environment configuration. Check backend/.env:\n - ' + errors.join('\n - '),
    );
  return { port: serverPort, clientOrigins: clients, mailMode: mail };
}
module.exports = { validateEnv };
