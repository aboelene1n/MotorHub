const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
let database, server, base, directory, token;
async function request(url, method = 'GET', body, bearer = token) {
  const response = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return response;
}
before(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'motorhub-cloud-'));
  process.env.UPLOAD_DIR = path.join(directory, 'uploads');
  process.env.MAIL_OUTBOX_DIR = path.join(directory, 'mail');
  process.env.UPLOAD_STORAGE = 'mongodb';
  process.env.MAIL_STORAGE = 'mongodb';
  process.env.MAIL_MODE = 'demo';
  process.env.JWT_SECRET = 'cloud-test-secret-only-12345678901234567890';
  database = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = database.getUri('cloud_storage_test');
  server = require('../index').listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
  const registered = await request(
    '/api/auth/register',
    'POST',
    {
      name: 'Cloud Test',
      email: 'cloud@storage.test',
      password: 'storage-password',
    },
    null,
  );
  assert.equal(registered.status, 202);
  const login = await request(
    '/api/auth/login',
    'POST',
    { email: 'cloud@storage.test', password: 'storage-password' },
    null,
  );
  assert.equal(login.status, 200);
  assert.match(login.headers.get('set-cookie'), /Secure/);
  token = (await login.json()).token;
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (database) await database.stop();
  if (directory) await fs.rm(directory, { recursive: true, force: true });
});
test('Hosted API connects before requests and persists photos without writing local files', async () => {
  const health = await request('/api/health');
  assert.equal(health.status, 200);
  assert.equal((await health.json()).database, 'cloud_storage_test');
  const image = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
  const uploaded = await request('/api/uploads', 'POST', {
    data: 'data:image/png;base64,' + image.toString('base64'),
  });
  assert.equal(uploaded.status, 201);
  const { url } = await uploaded.json();
  const Upload = require('../models/Upload');
  const record = await Upload.findOne({ url });
  assert.equal(record.content, undefined);
  const stored = await Upload.findOne({ url }).select('+content');
  assert.deepEqual(Buffer.from(stored.content), image);
  assert.equal(await fs.stat(process.env.UPLOAD_DIR).catch(() => null), null);
  const photo = await request(url, 'GET', undefined, null);
  assert.equal(photo.status, 200);
  assert.match(photo.headers.get('content-type'), /image\/png/);
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), image);
  const head = await request(url, 'HEAD', undefined, null);
  assert.equal(head.status, 200);
  const missing = await request('/uploads/../../config/env.js', 'GET', undefined, null);
  assert.equal(missing.status, 404);
  const removed = await request('/api/uploads/' + stored.filename, 'DELETE');
  assert.equal(removed.status, 200);
  assert.equal(await Upload.countDocuments({ url }), 0);
  assert.equal((await request(url, 'GET', undefined, null)).status, 404);
});
test('Cloud demo reset mail persists in MongoDB and remains restricted to administrators', async () => {
  const mailer = require('../lib/mailer');
  await mailer.sendReset('cloud@storage.test', 'https://motorhub.example/reset?token=example');
  assert.equal(await fs.stat(process.env.MAIL_OUTBOX_DIR).catch(() => null), null);
  const denied = await request('/api/admin/mailbox');
  assert.equal(denied.status, 403);
  const inbox = await mailer.inbox();
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].to, 'cloud@storage.test');
  assert.equal(inbox[0].resetUrl, 'https://motorhub.example/reset?token=example');
  assert.equal(inbox[0]._id, undefined);
  await require('../models/User').updateOne(
    { email: 'cloud@storage.test' },
    { $set: { role: 'admin' } },
  );
  const allowed = await request('/api/admin/mailbox');
  assert.equal(allowed.status, 200);
  assert.equal((await allowed.json()).items.length, 1);
});

test('Hosted documentation serves HTML and executable local assets with correct types', async () => {
  const html = await request('/api-docs');
  assert.equal(html.status, 200);
  assert.match(await html.text(), /<base href="\/api-docs\/">/);
  for (const [name, type] of [
    ['swagger-ui.css', /text\/css/],
    ['swagger-ui-bundle.js', /javascript/],
    ['swagger-ui-init.js', /javascript/],
  ]) {
    const response = await request('/api-docs/' + name);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), type);
  }
});
