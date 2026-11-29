const { test, before, after } = require('node:test');
const assert = require('node:assert/strict'),
  fs = require('fs/promises'),
  os = require('os'),
  path = require('path'),
  crypto = require('crypto');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core'),
  mongoose = require('mongoose');
let db, server, base, owner, buyer, other, admin, rental, sale, tmp;
const anchor = Date.now();
const day = (n) => new Date(anchor + n * 86400000).toISOString();
async function req(p, method = 'GET', body, token) {
  const r = await fetch(base + p, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, data: await r.json() };
}
async function ok(p, method = 'GET', body, token, status = 200) {
  const r = await req(p, method, body, token);
  assert.equal(r.status, status, JSON.stringify(r.data));
  return r.data;
}
const book = async (start, end, user = buyer) =>
  (
    await ok(
      '/bookings',
      'POST',
      { vehicleId: rental._id, startDate: day(start), endDate: day(end) },
      user.token,
      201,
    )
  ).booking;
const approve = (b) =>
  ok('/bookings/' + b._id + '/status', 'PATCH', { status: 'Confirmed' }, owner.token);
before(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'motorhub-features-'));
  process.env.MAIL_MODE = 'demo';
  process.env.MAIL_OUTBOX_DIR = tmp;
  process.env.APP_URL = 'http://localhost:5173';
  process.env.JWT_SECRET = 'test-only-new-feature-secret-123456789012345';
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_URI = db.getUri('features');
  await require('../config/db')();
  server = require('../app').listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = 'http://127.0.0.1:' + server.address().port + '/api';
  const people = [];
  for (const name of ['Owner', 'Buyer', 'Other', 'Admin']) {
    await ok(
      '/auth/register',
      'POST',
      {
        name,
        email: name.toLowerCase() + '@feature.test',
        password: 'original-password',
        role: 'admin',
      },
      undefined,
      202,
    );
    people.push(
      await ok('/auth/login', 'POST', {
        email: name.toLowerCase() + '@feature.test',
        password: 'original-password',
      }),
    );
  }
  [owner, buyer, other, admin] = people;
  assert.equal(admin.user.role, 'user');
  await require('../models/User').updateOne({ _id: admin.user.id }, { $set: { role: 'admin' } });
  admin = await ok('/auth/login', 'POST', {
    email: 'admin@feature.test',
    password: 'original-password',
  });
  for (const listingType of ['Sale', 'Rent']) {
    const { vehicle } = await ok(
      '/vehicles',
      'POST',
      {
        title: 'Feature ' + listingType,
        brand: 'BMW',
        model: 'M4',
        bodyType: 'Coupe',
        year: 2024,
        price: 1000,
        description: 'Test listing',
        mileage: 100,
        transmission: 'Automatic',
        fuelType: 'Petrol',
        listingType,
        location: 'Cairo',
      },
      owner.token,
      201,
    );
    if (listingType === 'Sale') sale = vehicle;
    else rental = vehicle;
  }
});
after(async () => {
  if (server) await new Promise((r) => server.close(r));
  await mongoose.disconnect();
  if (db) await db.stop();
  if (tmp) await fs.rm(tmp, { recursive: true, force: true });
});
test('Listing sorting and pagination return stable pages and counts', async () => {
  const Vehicle = require('../models/Vehicle');
  await Vehicle.insertMany(
    [200, 400, 300, 200].map((price, i) => ({
      title: 'Page ' + i,
      brand: 'BMW',
      model: 'M4',
      year: 2023,
      price,
      description: 'Fixture',
      mileage: i,
      transmission: 'Automatic',
      fuelType: 'Petrol',
      listingType: 'Sale',
      location: 'Cairo',
      seller: owner.user.id,
    })),
  );
  const a = await ok('/vehicles?listingType=Sale&sort=price_asc&limit=2'),
    b = await ok('/vehicles?listingType=Sale&sort=price_asc&limit=2&page=2');
  assert.equal(a.count, 5);
  assert.equal(a.totalPages, 3);
  assert.deepEqual(
    a.vehicles.map((v) => v.price),
    [200, 200],
  );
  assert.deepEqual(
    b.vehicles.map((v) => v.price),
    [300, 400],
  );
  assert.equal(new Set([...a.vehicles, ...b.vehicles].map((v) => v._id)).size, 4);
  for (const q of ['page=0', 'page=-1', 'limit=100', 'sort=bad', 'page=1.5'])
    assert.equal((await req('/vehicles?' + q)).status, 400);
});
test('Notifications are private, readable and emitted once per transaction', async () => {
  const b = await book(5, 7);
  const a = await ok('/notifications', 'GET', undefined, owner.token);
  assert.ok(a.unread > 0);
  assert.ok(a.items.some((n) => n.title === 'New rental request'));
  const n = a.items.find((n) => n.title === 'New rental request');
  assert.equal(
    (await req('/notifications/' + n._id + '/read', 'PATCH', {}, other.token)).status,
    404,
  );
  await ok('/notifications/' + n._id + '/read', 'PATCH', {}, owner.token);
  assert.ok(
    (await ok('/notifications', 'GET', undefined, owner.token)).items.find((x) => x._id === n._id)
      .readAt,
  );
  await ok('/notifications/read-all', 'PATCH', {}, owner.token);
  assert.equal((await ok('/notifications', 'GET', undefined, owner.token)).unread, 0);
  await approve(b);
  assert.ok(
    (await ok('/notifications', 'GET', undefined, buyer.token)).items.some(
      (n) => n.title === 'Rental confirmed',
    ),
  );
});
test('Availability excludes expired requests and exposes no participant data', async () => {
  const b = await book(10, 12);
  let a = await ok(
    '/vehicles/' +
      rental._id +
      '/availability?from=' +
      encodeURIComponent(day(9)) +
      '&to=' +
      encodeURIComponent(day(13)),
  );
  assert.equal(a.intervals.length, 1);
  assert.deepEqual(Object.keys(a.intervals[0]).sort(), ['endDate', 'startDate', 'status']);
  assert.equal(
    (await req('/vehicles/' + rental._id + '/availability?exclude=' + b._id)).status,
    403,
  );
  assert.equal(
    (
      await req(
        '/vehicles/' + rental._id + '/availability?exclude=' + b._id,
        'GET',
        undefined,
        other.token,
      )
    ).status,
    403,
  );
  a = await ok(
    '/vehicles/' + rental._id + '/availability?exclude=' + b._id,
    'GET',
    undefined,
    buyer.token,
  );
  assert.equal(
    a.intervals.some((i) => i.startDate === b.startDate),
    false,
  );
  await require('../models/Booking').updateOne(
    { _id: b._id },
    { $set: { expiresAt: new Date(Date.now() - 1000) } },
  );
  a = await ok('/vehicles/' + rental._id + '/availability');
  assert.equal(
    a.intervals.some((i) => i.startDate === b.startDate),
    false,
  );
  await ok('/bookings/my-bookings', 'GET', undefined, buyer.token);
  assert.equal((await require('../models/Booking').findById(b._id)).status, 'Expired');
  assert.equal(
    (await req('/bookings/' + b._id + '/status', 'PATCH', { status: 'Confirmed' }, owner.token))
      .status,
    409,
  );
  await book(10, 12, other);
});
test('Confirmed cancellations reverse demo payments and release the dates', async () => {
  const b = await book(15, 17);
  await approve(b);
  await ok('/bookings/' + b._id + '/demo-payment', 'POST', { confirmDemo: true }, buyer.token);
  assert.equal((await req('/bookings/' + b._id + '/cancel', 'PATCH', {}, other.token)).status, 403);
  const r = await ok('/bookings/' + b._id + '/cancel', 'PATCH', {}, owner.token);
  assert.equal(r.booking.status, 'Cancelled');
  assert.equal(r.booking.payment.status, 'Refunded');
  assert.ok(r.booking.payment.refundedAt);
  await book(15, 17, other);
  assert.equal(
    (await req('/bookings/' + b._id + '/demo-payment', 'POST', { confirmDemo: true }, buyer.token))
      .status,
    409,
  );
});
test('Rescheduling requires approval, keeps original dates and rechecks conflicts', async () => {
  const b = await book(20, 22);
  await approve(b);
  await ok('/bookings/' + b._id + '/demo-payment', 'POST', { confirmDemo: true }, buyer.token);
  const change = { startDate: day(25), endDate: day(28) };
  assert.equal(
    (await req('/bookings/' + b._id + '/reschedule', 'POST', change, owner.token)).status,
    403,
  );
  const proposal = await ok('/bookings/' + b._id + '/reschedule', 'POST', change, buyer.token);
  assert.equal(proposal.booking.startDate, b.startDate);
  assert.equal(proposal.booking.changeRequest.status, 'Pending');
  assert.equal(
    (
      await req(
        '/bookings',
        'POST',
        { vehicleId: rental._id, startDate: b.startDate, endDate: b.endDate },
        other.token,
      )
    ).status,
    409,
  );
  const competing = await book(25, 28, other);
  assert.equal(
    (await req('/bookings/' + b._id + '/reschedule', 'PATCH', { decision: 'Approve' }, owner.token))
      .status,
    409,
  );
  await ok('/bookings/' + competing._id + '/cancel', 'PATCH', {}, other.token);
  assert.equal(
    (await req('/bookings/' + b._id + '/reschedule', 'PATCH', { decision: 'Approve' }, buyer.token))
      .status,
    403,
  );
  const r = await ok(
    '/bookings/' + b._id + '/reschedule',
    'PATCH',
    { decision: 'Approve' },
    owner.token,
  );
  assert.equal(r.booking.totalDays, 3);
  assert.equal(r.booking.totalPrice, 3000);
  assert.equal(r.booking.payment.status, 'Unpaid');
  assert.equal(r.booking.paymentHistory[0].status, 'Refunded');
  assert.equal(r.booking.changeRequest.status, 'Approved');
  await book(20, 22, other);
  const Booking = require('../models/Booking');
  await Booking.updateOne(
    { _id: b._id },
    { $set: { startDate: new Date(Date.now() - 172800000), endDate: new Date(Date.now() - 1000) } },
  );
  await ok('/bookings/my-bookings', 'GET', undefined, buyer.token);
  assert.equal((await Booking.findById(b._id)).status, 'Completed');
});
test('Enquiries and test drives are participant-only with tracked replies and decisions', async () => {
  const { inquiry: q } = await ok(
    '/inquiries',
    'POST',
    {
      vehicleId: sale._id,
      type: 'TestDrive',
      message: 'Could I view this car?',
      preferredDate: day(4),
    },
    buyer.token,
    201,
  );
  assert.equal((await req('/inquiries/' + q._id, 'GET', undefined, other.token)).status, 404);
  assert.equal(
    (await req('/inquiries/' + q._id + '/status', 'PATCH', { status: 'Accepted' }, buyer.token))
      .status,
    403,
  );
  await ok(
    '/inquiries/' + q._id + '/messages',
    'POST',
    { message: 'Yes, let us arrange it.' },
    owner.token,
  );
  const r = await ok('/inquiries/' + q._id, 'GET', undefined, buyer.token);
  assert.equal(r.messages.length, 2);
  assert.equal(r.messages[1].author.name, 'Owner');
  await ok('/inquiries/' + q._id + '/status', 'PATCH', { status: 'Accepted' }, owner.token);
  await ok('/inquiries/' + q._id + '/status', 'PATCH', { status: 'Closed' }, buyer.token);
  assert.equal(
    (await req('/inquiries/' + q._id + '/messages', 'POST', { message: 'Too late' }, owner.token))
      .status,
    409,
  );
  assert.equal(
    (
      await req(
        '/inquiries',
        'POST',
        { vehicleId: rental._id, type: 'Question', message: 'Hello' },
        buyer.token,
      )
    ).status,
    404,
  );
});
test('Admin moderation, reports and support are protected and notify affected users', async () => {
  assert.equal((await req('/admin/summary', 'GET', undefined, buyer.token)).status, 403);
  await ok('/admin/summary', 'GET', undefined, admin.token);
  await ok(
    '/admin/vehicles/' + sale._id,
    'PATCH',
    { moderationStatus: 'Hidden', reason: 'Please correct the listing details.' },
    admin.token,
  );
  assert.equal((await req('/vehicles/' + sale._id)).status, 404);
  assert.ok(!(await ok('/vehicles?listingType=Sale')).vehicles.some((v) => v._id === sale._id));
  await ok('/vehicles/' + sale._id, 'GET', undefined, owner.token);
  assert.equal(
    (await ok('/vehicles/' + sale._id, 'PUT', { moderationStatus: 'Published' }, owner.token))
      .vehicle.moderationStatus,
    'Hidden',
  );
  await ok('/admin/vehicles/' + sale._id, 'PATCH', { moderationStatus: 'Published' }, admin.token);
  await ok(
    '/reports',
    'POST',
    { vehicleId: sale._id, reason: 'Review this listing please.' },
    buyer.token,
    201,
  );
  const reports = await ok('/admin/reports', 'GET', undefined, admin.token);
  assert.ok(reports.items.length);
  await ok(
    '/admin/reports/' + reports.items[0]._id,
    'PATCH',
    { status: 'Resolved', note: 'Reviewed and corrected.' },
    admin.token,
  );
  const support = await ok(
    '/support',
    'POST',
    {
      name: 'Buyer',
      email: 'buyer@feature.test',
      topic: 'Rentals',
      message: 'Please help with my booking.',
    },
    buyer.token,
    201,
  );
  await ok(
    '/admin/support/' + support.id,
    'PATCH',
    { note: 'Your booking has been reviewed.' },
    admin.token,
  );
  assert.equal(
    (await ok('/support/mine', 'GET', undefined, buyer.token))[0].adminNote,
    'Your booking has been reviewed.',
  );
  assert.equal((await ok('/support/mine', 'GET', undefined, other.token)).length, 0);
  await ok('/admin/users/' + other.user.id, 'PATCH', { isSuspended: true }, admin.token);
  assert.equal((await req('/auth/profile', 'GET', undefined, other.token)).status, 403);
  assert.equal(
    (
      await req('/auth/login', 'POST', {
        email: 'other@feature.test',
        password: 'original-password',
      })
    ).status,
    403,
  );
  await ok('/admin/users/' + other.user.id, 'PATCH', { isSuspended: false }, admin.token);
  assert.equal((await req('/auth/profile', 'GET', undefined, other.token)).status, 401);
  await ok('/auth/login', 'POST', { email: 'other@feature.test', password: 'original-password' });
});
test('Recovery stores only hashes, uses private mail, expires and revokes existing sessions', async () => {
  const a = await ok(
      '/auth/forgot-password',
      'POST',
      { email: 'buyer@feature.test' },
      undefined,
      202,
    ),
    b = await ok(
      '/auth/forgot-password',
      'POST',
      { email: 'missing@feature.test' },
      undefined,
      202,
    );
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(a).includes('token'), false);
  assert.equal((await req('/admin/mailbox', 'GET', undefined, buyer.token)).status, 403);
  const mailbox = await ok('/admin/mailbox', 'GET', undefined, admin.token);
  assert.equal(mailbox.items.length, 1);
  const raw = new URL(mailbox.items[0].resetUrl).searchParams.get('token');
  const User = require('../models/User'),
    u = await User.findById(buyer.user.id).select('+resetTokenHash +resetTokenExpires');
  assert.notEqual(u.resetTokenHash, raw);
  assert.equal(u.resetTokenHash, crypto.createHash('sha256').update(raw).digest('hex'));
  assert.ok(+u.resetTokenExpires > Date.now());
  await ok('/auth/forgot-password', 'POST', { email: 'buyer@feature.test' }, undefined, 202);
  assert.equal((await ok('/admin/mailbox', 'GET', undefined, admin.token)).items.length, 1);
  await ok('/auth/reset-password', 'POST', { token: raw, newPassword: 'new-feature-password' });
  assert.equal(
    (await req('/auth/reset-password', 'POST', { token: raw, newPassword: 'again-password' }))
      .status,
    400,
  );
  assert.equal((await req('/auth/profile', 'GET', undefined, buyer.token)).status, 401);
  assert.equal(
    (
      await req('/auth/login', 'POST', {
        email: 'buyer@feature.test',
        password: 'original-password',
      })
    ).status,
    401,
  );
  await ok('/auth/login', 'POST', {
    email: 'buyer@feature.test',
    password: 'new-feature-password',
  });
  await User.updateOne(
    { _id: buyer.user.id },
    {
      $set: {
        resetTokenHash: crypto.createHash('sha256').update('a'.repeat(64)).digest('hex'),
        resetTokenExpires: new Date(Date.now() - 1),
      },
    },
  );
  assert.equal(
    (
      await req('/auth/reset-password', 'POST', {
        token: 'a'.repeat(64),
        newPassword: 'expired-password',
      })
    ).status,
    400,
  );
});

