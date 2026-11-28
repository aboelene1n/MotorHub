process.env.MONGOMS_DOWNLOAD_DIR ||= require('path').resolve(
  __dirname,
  '../node_modules/.cache/mongodb-binaries',
);
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const mongoose = require('mongoose');
let db, server, base, owner, renter, other, vehicle, booking;
const request = async (path, method = 'GET', body, token) => {
  const r = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, data: await r.json() };
};
before(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = db.getUri('additions');
  process.env.JWT_SECRET = 'test-only-password-secret-1234567890123';
  const app = require('../app');
  await require('../config/db')();
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = 'http://127.0.0.1:' + server.address().port + '/api';
  for (const name of ['Owner', 'Renter', 'Other']) {
    const r = await request('/auth/register', 'POST', {
      name,
      email: name.toLowerCase() + '@test.example',
      password: 'original-password',
    });
    assert.equal(r.status, 202);
    const signed = (
      await request('/auth/login', 'POST', {
        email: name.toLowerCase() + '@test.example',
        password: 'original-password',
      })
    ).data;
    if (name === 'Owner') owner = signed;
    else if (name === 'Renter') renter = signed;
    else other = signed;
  }
});
after(async () => {
  if (server) await new Promise((r) => server.close(r));
  await mongoose.disconnect();
  if (db) await db.stop();
});
test('Account settings and demo checkout real database workflow', async (t) => {
  await t.test('profile editing validates inputs and excludes privileged fields', async () => {
    assert.equal((await request('/auth/profile', 'PATCH', { name: 'Name' })).status, 401);
    for (const body of [{ name: '' }, { name: 'A', phone: 'bad' }, { name: 'x'.repeat(101) }])
      assert.equal((await request('/auth/profile', 'PATCH', body, renter.token)).status, 400);
    const r = await request(
      '/auth/profile',
      'PATCH',
      {
        name: 'Updated Renter',
        phone: '+20 101 234 5678',
        role: 'admin',
        email: 'hacker@test.example',
        password: 'injected',
        tokenVersion: 100,
      },
      renter.token,
    );
    assert.equal(r.status, 200);
    assert.equal(r.data.user.name, 'Updated Renter');
    assert.equal(r.data.user.phone, '+201012345678');
    assert.equal(r.data.user.role, 'user');
    assert.equal(r.data.user.email, 'renter@test.example');
    assert.equal(r.data.user.password, undefined);
    assert.equal(
      (await request('/auth/profile', 'GET', undefined, other.token)).data.name,
      'Other',
    );
  });
  await t.test(
    'password change requires current password, rotates tokens and rejects old sessions',
    async () => {
      const second = (
        await request('/auth/login', 'POST', {
          email: 'renter@test.example',
          password: 'original-password',
        })
      ).data;
      assert.equal(
        (
          await request(
            '/auth/password',
            'PATCH',
            { currentPassword: 'wrong', newPassword: 'replacement-password' },
            renter.token,
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await request(
            '/auth/password',
            'PATCH',
            { currentPassword: 'original-password', newPassword: '123' },
            renter.token,
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await request(
            '/auth/password',
            'PATCH',
            { currentPassword: 'original-password', newPassword: 'original-password' },
            renter.token,
          )
        ).status,
        400,
      );
      const r = await request(
        '/auth/password',
        'PATCH',
        { currentPassword: 'original-password', newPassword: 'replacement-password' },
        renter.token,
      );
      assert.equal(r.status, 200);
      assert.equal((await request('/auth/profile', 'GET', undefined, renter.token)).status, 401);
      assert.equal((await request('/auth/profile', 'GET', undefined, second.token)).status, 401);
      renter = r.data;
      assert.equal((await request('/auth/profile', 'GET', undefined, renter.token)).status, 200);
      assert.equal(
        (
          await request('/auth/login', 'POST', {
            email: 'renter@test.example',
            password: 'original-password',
          })
        ).status,
        401,
      );
      assert.equal(
        (
          await request('/auth/login', 'POST', {
            email: 'renter@test.example',
            password: 'replacement-password',
          })
        ).status,
        200,
      );
    },
  );
  await t.test('checkout is renter-only and unavailable for pending bookings', async () => {
    const v = await request(
      '/vehicles',
      'POST',
      {
        title: 'Demo rental',
        brand: 'BMW',
        model: '320i',
        year: 2024,
        price: 2000,
        description: 'Demo test',
        mileage: 1000,
        transmission: 'Automatic',
        fuelType: 'Petrol',
        listingType: 'Rent',
        location: 'Cairo',
      },
      owner.token,
    );
    assert.equal(v.status, 201);
    vehicle = v.data.vehicle;
    const b = await request(
      '/bookings',
      'POST',
      {
        vehicleId: vehicle._id,
        startDate: new Date(Date.now() + 5 * 86400000).toISOString(),
        endDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      },
      renter.token,
    );
    assert.equal(b.status, 201);
    booking = b.data.booking;
    assert.equal((await request('/bookings/' + booking._id + '/checkout')).status, 401);
    assert.equal(
      (await request('/bookings/' + booking._id + '/checkout', 'GET', undefined, owner.token))
        .status,
      403,
    );
    assert.equal(
      (await request('/bookings/' + booking._id + '/checkout', 'GET', undefined, other.token))
        .status,
      403,
    );
    const checkout = await request(
      '/bookings/' + booking._id + '/checkout',
      'GET',
      undefined,
      renter.token,
    );
    assert.equal(checkout.status, 200);
    assert.equal(checkout.data.demo, true);
    assert.equal(checkout.data.booking.vehicle.title, 'Demo rental');
    assert.equal(
      (
        await request(
          '/bookings/' + booking._id + '/demo-payment',
          'POST',
          { confirmDemo: true },
          renter.token,
        )
      ).status,
      409,
    );
  });
  await t.test(
    'approved booking uses server total; concurrent retries produce one demo receipt',
    async () => {
      assert.equal(
        (
          await request(
            '/bookings/' + booking._id + '/status',
            'PATCH',
            { status: 'Confirmed' },
            owner.token,
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await request(
            '/bookings/' + booking._id + '/demo-payment',
            'POST',
            { confirmDemo: true },
            other.token,
          )
        ).status,
        403,
      );
      assert.equal(
        (await request('/bookings/' + booking._id + '/demo-payment', 'POST', {}, renter.token))
          .status,
        400,
      );
      const body = { confirmDemo: true, amount: 1, status: 'Paid', reference: 'fake' };
      const results = await Promise.all([
        request('/bookings/' + booking._id + '/demo-payment', 'POST', body, renter.token),
        request('/bookings/' + booking._id + '/demo-payment', 'POST', body, renter.token),
      ]);
      for (const r of results) {
        assert.equal(r.status, 200);
        assert.equal(r.data.demo, true);
        assert.equal(r.data.payment.amount, 4000);
        assert.equal(r.data.payment.status, 'Paid');
        assert.equal(r.data.payment.mode, 'Demo');
        assert.equal(r.data.payment.currency, 'EGP');
        assert.match(r.data.payment.reference, /^DEMO-/);
      }
      assert.equal(results[0].data.payment.reference, results[1].data.payment.reference);
      const again = await request(
        '/bookings/' + booking._id + '/demo-payment',
        'POST',
        { confirmDemo: true },
        renter.token,
      );
      assert.equal(again.data.payment.reference, results[0].data.payment.reference);
      const list = await request('/bookings/my-bookings', 'GET', undefined, renter.token);
      assert.equal(list.data[0].payment.status, 'Paid');
      const ownerList = await request('/bookings/received', 'GET', undefined, owner.token);
      assert.equal(ownerList.data[0].payment.mode, 'Demo');
    },
  );
});
