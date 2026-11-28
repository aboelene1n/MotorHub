const { test, before, after } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('fs/promises'),
  path = require('path'),
  os = require('os');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core'),
  mongoose = require('mongoose');
let db, server, base, tmp, owner, buyer, admin, sale;
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6XWQAAAAASUVORK5CYII=';
async function req(p, method = 'GET', body, token, headers = {}) {
  const r = await fetch(base + p, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, headers: r.headers, data: await r.json() };
}
async function ok(...args) {
  const r = await req(...args);
  assert.ok(r.status < 300, JSON.stringify(r.data));
  return r;
}
async function create(name) {
  await ok('/auth/register', 'POST', {
    name,
    email: name.toLowerCase() + '@security.test',
    password: 'password-123',
    phone: '+20 (101) 234-5678',
  });
  return (
    await ok('/auth/login', 'POST', {
      email: name.toLowerCase() + '@security.test',
      password: 'password-123',
    })
  ).data;
}
const fields = {
  title: 'Literal a(b [test] .*',
  brand: 'BMW',
  model: '320i',
  year: 2024,
  price: 2000,
  description: 'Submission test',
  mileage: 1000,
  transmission: 'Automatic',
  fuelType: 'Petrol',
  listingType: 'Sale',
  location: 'Cairo',
};
before(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'motorhub-security-'));
  process.env.UPLOAD_DIR = path.join(tmp, 'uploads');
  process.env.MAIL_OUTBOX_DIR = path.join(tmp, 'mail');
  process.env.MAIL_MODE = 'demo';
  process.env.JWT_SECRET = 'security-test-secret-only-123456789012345678';
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = db.getUri('security');
  await require('../config/db')();
  server = require('../app').listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = 'http://127.0.0.1:' + server.address().port + '/api';
  owner = await create('Owner');
  buyer = await create('Buyer');
  admin = await create('Admin');
  await require('../models/User').updateOne({ _id: admin.user.id }, { $set: { role: 'admin' } });
  admin = (
    await ok('/auth/login', 'POST', { email: 'admin@security.test', password: 'password-123' })
  ).data;
  sale = (await ok('/vehicles', 'POST', fields, owner.token)).data.vehicle;
});
after(async () => {
  if (server) await new Promise((r) => server.close(r));
  await mongoose.disconnect();
  if (db) await db.stop();
  if (tmp) await fs.rm(tmp, { recursive: true, force: true });
});
test('Admin searches escape regex metacharacters and metrics are platform-wide', async () => {
  for (const term of ['a(b', '[', '.*', '\\', 'a+b?', '${x}'])
    for (const section of ['vehicles', 'users', 'bookings', 'reports', 'support'])
      assert.equal(
        (
          await req(
            '/admin/' + section + '?q=' + encodeURIComponent(term),
            'GET',
            undefined,
            admin.token,
          )
        ).status,
        200,
      );
  const r = await ok(
    '/admin/vehicles?q=' + encodeURIComponent('a(b'),
    'GET',
    undefined,
    admin.token,
  );
  assert.equal(r.data.count, 1);
  assert.equal(
    (await ok('/admin/vehicles?q=' + encodeURIComponent('.*'), 'GET', undefined, admin.token)).data
      .count,
    1,
  );
  assert.equal((await req('/admin/bookings', 'GET', undefined, buyer.token)).status, 403);
  const summary = (await ok('/admin/summary', 'GET', undefined, admin.token)).data;
  assert.equal(summary.timeline.length, 7);
  assert.equal(summary.users, 3);
  assert.equal(summary.listings, 1);
  assert.equal(summary.saleListings, 1);
});
test('Anonymous seller contact privacy and consistent phone/password rules', async () => {
  const list = (await ok('/vehicles')).data;
  assert.equal(list.vehicles[0].seller.email, undefined);
  const detail = (await ok('/vehicles/' + sale._id)).data;
  assert.equal(detail.seller.email, undefined);
  assert.equal(detail.seller.phone, undefined);
  const signed = (await ok('/vehicles/' + sale._id, 'GET', undefined, buyer.token)).data;
  assert.equal(signed.seller.email, 'owner@security.test');
  assert.equal(signed.seller.phone, '+201012345678');
  assert.equal(
    (
      await req('/auth/register', 'POST', {
        name: 'Bad',
        email: 'bad@security.test',
        password: 'password-123',
        phone: 'abc',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await req('/auth/register', 'POST', {
        name: 'Bad',
        email: 'bad@security.test',
        password: '1234567',
      })
    ).status,
    400,
  );
  const first = await req('/auth/register', 'POST', {
      name: 'New',
      email: 'new@security.test',
      password: 'password-123',
    }),
    duplicate = await req('/auth/register', 'POST', {
      name: 'New',
      email: 'new@security.test',
      password: 'different-password',
    });
  assert.equal(first.status, 202);
  assert.equal(duplicate.status, 202);
  assert.deepEqual(first.data, duplicate.data);
  assert.equal(first.data.token, undefined);
});
test('Registration and profile use the same phone type validation', async () => {
  for (const phone of [0, false, {}, 'abc']) {
    assert.equal(
      (
        await req('/auth/register', 'POST', {
          name: 'Invalid',
          email: 'invalid@security.test',
          password: 'password-123',
          phone,
        })
      ).status,
      400,
    );
    assert.equal(
      (await req('/auth/profile', 'PATCH', { name: 'Buyer', phone }, buyer.token)).status,
      400,
    );
  }
});
test('httpOnly cookies restore sessions, reject cross-site writes and clear on logout', async () => {
  const login = await ok('/auth/login', 'POST', {
    email: 'buyer@security.test',
    password: 'password-123',
  });
  const raw = login.headers.get('set-cookie'),
    cookie = raw.split(';')[0];
  assert.match(raw, /HttpOnly/i);
  assert.match(raw, /SameSite=Lax/i);
  assert.equal(
    (await req('/auth/profile', 'GET', undefined, undefined, { Cookie: cookie })).status,
    200,
  );
  assert.equal(
    (
      await req('/auth/profile', 'PATCH', { name: 'Changed' }, undefined, {
        Cookie: cookie,
        Origin: 'https://attacker.invalid',
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await req(
        '/auth/profile',
        'PATCH',
        { name: 'Buyer', phone: '+20 (101) 234-5678' },
        undefined,
        { Cookie: cookie, Origin: 'http://localhost:5173' },
      )
    ).status,
    200,
  );
  const out = await ok('/auth/logout', 'POST', {}, undefined, {
    Cookie: cookie,
    Origin: 'http://localhost:5173',
  });
  assert.match(out.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/i);
  assert.equal(out.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(out.headers.get('content-security-policy'));
});
test('Auth failure limits isolate accounts sharing an IP and separate recovery', async () => {
  for (let i = 0; i < 15; i++)
    assert.equal(
      (
        await req('/auth/login', 'POST', {
          email: 'missing@security.test',
          password: 'bad-password',
        })
      ).status,
      401,
    );
  assert.equal(
    (await req('/auth/login', 'POST', { email: 'missing@security.test', password: 'bad-password' }))
      .status,
    429,
  );
  assert.equal(
    (await req('/auth/login', 'POST', { email: 'buyer@security.test', password: 'password-123' }))
      .status,
    200,
  );
  assert.equal(
    (await req('/auth/forgot-password', 'POST', { email: 'missing@security.test' })).status,
    202,
  );
});
test('Uploads enforce ownership, attachment cleanup, quotas and detached-file expiry', async () => {
  const upload = (await ok('/uploads', 'POST', { data: png }, owner.token)).data;
  const filename = upload.url.split('/').pop();
  await fs.access(path.join(process.env.UPLOAD_DIR, filename));
  assert.equal((await req('/uploads/' + filename, 'DELETE', {}, buyer.token)).status, 404);
  assert.equal(
    (await req('/vehicles', 'POST', { ...fields, images: [upload.url] }, buyer.token)).status,
    403,
  );
  let v = (await ok('/vehicles', 'POST', { ...fields, images: [upload.url] }, owner.token)).data
    .vehicle;
  assert.equal((await req('/uploads/' + filename, 'DELETE', {}, owner.token)).status, 409);
  await ok('/vehicles/' + v._id, 'PUT', { images: [] }, owner.token);
  await assert.rejects(fs.access(path.join(process.env.UPLOAD_DIR, filename)), { code: 'ENOENT' });
  const second = (await ok('/uploads', 'POST', { data: png }, owner.token)).data;
  v = (await ok('/vehicles', 'POST', { ...fields, images: [second.url] }, owner.token)).data
    .vehicle;
  await ok('/vehicles/' + v._id, 'DELETE', undefined, owner.token);
  await assert.rejects(fs.access(path.join(process.env.UPLOAD_DIR, second.url.split('/').pop())), {
    code: 'ENOENT',
  });
  const orphan = (await ok('/uploads', 'POST', { data: png }, owner.token)).data;
  await require('../models/Upload').collection.updateOne(
    { url: orphan.url },
    { $set: { createdAt: new Date(Date.now() - 2 * 86400000) } },
  );
  await require('../lib/uploads').sweep();
  await assert.rejects(fs.access(path.join(process.env.UPLOAD_DIR, orphan.url.split('/').pop())), {
    code: 'ENOENT',
  });
  const Upload = require('../models/Upload');
  await Upload.insertMany(
    Array.from({ length: 40 }, (_, i) => ({
      owner: buyer.user.id,
      filename: `quota-${i}.png`,
      url: `/uploads/quota-${i}.png`,
      bytes: 10,
    })),
  );
  assert.equal((await req('/uploads', 'POST', { data: png }, buyer.token)).status, 409);
  for (let i = 0; i < 20; i++) await req('/uploads', 'POST', { data: 'invalid' }, owner.token);
  assert.equal((await req('/uploads', 'POST', { data: png }, owner.token)).status, 429);
});

test('Governorate validation and legacy city filters share the same canonical locations', async () => {
  const input = require('../lib/vehicleInput').input;
  assert.equal(input({ location: 'Giza' }).governorate, 'Giza');
  assert.equal(input({ location: 'New Cairo' }).location, 'Cairo');
  assert.throws(() => input({ location: 'Atlantis' }), /governorate/);
  const Vehicle = require('../models/Vehicle');
  const before = (await ok('/vehicles?location=Cairo')).data.count;
  await Vehicle.create({
    ...fields,
    title: 'Legacy Cairo listing',
    seller: owner.user.id,
    location: 'New Cairo',
  });
  const result = (await ok('/vehicles?location=Cairo')).data;
  assert.equal(result.count, before + 1);
  assert.equal((await req('/vehicles?location=Atlantis')).status, 400);
  const made = await ok('/vehicles', 'POST', { ...fields, location: 'Alexandria' }, owner.token);
  assert.equal(made.data.vehicle.governorate, 'Alexandria');
  assert.equal((await ok('/vehicles?location=Alexandria')).data.count, 1);
});
test('Swagger documentation serves the UI and raw OpenAPI without external validators', async () => {
  const response = await fetch(base.replace('/api', '') + '/api-docs/');
  assert.equal(response.status, 200);
  assert.match(await response.text(), /swagger-ui/);
  const raw = await fetch(base.replace('/api', '') + '/api-docs/openapi.json');
  assert.equal(raw.status, 200);
  assert.equal((await raw.json()).openapi, '3.0.3');
});
test('Existing marketplace photos survive listing edits without allowing local path traversal', async () => {
  const images = ['/demo-cars/marketplace/corolla-1.jpg', '/demo-cars/marketplace/corolla-2.jpg'];
  const made = await ok('/vehicles', 'POST', { ...fields, images }, owner.token);
  const updated = await ok(
    '/vehicles/' + made.data.vehicle._id,
    'PUT',
    { title: 'Updated listing', images },
    owner.token,
  );
  assert.deepEqual(updated.data.vehicle.images, images);
  for (const image of [
    '/demo-cars/marketplace/../secret.jpg',
    '/demo-cars/other/image.jpg',
    '/demo-cars/marketplace/image.svg',
  ])
    assert.equal(
      (await req('/vehicles/' + made.data.vehicle._id, 'PUT', { images: [image] }, owner.token))
        .status,
      400,
    );
});
test('New forwarded origins support same-origin sessions without allowing cross-site or sibling-site writes', async () => {
  const login = await ok('/auth/login', 'POST', {
    email: 'buyer@security.test',
    password: 'password-123',
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  for (const origin of ['https://first-link.example', 'https://replacement-link.example']) {
    const headers = { Cookie: cookie, Origin: origin, 'Sec-Fetch-Site': 'same-origin' };
    assert.equal(
      (await req('/auth/profile', 'PATCH', { name: 'Buyer' }, undefined, headers)).status,
      200,
    );
    for (const site of ['cross-site', 'same-site', 'none'])
      assert.equal(
        (
          await req('/auth/profile', 'PATCH', { name: 'Unwanted change' }, undefined, {
            ...headers,
            'Sec-Fetch-Site': site,
          })
        ).status,
        403,
      );
    assert.equal(
      (
        await req('/auth/profile', 'PATCH', { name: 'Unwanted change' }, undefined, {
          Cookie: cookie,
          Origin: origin,
        })
      ).status,
      403,
    );
  }
  for (const origin of ['null', 'not-an-origin', 'https://example.test/path'])
    assert.equal(
      (
        await req('/auth/profile', 'PATCH', { name: 'Unwanted change' }, undefined, {
          Cookie: cookie,
          Origin: origin,
          'Sec-Fetch-Site': 'same-origin',
        })
      ).status,
      403,
    );
});
