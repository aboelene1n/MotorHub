const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  { spawnSync } = require('child_process'),
  path = require('path');
const { validateEnv } = require('../config/env');
const valid = {
  MONGO_URI: 'mongodb://127.0.0.1:27017/test?replicaSet=rs0',
  JWT_SECRET: 'configuration-test-secret-123456789012345',
  CLIENT_URL: 'http://localhost:5173',
  MAIL_MODE: 'demo',
};
test('Environment validation accepts local, proxy and optional SMTP configurations', () => {
  assert.equal(validateEnv(valid).port, 5000);
  assert.equal(
    validateEnv({ ...valid, PORT: '5010', TRUST_PROXY: 'loopback, 10.0.0.0/8' }).port,
    5010,
  );
  assert.equal(
    validateEnv({
      ...valid,
      MAIL_MODE: 'smtp',
      SMTP_HOST: 'smtp.example.test',
      MAIL_FROM: 'MotorHub <hello@example.test>',
      SMTP_USER: 'demo',
      SMTP_PASS: 'example-only',
    }).mailMode,
    'smtp',
  );
});
test('Environment validation reports missing and invalid values without exposing secrets', () => {
  for (const patch of [
    { MONGO_URI: '' },
    { MONGO_URI: 'https://bad.test' },
    { JWT_SECRET: 'short' },
    { PORT: '0' },
    { PORT: '5000abc' },
    { CLIENT_URL: 'javascript:alert(1)' },
    { CLIENT_URL: 'https://example.test/path' },
    { APP_URL: 'not-a-url' },
    { NODE_ENV: 'invalid' },
    { MAIL_MODE: 'unknown' },
    { MAIL_MODE: 'smtp' },
    { SMTP_SECURE: 'yes' },
    { TRUST_PROXY: 'true' },
  ])
    assert.throws(() => validateEnv({ ...valid, ...patch }), /Invalid environment configuration/);
  try {
    validateEnv({ ...valid, PORT: 'wrong' });
  } catch (e) {
    assert.equal(e.message.includes(valid.JWT_SECRET), false);
  }
});
test('Invalid startup exits with a clear configuration error before connecting', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, '../server.js')], {
    env: {
      ...process.env,
      MONGO_URI: 'invalid',
      JWT_SECRET: 'short',
      PORT: 'bad',
      CLIENT_URL: 'invalid',
    },
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Startup failed: Invalid environment configuration/);
  assert.match(r.stderr, /MONGO_URI/);
  assert.match(r.stderr, /JWT_SECRET/);
  assert.match(r.stderr, /PORT/);
});
