process.env.MONGOMS_DOWNLOAD_DIR ||= require('path').resolve(
  __dirname,
  '../node_modules/.cache/mongodb-binaries',
);
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs/promises'),
  os = require('os'),
  path = require('path'),
  crypto = require('crypto'),
  mongoose = require('mongoose'),
  bcrypt = require('bcryptjs');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const { seedDemo, resetDemo } = require('../scripts/seedDemo');
const { PREFIX, personas, keyFor, idFor } = require('../data/demoScenario');
const models = Object.fromEntries(
  [
    'User',
    'Vehicle',
    'Booking',
    'Favorite',
    'Inquiry',
    'Notification',
    'Report',
    'SupportTicket',
  ].map((name) => [name, require('../models/' + name)]),
);
const expected = {
  User: 6,
  Vehicle: 45,
  Booking: 8,
  Favorite: 6,
  Inquiry: 6,
  Notification: 12,
  Report: 3,
  SupportTicket: 3,
  Mailbox: 1,
};
let db,
  dir,
  server,
  api,
  password,
  realAdmin,
  first,
  realRows = [],
  realMail;
const owned = { demoKey: { $regex: '^' + PREFIX } };
const get = (name, key) => models[name].collection.findOne({ _id: idFor(name, key) });
async function snapshots() {
  return Promise.all(
    realRows.map(async ([name, id]) => [
      name,
      id,
      JSON.stringify(await models[name].collection.findOne({ _id: id })),
    ]),
  );
}
async function counts() {
  const result = {};
  for (const [name, Model] of Object.entries(models))
    result[name] = await Model.collection.countDocuments(owned);
  result.Mailbox = (await fs.readdir(dir)).filter(
    (name) => name === String(idFor('Mailbox', 'buyer-reset')) + '.json',
  ).length;
  return result;
}
async function request(url, method = 'GET', body, token) {
  const r = await fetch(api + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, data: await r.json() };
}
async function login(key) {
  const email = key === 'admin' ? realAdmin.email : personas.find((p) => p[0] === key)[2];
  const result = await request('/auth/login', 'POST', { email, password });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  return result.data.token;
}
before(async () => {
  password = crypto.randomBytes(24).toString('base64url');
  process.env.DEMO_PASSWORD = password;
  process.env.MAIL_MODE = 'demo';
  process.env.CLIENT_URL = 'http://localhost:5173';
  process.env.APP_URL = 'http://localhost:5173';
  process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'motorhub-scenario-test-'));
  process.env.MAIL_OUTBOX_DIR = dir;
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(db.getUri('scenario_test'));
  await Promise.all(Object.values(models).map((Model) => Model.init()));
  realAdmin = await models.User.create({
    name: 'Existing administrator',
    email: 'existing.admin@example.test',
    password: await bcrypt.hash(password, 12),
    role: 'admin',
  });
  const realOwner = await models.User.create({
    name: 'Existing owner',
    email: 'real.owner@motorhub.example',
    password: await bcrypt.hash(crypto.randomBytes(20).toString('hex'), 12),
  });
  const realRenter = await models.User.create({
    name: 'Existing customer',
    email: 'real.customer@example.test',
    password: await bcrypt.hash(crypto.randomBytes(20).toString('hex'), 12),
  });
  const { demoKey: _demoKey, isDemo: _isDemo, ...fields } = require('../data/demoVehicles')[0];
  const realVehicle = await models.Vehicle.create({
    ...fields,
    seller: realOwner._id,
    title: 'Existing real listing',
  });
  const legacy = await models.Vehicle.create({
    ...fields,
    seller: realOwner._id,
    title: 'Older demo listing',
    isDemo: true,
    demoKey: 'motorhub-demo-v1-legacy',
    price: 42,
  });
  const booking = await models.Booking.create({
    vehicle: realVehicle._id,
    owner: realOwner._id,
    renter: realRenter._id,
    startDate: new Date(Date.now() + 10 * 86400000),
    endDate: new Date(Date.now() + 12 * 86400000),
    totalDays: 2,
    totalPrice: 200,
    status: 'Confirmed',
  });
  const favorite = await models.Favorite.create({ user: realRenter._id, vehicle: realVehicle._id });
  const inquiry = await models.Inquiry.create({
    buyer: realRenter._id,
    seller: realOwner._id,
    vehicle: realVehicle._id,
    type: 'Question',
    messages: [{ author: realRenter._id, text: 'Existing conversation' }],
  });
  const notification = await models.Notification.create({
    user: realRenter._id,
    title: 'Existing update',
    message: 'Preserve this update',
    href: '/dashboard',
  });
  const report = await models.Report.create({
    reporter: realRenter._id,
    vehicle: realVehicle._id,
    reason: 'Existing report',
  });
  const support = await models.SupportTicket.create({
    user: realRenter._id,
    name: 'Existing customer',
    email: 'real.customer@example.test',
    topic: 'Other',
    message: 'Existing ticket',
  });
  realRows = [
    ['User', realAdmin._id],
    ['User', realOwner._id],
    ['User', realRenter._id],
    ['Vehicle', realVehicle._id],
    ['Vehicle', legacy._id],
    ['Booking', booking._id],
    ['Favorite', favorite._id],
    ['Inquiry', inquiry._id],
    ['Notification', notification._id],
    ['Report', report._id],
    ['SupportTicket', support._id],
  ];
  realMail = {
    id: crypto.randomUUID(),
    to: 'real.customer@example.test',
    subject: 'Existing local message',
    text: 'Do not replace this message',
    createdAt: new Date().toISOString(),
  };
  await fs.writeFile(path.join(dir, realMail.id + '.json'), JSON.stringify(realMail));
  server = require('../app').listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  api = 'http://127.0.0.1:' + server.address().port + '/api';
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (db) await db.stop();
  if (dir) await fs.rm(dir, { recursive: true, force: true });
});

