process.env.MONGOMS_DOWNLOAD_DIR ||= require('path').resolve(
  __dirname,
  '../node_modules/.cache/mongodb-binaries',
);
const { test, after, before } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const mongoose = require('mongoose');
let db, server, base, owner, renter, stranger, vehicle, uploadDir;
const fs = require('fs/promises'),
  os = require('os'),
  path = require('path');
async function request(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}
const listing = {
  title: 'BMW 320i',
  brand: 'BMW',
  model: '320i',
  year: 2023,
  price: 2000,
  description: 'A well-maintained test vehicle.',
  mileage: 20000,
  transmission: 'Automatic',
  fuelType: 'Petrol',
  listingType: 'Rent',
  condition: 'Used',
  location: 'Cairo',
  bodyType: 'Sedan',
};
before(async () => {
  uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'motorhub-integration-'));
  process.env.UPLOAD_DIR = uploadDir;
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = db.getUri('motorhub_test');
  process.env.JWT_SECRET = 'integration-only-random-secret-1234567890';
  const app = require('../app');
  await require('../config/db')();
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = 'http://127.0.0.1:' + server.address().port + '/api';
});
after(async () => {
  if (server) await new Promise((r) => server.close(r));
  await mongoose.disconnect();
  if (db) await db.stop();
  if (uploadDir) await fs.rm(uploadDir, { recursive: true, force: true });
});
test('MotorHub real database workflow', async (t) => {
  await t.test(
    'registration normalizes email and never accepts a requested admin role',
    async () => {
      const create = async (name, email, password, phone = '') => {
        const r = await request('/auth/register', {
          method: 'POST',
          body: { name, email, password, role: 'admin', phone },
        });
        assert.equal(r.status, 202);
        return (await request('/auth/login', { method: 'POST', body: { email, password } })).data;
      };
      owner = await create('Owner', ' OWNER@example.com ', 'owner-pass-123', '01000000000');
      assert.equal(owner.user.role, 'user');
      assert.equal(owner.user.email, 'owner@example.com');
      renter = await create('Renter', 'renter@example.com', 'renter-pass-123');
      stranger = await create('Stranger', 'stranger@example.com', 'other-pass-123');
      assert.equal(
        (
          await request('/auth/register', {
            method: 'POST',
            body: { name: 'Duplicate', email: 'owner@example.com', password: 'another-pass' },
          })
        ).status,
        202,
      );
      assert.equal(
        (
          await request('/auth/register', {
            method: 'POST',
            body: { name: { bad: true }, email: 'invalid', password: 'a' },
          })
        ).status,
        400,
      );
    },
  );
  await t.test('login, persisted profile, invalid token and private endpoints', async () => {
    assert.equal(
      (
        await request('/auth/login', {
          method: 'POST',
          body: { email: 'owner@example.com', password: 'wrong-password' },
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await request('/auth/login', {
          method: 'POST',
          body: { email: 'owner@example.com', password: 'owner-pass-123' },
        })
      ).status,
      200,
    );
    const profile = await request('/auth/profile', { token: owner.token });
    assert.equal(profile.data.id, owner.user.id);
    assert.equal(profile.data.password, undefined);
    assert.equal((await request('/dashboard')).status, 401);
    assert.equal((await request('/dashboard', { token: 'bad' })).status, 401);
  });
  await t.test(
    'listing validation, field whitelisting, search and owner authorization',
    async () => {
      let r = await request('/vehicles', {
        token: owner.token,
        method: 'POST',
        body: { ...listing, seller: renter.user.id, status: 'Sold' },
      });
      assert.equal(r.status, 201);
      vehicle = r.data.vehicle;
      assert.equal(vehicle.seller, owner.user.id);
      assert.equal(vehicle.status, 'Available');
      assert.equal(
        (
          await request('/vehicles', {
            method: 'POST',
            token: owner.token,
            body: { ...listing, price: -1 },
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await request('/vehicles/' + vehicle._id, {
            token: stranger.token,
            method: 'PUT',
            body: { price: 1 },
          })
        ).status,
        403,
      );
      r = await request('/vehicles/' + vehicle._id, {
        token: owner.token,
        method: 'PUT',
        body: { seller: renter.user.id, price: 2100 },
      });
      assert.equal(r.status, 200);
      assert.equal(r.data.vehicle.seller, owner.user.id);
      assert.equal((await request('/vehicles?search=BMW&listingType=Rent')).data.count, 1);
      assert.equal((await request('/vehicles?search=%5B')).status, 200);
      for (const p of [
        '/vehicles/bad',
        '/vehicles?minPrice=abc',
        '/vehicles?minPrice=5&maxPrice=1',
        '/vehicles?listingType=Bad',
        '/vehicles?search[x]=test',
      ])
        assert.equal((await request(p)).status, 400, p);
    },
  );
  await t.test('favorites are idempotent and user scoped', async () => {
    for (let i = 0; i < 2; i++)
      assert.equal(
        (
          await request('/favorites', {
            method: 'POST',
            token: renter.token,
            body: { vehicleId: vehicle._id },
          })
        ).status,
        201,
      );
    assert.equal((await request('/favorites', { token: renter.token })).data.length, 1);
    assert.equal((await request('/favorites', { token: owner.token })).data.length, 0);
    assert.equal(
      (await request('/favorites/bad', { method: 'DELETE', token: renter.token })).status,
      400,
    );
  });
  await t.test('authenticated image upload validates contents and serves the image', async () => {
    const data =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6XWQAAAAASUVORK5CYII=';
    assert.equal((await request('/uploads', { method: 'POST', body: { data } })).status, 401);
    assert.equal(
      (
        await request('/uploads', {
          method: 'POST',
          token: owner.token,
          body: { data: 'data:image/png;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==' },
        })
      ).status,
      400,
    );
    const r = await request('/uploads', { method: 'POST', token: owner.token, body: { data } });
    assert.equal(r.status, 201);
    const img = await fetch(base.replace('/api', '') + r.data.url);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
  });
  const date = (days) => new Date(Date.now() + days * 86400000).toISOString();
  const rental = (a, b) => ({ vehicleId: vehicle._id, startDate: date(a), endDate: date(b) });
  let booked;
  await t.test(
    'concurrent overlapping requests admit exactly one booking and server calculates price',
    async () => {
      assert.equal(
        (await request('/bookings', { method: 'POST', token: owner.token, body: rental(2, 4) }))
          .status,
        400,
      );
      assert.equal(
        (await request('/bookings', { method: 'POST', token: renter.token, body: rental(-1, 1) }))
          .status,
        400,
      );
      const body = rental(2, 4);
      body.totalPrice = 1;
      const results = await Promise.all([
        request('/bookings', { method: 'POST', token: renter.token, body }),
        request('/bookings', { method: 'POST', token: stranger.token, body }),
      ]);
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
      booked = results.find((r) => r.status === 201).data.booking;
      assert.equal(booked.totalPrice, 4200);
      assert.equal(
        (await request('/vehicles/' + vehicle._id, { method: 'DELETE', token: owner.token }))
          .status,
        409,
      );
      assert.equal(
        (
          await request('/vehicles/' + vehicle._id, {
            method: 'PUT',
            token: owner.token,
            body: { price: 1 },
          })
        ).status,
        409,
      );
    },
  );
  await t.test('booking ownership, owner approval and valid transitions', async () => {
    const renterToken = booked.renter === renter.user.id ? renter.token : stranger.token;
    assert.equal(
      (
        await request('/bookings/' + booked._id + '/status', {
          method: 'PATCH',
          token: renterToken,
          body: { status: 'Confirmed' },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request('/bookings/' + booked._id + '/status', {
          method: 'PATCH',
          token: owner.token,
          body: { status: 'Confirmed' },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await request('/bookings/' + booked._id + '/status', {
          method: 'PATCH',
          token: owner.token,
          body: { status: 'Rejected' },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await request('/bookings/' + booked._id + '/status', {
          method: 'PATCH',
          token: owner.token,
          body: { status: 'Completed' },
        })
      ).status,
      409,
    );
    assert.equal((await request('/bookings/received', { token: owner.token })).data.length, 1);
    assert.equal((await request('/bookings/my-bookings', { token: renterToken })).data.length, 1);
  });
  await t.test('nonoverlapping bookings can be cancelled or rejected', async () => {
    const b = (
      await request('/bookings', { method: 'POST', token: renter.token, body: rental(5, 6) })
    ).data.booking;
    assert.equal(
      (await request('/bookings/' + b._id + '/cancel', { method: 'PATCH', token: owner.token }))
        .status,
      403,
    );
    assert.equal(
      (await request('/bookings/' + b._id + '/cancel', { method: 'PATCH', token: renter.token }))
        .status,
      200,
    );
    const c = (
      await request('/bookings', { method: 'POST', token: renter.token, body: rental(5, 6) })
    ).data.booking;
    assert.equal(
      (
        await request('/bookings/' + c._id + '/status', {
          method: 'PATCH',
          token: owner.token,
          body: { status: 'Rejected' },
        })
      ).status,
      200,
    );
  });
  await t.test(
    'dashboard, database roles and deleting a listing without active bookings',
    async () => {
      const dashboard = await request('/dashboard', { token: owner.token });
      assert.equal(dashboard.status, 200);
      assert.equal(dashboard.data.statistics.totalListings, 1);
      assert.equal(dashboard.data.statistics.bookingsReceived, 3);
      const v = (
        await request('/vehicles', {
          method: 'POST',
          token: owner.token,
          body: { ...listing, listingType: 'Sale' },
        })
      ).data.vehicle;
      assert.equal(
        (await request('/vehicles/' + v._id, { method: 'DELETE', token: renter.token })).status,
        403,
      );
      const User = require('../models/User');
      await User.findByIdAndUpdate(renter.user.id, { role: 'admin' });
      assert.equal(
        (await request('/vehicles/' + v._id, { method: 'DELETE', token: renter.token })).status,
        200,
      );
      await User.findByIdAndUpdate(renter.user.id, { role: 'user' });
      assert.equal(
        (
          await request('/vehicles/' + vehicle._id, {
            method: 'PUT',
            token: renter.token,
            body: { price: 1 },
          })
        ).status,
        403,
      );
    },
  );
});