test('Vehicle filters combine exact make/model/body and bounded years', async () => {
  const result = await ok('/vehicles?brand=bmw&model=m4&bodyType=coupe&minYear=2024&maxYear=2027');
  assert.ok(result.count >= 1);
  assert.ok(
    result.vehicles.every(
      (v) => v.brand === 'BMW' && v.model === 'M4' && v.bodyType === 'Coupe' && v.year >= 2024,
    ),
  );
  assert.equal((await ok('/vehicles?brand=BMW&model=Missing')).count, 0);
  for (const query of [
    'minYear=2028',
    'minYear=1979',
    'maxYear=2024.5',
    'minYear=2025&maxYear=2020',
  ])
    assert.equal((await req('/vehicles?' + query)).status, 400);
});

test('Admin edits member details, removes reversibly, and protects roles and active bookings', async () => {
  const User = require('../models/User'),
    Vehicle = require('../models/Vehicle');
  await ok(
    '/auth/register',
    'POST',
    { name: 'Managed member', email: 'managed@feature.test', password: 'original-password' },
    undefined,
    202,
  );
  const managed = await ok('/auth/login', 'POST', {
    email: 'managed@feature.test',
    password: 'original-password',
  });
  const member = await ok('/auth/login', 'POST', {
    email: 'buyer@feature.test',
    password: 'new-feature-password',
  });
  const v = (
    await ok(
      '/vehicles',
      'POST',
      {
        title: 'Managed listing',
        brand: 'BMW',
        model: 'M4',
        year: 2024,
        price: 1000,
        description: 'Test fixture',
        mileage: 100,
        transmission: 'Automatic',
        fuelType: 'Petrol',
        listingType: 'Sale',
        location: 'Cairo',
      },
      managed.token,
      201,
    )
  ).vehicle;
  assert.equal(
    (
      await req(
        '/admin/users/' + managed.user.id + '/profile',
        'PATCH',
        { name: 'No' },
        member.token,
      )
    ).status,
    403,
  );
  await ok(
    '/admin/users/' + managed.user.id + '/profile',
    'PATCH',
    { name: 'Corrected name', email: 'corrected@feature.test', phone: '01012345678' },
    admin.token,
  );
  assert.equal((await req('/auth/profile', 'GET', undefined, managed.token)).status, 401);
  assert.equal(
    (
      await req(
        '/admin/users/' + managed.user.id + '/profile',
        'PATCH',
        { role: 'admin' },
        admin.token,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await req(
        '/admin/users/' + admin.user.id + '/archive',
        'PATCH',
        { archived: true },
        admin.token,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await req(
        '/admin/users/' + owner.user.id + '/archive',
        'PATCH',
        { archived: true },
        admin.token,
      )
    ).status,
    409,
  );
  await ok(
    '/admin/users/' + managed.user.id + '/archive',
    'PATCH',
    { archived: true },
    admin.token,
  );
  assert.equal(
    (
      await req('/auth/login', 'POST', {
        email: 'corrected@feature.test',
        password: 'original-password',
      })
    ).status,
    403,
  );
  assert.equal((await req('/vehicles/' + v._id)).status, 404);
  assert.ok(
    !(await ok('/admin/users', 'GET', undefined, admin.token)).items.some(
      (u) => String(u._id) === managed.user.id,
    ),
  );
  assert.ok(
    (await ok('/admin/users?status=Removed', 'GET', undefined, admin.token)).items.some(
      (u) => String(u._id) === managed.user.id,
    ),
  );
  assert.equal(
    (await req('/admin/vehicles/' + v._id, 'PATCH', { moderationStatus: 'Published' }, admin.token))
      .status,
    409,
  );
  await ok(
    '/admin/users/' + managed.user.id + '/archive',
    'PATCH',
    { archived: false },
    admin.token,
  );
  assert.equal((await User.findById(managed.user.id)).archivedAt, null);
  assert.equal((await Vehicle.findById(v._id)).moderationStatus, 'Published');
  await ok(
    '/admin/vehicles/' + v._id,
    'PATCH',
    { moderationStatus: 'Hidden', reason: 'Separate moderation decision' },
    admin.token,
  );
  await ok(
    '/admin/users/' + managed.user.id + '/archive',
    'PATCH',
    { archived: true },
    admin.token,
  );
  await ok(
    '/admin/users/' + managed.user.id + '/archive',
    'PATCH',
    { archived: false },
    admin.token,
  );
  assert.equal((await Vehicle.findById(v._id)).moderationStatus, 'Hidden');
  await ok('/vehicles/' + v._id, 'PUT', { title: 'Admin corrected listing' }, admin.token);
  assert.equal((await req('/vehicles/' + v._id, 'DELETE', undefined, member.token)).status, 403);
  await ok('/vehicles/' + v._id, 'DELETE', undefined, admin.token);
  assert.equal(await Vehicle.findById(v._id), null);
});