test('Instructor demo scenario is complete, repeatable, fresh and scoped to owned records', async (t) => {
  await t.test('missing password fails before any writes', async () => {
    const original = process.env.DEMO_PASSWORD;
    delete process.env.DEMO_PASSWORD;
    try {
      await assert.rejects(seedDemo(), /DEMO_PASSWORD is missing/);
      assert.equal(await models.User.collection.countDocuments(owned), 0);
    } finally {
      process.env.DEMO_PASSWORD = original;
    }
  });
  await t.test(
    'two seed runs produce one copy of each fixed record and preserve edits',
    async () => {
      const before = await snapshots();
      first = await seedDemo();
      assert.deepEqual(first.counts, expected);
      await models.Vehicle.updateOne(
        { _id: idFor('Vehicle', 'sale-gallery') },
        { $set: { price: 42 } },
      );
      const second = await seedDemo();
      assert.deepEqual(second.counts, expected);
      assert.equal(
        Object.values(second.inserted).reduce((a, b) => a + b, 0),
        0,
      );
      assert.equal((await get('Vehicle', 'sale-gallery')).price, 42);
      assert.deepEqual(await snapshots(), before);
      assert.equal((await fs.readdir(dir)).filter((name) => name.endsWith('.json')).length, 2);
      assert.equal(JSON.stringify(second.accounts).includes(password), false);
    },
  );
  await t.test('seed requires the existing administrator and bootstrap reuses it', async () => {
    const before = await snapshots();
    const result = await require('../scripts/createDemoAdmin').createDemoAdmin({
      credentialFile: path.join(dir, 'unused-credentials.json'),
    });
    assert.equal(result.created, false);
    assert.equal(result.email, realAdmin.email);
    await models.User.collection.updateOne({ _id: realAdmin._id }, { $set: { role: 'user' } });
    try {
      await assert.rejects(seedDemo(), /existing active administrator is required/);
      assert.equal(await get('User', 'admin'), null);
    } finally {
      await models.User.collection.updateOne({ _id: realAdmin._id }, { $set: { role: 'admin' } });
    }
    assert.deepEqual(await snapshots(), before);
  });
  await t.test(
    'profile refresh removes the extra admin and preserves the real admin and live conversations',
    async () => {
      const before = await snapshots();
      const oldAdmin = idFor('User', 'admin');
      await models.User.collection.insertOne({
        _id: oldAdmin,
        demoKey: keyFor('User', 'admin'),
        name: 'Demo Administrator',
        email: 'instructor.admin@motorhub.example',
        role: 'admin',
        password: await bcrypt.hash(password, 12),
      });
      await models.Report.collection.updateOne(
        { _id: idFor('Report', 'resolved') },
        { $set: { reviewedBy: oldAdmin } },
      );
      const owner = await models.User.create({
        name: 'MotorHub Demo Garage',
        email: 'demo.owner@motorhub.example',
        role: 'user',
        password: await bcrypt.hash(password, 12),
      });
      const notification = await models.Notification.create({
        user: oldAdmin,
        title: 'Existing account activity',
        message: 'Preserve this record',
        href: '/admin',
      });
      await models.User.collection.updateOne(
        { _id: idFor('User', 'seller-a') },
        { $set: { name: 'Demo Seller A', email: 'instructor.seller-a@motorhub.example' } },
      );
      await models.Inquiry.collection.updateOne(
        { _id: idFor('Inquiry', 'question-open') },
        {
          $set: {
            'messages.0.text': 'Does the demo car have a service history?',
            status: 'Closed',
          },
        },
      );
      await models.Inquiry.collection.updateOne(
        { _id: idFor('Inquiry', 'question-open') },
        {
          $push: {
            messages: {
              author: idFor('User', 'buyer'),
              text: 'Please keep my latest message.',
              at: new Date(),
            },
          },
        },
      );
      const buyerPassword = await bcrypt.hash(crypto.randomBytes(24).toString('base64url'), 12);
      await models.User.collection.updateOne(
        { _id: idFor('User', 'buyer') },
        { $set: { password: buyerPassword } },
      );
      try {
        await seedDemo({ refreshProfiles: true });
        assert.equal(await get('User', 'admin'), null);
        assert.equal(await models.User.countDocuments({ role: 'admin' }), 1);
        assert.equal((await get('User', 'seller-a')).name, 'Ahmed Hassan');
        assert.equal((await get('User', 'seller-a')).email, 'ahmed.hassan@motorhub.example');
        assert.equal((await get('User', 'buyer')).password, buyerPassword);
        assert.equal(String((await get('Report', 'resolved')).reviewedBy), String(realAdmin._id));
        assert.equal(
          String((await models.Notification.findById(notification._id)).user),
          String(realAdmin._id),
        );
        const garage = await models.User.collection.findOne({ _id: owner._id });
        assert.equal(garage.name, 'Kareem Mansour');
        assert.equal(garage.password, owner.password);
        const thread = await get('Inquiry', 'question-open');
        assert.equal(thread.status, 'Closed');
        assert.equal(thread.messages.length, 4);
        assert.equal(thread.messages[0].text, 'Does the car have a service history?');
        assert.equal(thread.messages[3].text, 'Please keep my latest message.');
        await seedDemo({ refreshProfiles: true });
        assert.equal(await models.User.countDocuments({ role: 'admin' }), 1);
        assert.deepEqual(await snapshots(), before);
        assert.deepEqual(await counts(), expected);
      } finally {
        await models.Notification.deleteOne({ _id: notification._id });
        await models.User.deleteOne({ _id: owner._id });
        await resetDemo();
      }
    },
  );
  await t.test(
    'every required listing, booking, enquiry, notice and support state exists',
    async () => {
      const users = await models.User.collection.find(owned).toArray();
      assert.equal(users.filter((u) => u.role === 'admin').length, 0);
      assert.equal(users.filter((u) => u.isSuspended).length, 1);
      for (const user of users) {
        assert.ok(user.email.endsWith('@motorhub.example'));
        assert.ok(user.phone);
        assert.ok(await bcrypt.compare(password, user.password));
      }
      const empty = idFor('User', 'empty');
      for (const [name, filter] of [
        ['Vehicle', { seller: empty }],
        ['Favorite', { user: empty }],
        ['Booking', { $or: [{ renter: empty }, { owner: empty }] }],
        ['Notification', { user: empty }],
        ['Inquiry', { $or: [{ buyer: empty }, { seller: empty }] }],
      ])
        assert.equal(await models[name].countDocuments(filter), 0, name);
      assert.equal((await get('Vehicle', 'sale-gallery')).images.length, 5);
      assert.equal(await get('Vehicle', 'sale-placeholder'), null);
      assert.equal((await get('Vehicle', 'sale-sold')).status, 'Sold');
      assert.equal((await get('Vehicle', 'rental-rented')).status, 'Rented');
      assert.equal((await get('Vehicle', 'sale-hidden')).moderationStatus, 'Hidden');
      assert.ok((await get('Vehicle', 'sale-hidden')).moderationReason);
      assert.equal((await get('Booking', 'pending')).status, 'Pending');
      assert.equal((await get('Booking', 'checkout')).payment.status, 'Unpaid');
      assert.equal((await get('Booking', 'paid')).payment.status, 'Paid');
      assert.equal((await get('Booking', 'reschedule')).changeRequest.status, 'Pending');
      assert.equal((await get('Booking', 'completed')).status, 'Completed');
      assert.ok((await get('Booking', 'completed')).endDate < new Date());
      assert.equal((await get('Booking', 'cancelled-refunded')).payment.status, 'Refunded');
      assert.ok((await get('Booking', 'cancelled-refunded')).payment.refundedAt);
      assert.equal((await get('Booking', 'rejected')).status, 'Rejected');
      assert.equal((await get('Booking', 'expired')).status, 'Expired');
      assert.equal((await get('Inquiry', 'question-open')).messages.length, 3);
      for (const [key, status] of [
        ['question-open', 'Open'],
        ['test-drive-open', 'Open'],
        ['test-drive-accepted', 'Accepted'],
        ['test-drive-declined', 'Declined'],
        ['question-closed', 'Closed'],
        ['renter-question', 'Open'],
      ])
        assert.equal((await get('Inquiry', key)).status, status);
      for (const key of ['renter', 'buyer'])
        assert.equal(await models.Favorite.countDocuments({ user: idFor('User', key) }), 3);
      for (const key of ['renter', 'seller-a', 'buyer']) {
        const rows = await models.Notification.find({ user: idFor('User', key) }).lean();
        assert.ok(rows.some((n) => n.readAt));
        assert.ok(rows.some((n) => !n.readAt));
      }
      for (const [key, status] of [
        ['open', 'Open'],
        ['resolved', 'Resolved'],
        ['dismissed', 'Dismissed'],
      ])
        assert.equal((await get('Report', key)).status, status);
      assert.equal((await get('SupportTicket', 'open-user')).status, 'Open');
      assert.equal((await get('SupportTicket', 'open-guest')).user, undefined);
      assert.ok((await get('SupportTicket', 'resolved')).adminNote);
      const sales = (await request('/vehicles?listingType=Sale')).data;
      assert.equal(sales.totalPages, 3);
      const rentals = (await request('/vehicles?listingType=Rent')).data;
      assert.equal(rentals.totalPages, 2);
      const inventory = await models.Vehicle.find(owned).lean();
      assert.equal(inventory.filter((v) => v.listingType === 'Sale').length, 31);
      assert.equal(inventory.filter((v) => v.listingType === 'Rent').length, 14);
      assert.ok(inventory.filter((v) => v.images.length >= 4).length >= 12);
      assert.equal(inventory.filter((v) => v.condition === 'New').length, 12);
      assert.ok(
        inventory
          .filter((v) => v.condition === 'New')
          .every((v) => v.mileage === 0 && v.images.length >= 3),
      );
      assert.ok(inventory.every((v) => v.images.length >= 3));
      const newSales = (await request('/vehicles?listingType=Sale&limit=48')).data;
      assert.equal(newSales.vehicles.filter((v) => v.condition === 'New').length, 12);

      assert.ok(inventory.every((v) => !v.title.includes('DEMO')));
      const saleModels = new Set(
        inventory.filter((v) => v.listingType === 'Sale').map((v) => v.brand + v.model),
      );
      assert.ok(
        inventory
          .filter((v) => v.listingType === 'Rent')
          .every((v) => !saleModels.has(v.brand + v.model)),
      );
      for (const model of ['Corolla', 'Elantra CN7', 'Cerato', 'Sunny', 'ZS', 'Optra']) {
        assert.ok(
          inventory.some((v) => v.listingType === 'Rent' && v.model === model),
          model,
        );
      }
      for (const v of inventory)
        for (const image of v.images) {
          assert.ok(
            (await fs.stat(path.join(__dirname, '../../frontend/public', image))).size > 1000,
          );
        }
    },
  );
  await t.test(
    'pending dates, reschedule and reset link are valid immediately after seeding',
    async () => {
      for (const booking of await models.Booking.find({ ...owned, status: 'Pending' }).lean()) {
        assert.ok(booking.startDate > new Date());
        assert.ok(booking.expiresAt > new Date());
        assert.ok(booking.endDate > booking.startDate);
      }
      const change = (await get('Booking', 'reschedule')).changeRequest;
      assert.ok(change.startDate > new Date());
      assert.ok(change.expiresAt > new Date());
      for (const key of ['test-drive-open', 'test-drive-accepted'])
        assert.ok((await get('Inquiry', key)).preferredDate > new Date());
      const buyer = await get('User', 'buyer');
      const message = JSON.parse(await fs.readFile(first.mailboxFile, 'utf8'));
      const token = new URL(message.resetUrl).searchParams.get('token');
      assert.ok(buyer.resetTokenExpires > new Date());
      assert.equal(buyer.resetTokenHash, crypto.createHash('sha256').update(token).digest('hex'));
      assert.notEqual(buyer.resetTokenHash, token);
      const availability = await request(
        '/vehicles/' + idFor('Vehicle', 'rental-calendar') + '/availability',
      );
      assert.equal(availability.status, 200);
      assert.equal(availability.data.intervals.length, 4);
      for (const name of ['User', 'Vehicle', 'Booking']) {
        const rows = await models[name].collection.find(owned).toArray();
        const days = new Set(rows.map((r) => r.createdAt.toISOString().slice(0, 10)));
        assert.ok(days.size >= 4);
        assert.ok(
          rows.every(
            (r) => r.createdAt >= new Date(Date.now() - 7 * 86400000) && r.createdAt <= new Date(),
          ),
        );
      }
    },
  );
  await t.test(
    'demo reset refreshes dates, ownership keys, counts and all state variants',
    async () => {
      const before = await snapshots(),
        old = await get('User', 'buyer'),
        oldToken = await login('renter');
      await models.Booking.updateOne(
        { _id: idFor('Booking', 'pending') },
        { $set: { status: 'Rejected' } },
      );
      await models.User.updateOne(
        { _id: idFor('User', 'suspended') },
        { $set: { isSuspended: false } },
      );
      const result = await resetDemo({ now: new Date(Date.now() + 1000) });
      assert.deepEqual(result.counts, expected);
      assert.deepEqual(await counts(), expected);
      assert.equal((await get('Booking', 'pending')).status, 'Pending');
      assert.equal((await get('User', 'suspended')).isSuspended, true);
      assert.notEqual((await get('Vehicle', 'sale-gallery')).price, 42);
      assert.ok((await get('User', 'buyer')).tokenVersion > old.tokenVersion);
      assert.equal((await request('/auth/profile', 'GET', undefined, oldToken)).status, 401);
      assert.deepEqual(await snapshots(), before);
      assert.deepEqual(
        JSON.parse(await fs.readFile(path.join(dir, realMail.id + '.json'), 'utf8')),
        realMail,
      );
      await resetDemo();
      assert.deepEqual(await counts(), expected);
    },
  );
  await t.test('reset preserves a live-created favorite occupying a seeded pair', async () => {
    const record = await get('Favorite', 'buyer-gallery');
    await models.Favorite.collection.deleteOne({ _id: record._id, demoKey: record.demoKey });
    const live = await models.Favorite.create({ user: record.user, vehicle: record.vehicle });
    const before = JSON.stringify(await models.Favorite.collection.findOne({ _id: live._id }));
    const result = await resetDemo();
    assert.ok(result.preservedFavorites.includes('buyer-gallery'));
    assert.equal(
      JSON.stringify(await models.Favorite.collection.findOne({ _id: live._id })),
      before,
    );
    assert.equal(await models.Favorite.countDocuments({ user: record.user }), 3);
    await models.Favorite.deleteOne({ _id: live._id });
    await seedDemo();
    assert.deepEqual(await counts(), expected);
  });
  await t.test(
    'ownership and email collisions abort without deleting other scenario data',
    async () => {
      const original = await get('User', 'empty');
      await models.User.collection.deleteOne({ _id: original._id });
      const collision = { ...original, email: 'unowned@motorhub.example' };
      delete collision.demoKey;
      await models.User.collection.insertOne(collision);
      const before = await snapshots(),
        bookingBefore = JSON.stringify(await get('Booking', 'pending'));
      await assert.rejects(resetDemo(), /unowned account/);
      assert.deepEqual(await snapshots(), before);
      assert.equal(JSON.stringify(await get('Booking', 'pending')), bookingBefore);
      await models.User.collection.deleteOne({ _id: original._id });
      await models.User.collection.insertOne(original);
      const seller = await get('User', 'seller-a');
      await models.User.collection.deleteOne({ _id: seller._id });
      const outsider = { ...seller, _id: new mongoose.Types.ObjectId() };
      delete outsider.demoKey;
      await models.User.collection.insertOne(outsider);
      await assert.rejects(resetDemo(), /email is already occupied/);
      assert.equal(JSON.stringify(await get('Booking', 'pending')), bookingBefore);
      await models.User.collection.deleteOne({ _id: outsider._id });
      await models.User.collection.insertOne(seller);
    },
  );

  await t.test('conflicting live reservations abort reset without changing the data', async () => {
    const original = await get('Booking', 'pending');
    await models.Booking.collection.updateOne(
      { _id: original._id },
      { $set: { status: 'Cancelled' } },
    );
    const customer = realRows.find(([name]) => name === 'User')[1];
    const live = await models.Booking.create({
      vehicle: original.vehicle,
      owner: original.owner,
      renter: customer,
      startDate: original.startDate,
      endDate: original.endDate,
      totalDays: 2,
      totalPrice: 100,
      status: 'Confirmed',
    });
    const before = JSON.stringify(await models.Booking.collection.findOne({ _id: live._id }));
    await assert.rejects(resetDemo(), /another active reservation/);
    assert.equal(
      JSON.stringify(await models.Booking.collection.findOne({ _id: live._id })),
      before,
    );
    assert.equal((await get('Booking', 'pending')).status, 'Cancelled');
    await models.Booking.deleteOne({ _id: live._id });
    await models.Booking.collection.replaceOne({ _id: original._id }, original);
  });
  await t.test(
    'inventory refresh updates only seeded presentation and retires known old duplicates',
    async () => {
      const before = await snapshots();
      const listing = await get('Vehicle', 'rental-calendar');
      const bookings = JSON.stringify(
        await models.Booking.collection.find({ vehicle: listing._id }).toArray(),
      );
      await models.Vehicle.collection.updateOne(
        { _id: listing._id },
        { $set: { title: 'Old seed title', bookingRevision: 11, status: 'Rented' } },
      );
      const legacy = await models.Vehicle.create({
        ...require('../data/demoVehicles')[0],
        seller: listing.seller,
      });
      const placeholderId = idFor('Vehicle', 'sale-placeholder');
      await models.Vehicle.collection.insertOne({
        ...require('../data/demoVehicles')[0],
        _id: placeholderId,
        demoKey: keyFor('Vehicle', 'sale-placeholder'),
        seller: listing.seller,
        images: [],
      });
      await models.Favorite.collection.insertOne({
        _id: idFor('Favorite', 'buyer-placeholder'),
        demoKey: keyFor('Favorite', 'buyer-placeholder'),
        user: idFor('User', 'buyer'),
        vehicle: placeholderId,
      });
      try {
        await seedDemo({ refreshInventory: true });
        assert.equal(await models.Vehicle.findById(placeholderId), null);
        assert.equal(await get('Favorite', 'buyer-placeholder'), null);
        assert.equal(
          String((await get('Favorite', 'buyer-new')).vehicle),
          String(idFor('Vehicle', 'sale-new-01')),
        );
        const refreshed = await get('Vehicle', 'rental-calendar');
        assert.equal(refreshed.title, '2022 Toyota Corolla');
        assert.equal(refreshed.bookingRevision, 11);
        assert.equal(refreshed.status, 'Rented');
        assert.equal(
          JSON.stringify(await models.Booking.collection.find({ vehicle: listing._id }).toArray()),
          bookings,
        );
        assert.equal((await models.Vehicle.findById(legacy._id)).moderationStatus, 'Hidden');
        assert.deepEqual(await snapshots(), before);
        await seedDemo({ refreshInventory: true });
        assert.deepEqual(await counts(), expected);
      } finally {
        await models.Vehicle.deleteOne({ _id: legacy._id });
        await resetDemo();
      }
    },
  );
  await t.test('an unowned file at the fixed mailbox path is not overwritten', async () => {
    const original = await fs.readFile(first.mailboxFile, 'utf8');
    const before = JSON.stringify(await get('Booking', 'pending'));
    await fs.writeFile(first.mailboxFile, JSON.stringify(realMail));
    try {
      await assert.rejects(resetDemo(), /unowned file/);
      assert.equal(JSON.stringify(await get('Booking', 'pending')), before);
      assert.deepEqual(JSON.parse(await fs.readFile(first.mailboxFile, 'utf8')), realMail);
    } finally {
      await fs.writeFile(first.mailboxFile, original);
    }
  });
  await t.test(
    'seeded records support live checkout, approvals, rescheduling, recovery and suspension',
    async () => {
      await resetDemo();
      const renter = await login('renter'),
        seller = await login('seller-a'),
        admin = await login('admin');
      const paid = await request(
        '/bookings/' + idFor('Booking', 'checkout') + '/demo-payment',
        'POST',
        { confirmDemo: true },
        renter,
      );
      assert.equal(paid.status, 200);
      assert.equal(paid.data.payment.status, 'Paid');
      assert.equal(
        (
          await request(
            '/bookings/' + idFor('Booking', 'pending') + '/status',
            'PATCH',
            { status: 'Confirmed' },
            seller,
          )
        ).status,
        200,
      );
      const change = await request(
        '/bookings/' + idFor('Booking', 'reschedule') + '/reschedule',
        'PATCH',
        { decision: 'Approve' },
        seller,
      );
      assert.equal(change.status, 200);
      assert.equal(change.data.booking.payment.status, 'Unpaid');
      assert.equal(change.data.booking.paymentHistory[0].status, 'Refunded');
      assert.equal((await get('Booking', 'reschedule')).demoKey, keyFor('Booking', 'reschedule'));
      assert.equal(
        (
          await request(
            '/inquiries/' + idFor('Inquiry', 'test-drive-open') + '/status',
            'PATCH',
            { status: 'Accepted' },
            seller,
          )
        ).status,
        200,
      );
      const email = personas.find((p) => p[0] === 'suspended')[2];
      assert.equal((await request('/auth/login', 'POST', { email, password })).status, 403);
      assert.equal(
        (
          await request(
            '/admin/users/' + idFor('User', 'suspended'),
            'PATCH',
            { isSuspended: false },
            admin,
          )
        ).status,
        200,
      );
      assert.equal((await request('/auth/login', 'POST', { email, password })).status, 200);
      const box = await request('/admin/mailbox', 'GET', undefined, admin);
      assert.equal(box.status, 200);
      const message = box.data.items.find((m) => m.demoKey === keyFor('Mailbox', 'buyer-reset'));
      const token = new URL(message.resetUrl).searchParams.get('token');
      assert.equal(
        (
          await request('/auth/reset-password', 'POST', {
            token,
            newPassword: crypto.randomBytes(24).toString('base64url'),
          })
        ).status,
        200,
      );
    },
  );
});
