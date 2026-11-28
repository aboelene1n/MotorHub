const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { personas, keyFor, idFor, buildScenario } = require('../data/demoScenario');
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

function requireDemoPassword() {
  const password = process.env.DEMO_PASSWORD;
  if (!password)
    throw new Error(
      'DEMO_PASSWORD is missing. Set DEMO_PASSWORD in backend/.env before seed:demo or demo:reset. No data was changed.',
    );
  if (password.length < 8 || !password.trim() || Buffer.byteLength(password) > 72)
    throw new Error(
      'DEMO_PASSWORD must contain at least 8 characters. Choose a shorter value if it exceeds bcrypt’s limit. No data was changed.',
    );
  return password;
}
function demoSettings() {
  if (require('../lib/mailer').mode() !== 'demo')
    throw new Error(
      'The instructor scenario needs MAIL_MODE=demo for its private reset inbox. Set it in backend/.env. No data was changed.',
    );
  const base = (process.env.APP_URL || process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')[0]
    .trim();
  let url;
  try {
    url = new URL(base);
  } catch {
    throw new Error('APP_URL must be the application origin, for example http://localhost:5173.');
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('APP_URL must be an http(s) application origin without a path or credentials.');
  return {
    base: url.origin,
    outbox: process.env.MAIL_OUTBOX_DIR || path.join(__dirname, '../.mailbox'),
  };
}

async function seedDemo({
  reset = false,
  refreshInventory = false,
  refreshProfiles = false,
  now = new Date(),
} = {}) {
  const password = requireDemoPassword();
  const { base, outbox } = demoSettings();
  if (mongoose.connection.readyState !== 1)
    throw new Error('Connect to a MongoDB replica set before running the demo seed.');
  if (!Number.isFinite(+now)) throw new Error('Invalid demo seed time.');
  await Promise.all(Object.values(models).map((Model) => Model.init()));
  const hashes = Object.fromEntries(
    await Promise.all(personas.map(async ([key]) => [key, await bcrypt.hash(password, 12)])),
  );
  const mailKey = keyFor('Mailbox', 'buyer-reset');
  const mailboxFile = path.join(outbox, String(idFor('Mailbox', 'buyer-reset')) + '.json');
  // The one fixed mailbox file is overwritten only when it carries our exact ownership key.
  try {
    const previous = JSON.parse(await fs.readFile(mailboxFile, 'utf8'));
    if (previous.demoKey !== mailKey)
      throw new Error('Demo mailbox path is occupied by an unowned file; nothing was changed.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await fs.mkdir(outbox, { recursive: true, mode: 0o700 });
  const rawToken = crypto.randomBytes(32).toString('hex');
  const resetUrl = `${base}/reset-password?token=${rawToken}`;
  const resetExpires = new Date(+now + 30 * 60000);
  const resetHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const session = await mongoose.startSession();
  let records, inserted, deleted, preservedFavorites;
  try {
    await session.withTransaction(async () => {
      // Reset callback state because MongoDB may retry the transaction.
      inserted = {};
      deleted = {};
      preservedFavorites = [];
      const existingUsers = {},
        versions = {};
      for (const [key] of personas) {
        const existing = await models.User.collection.findOne(
          { _id: idFor('User', key) },
          { session },
        );
        if (existing) {
          if (existing.demoKey !== keyFor('User', key))
            throw new Error(`Refusing to modify an unowned account at the fixed demo ID: ${key}.`);
          existingUsers[key] = existing;
          versions[key] = (existing.tokenVersion || 0) + (reset ? 1 : 0);
        }
      }
      const retiredAdminId = idFor('User', 'admin');
      const administrator = await models.User.collection.findOne(
        { role: 'admin', isSuspended: { $ne: true }, _id: { $ne: retiredAdminId } },
        { session, sort: { createdAt: 1, _id: 1 } },
      );
      if (!administrator)
        throw new Error(
          'An existing active administrator is required. Create your administrator before running the seed. No extra admin account will be created.',
        );
      records = buildScenario({ now, hashes, versions, adminId: administrator._id });
      // Preflight every deterministic ID and unique identity before deleting anything.
      for (const record of records) {
        const collection = models[record.model].collection;
        const existing = await collection.findOne({ _id: record.id }, { session });
        if (existing && existing.demoKey !== record.demoKey)
          throw new Error(
            `Refusing to modify unowned ${record.model} data at demo key ${record.key}.`,
          );
        if (record.model === 'User') {
          const emailOwner = await collection.findOne({ email: record.fields.email }, { session });
          if (
            emailOwner &&
            (String(emailOwner._id) !== String(record.id) || emailOwner.demoKey !== record.demoKey)
          )
            throw new Error(
              `Demo email is already occupied outside this scenario: ${record.fields.email}. Existing account untouched.`,
            );
        }
        if (record.model === 'Vehicle') {
          const keyOwner = await collection.findOne({ demoKey: record.demoKey }, { session });
          if (keyOwner && String(keyOwner._id) !== String(record.id))
            throw new Error(`Vehicle demo key collision: ${record.key}.`);
        }
      }
      // Retire the exact no-photo M2 from older scenario versions. Its seeded
      // favorite is replaced below; never remove unrelated activity or history.
      const placeholderId = idFor('Vehicle', 'sale-placeholder');
      const placeholderFilter = {
        _id: placeholderId,
        demoKey: keyFor('Vehicle', 'sale-placeholder'),
      };
      const placeholder = await models.Vehicle.collection.findOne(placeholderFilter, { session });
      const oldFavoriteFilter = {
        _id: idFor('Favorite', 'buyer-placeholder'),
        demoKey: keyFor('Favorite', 'buyer-placeholder'),
        vehicle: placeholderId,
      };
      if (placeholder) {
        for (const name of ['Booking', 'Inquiry', 'Report', 'Favorite']) {
          const filter = { vehicle: placeholderId };
          if (name === 'Favorite') filter.$nor = [oldFavoriteFilter];
          if (await models[name].collection.findOne(filter, { session }))
            throw new Error(
              'The retired BMW M2 has non-scenario activity. Remove it through the app before reseeding; no data was changed.',
            );
        }
        await models.Vehicle.collection.deleteOne(placeholderFilter, { session });
      }
      await models.Favorite.collection.deleteOne(oldFavoriteFilter, { session });
      if (reset) {
        for (const [name, Model] of Object.entries(models)) {
          const owned = records.filter((record) => record.model === name);
          const result = await Model.collection.deleteMany(
            { $or: owned.map((record) => ({ _id: record.id, demoKey: record.demoKey })) },
            { session },
          );
          deleted[name] = result.deletedCount;
        }
      }
      for (const record of records) {
        const Model = models[record.model];
        if (record.model === 'Favorite') {
          const matching = await Model.collection.findOne(
            { user: record.fields.user, vehicle: record.fields.vehicle },
            { session },
          );
          if (matching && String(matching._id) !== String(record.id)) {
            // Never steal or delete an unkeyed favorite created by a live UI action.
            preservedFavorites.push(record.key);
            continue;
          }
        }
        if (record.model === 'Booking' && ['Pending', 'Confirmed'].includes(record.fields.status)) {
          const overlap = require('../lib/bookingRules').overlap(
            record.fields.vehicle,
            record.fields.startDate,
            record.fields.endDate,
          );
          const other = await Model.collection.findOne(
            {
              ...overlap,
              _id: { $nin: records.filter((r) => r.model === 'Booking').map((r) => r.id) },
            },
            { session },
          );
          if (other)
            throw new Error(
              `Cannot restore ${record.key}: another active reservation uses these dates. Existing reservations were not changed.`,
            );
        }
        const doc = new Model({ _id: record.id, ...record.fields });
        await doc.validate();
        const data = doc.toObject({ versionKey: false });
        // Seed-only ownership metadata is written natively; Mongoose schemas stay unchanged.
        data.demoKey = record.demoKey;
        const result = await Model.collection.updateOne(
          { _id: record.id, demoKey: record.demoKey },
          { $setOnInsert: data },
          { upsert: true, session },
        );
        inserted[record.model] = (inserted[record.model] || 0) + (result.upsertedCount || 0);
        if (refreshProfiles && record.model === 'User') {
          await Model.collection.updateOne(
            { _id: record.id, demoKey: record.demoKey },
            { $set: { name: data.name, email: data.email } },
            { session },
          );
        }
        if (
          refreshProfiles &&
          ['Inquiry', 'Notification', 'Report', 'SupportTicket'].includes(record.model)
        ) {
          // Replace prepared copy only when explicitly refreshing profiles. Retain
          // live statuses, read state, extra replies and administrator decisions.
          const existing = await Model.collection.findOne(
            { _id: record.id, demoKey: record.demoKey },
            { session },
          );
          const replacements = require('../data/profileReplacements.json');
          const replaceText = (value) =>
            typeof value === 'string'
              ? Object.entries(replacements).reduce(
                  (text, [from, to]) => text.split(from).join(to),
                  value,
                )
              : value;
          const fields = {};
          for (const key of ['name', 'email', 'title', 'message', 'reason', 'adminNote'])
            if (typeof existing[key] === 'string') fields[key] = replaceText(existing[key]);
          if (existing.messages)
            fields.messages = existing.messages.map((message) => ({
              ...message,
              text: replaceText(message.text),
            }));
          if (Object.keys(fields).length)
            await Model.collection.updateOne(
              { _id: record.id, demoKey: record.demoKey },
              { $set: fields },
              { session },
            );
        }
        if (refreshInventory && record.model === 'Vehicle') {
          // Refresh presentation only. Keep existing owners, moderation, status, reservation
          // locks and booking price snapshots intact, including actions performed in the UI.
          const fields = Object.fromEntries(
            [
              'title',
              'brand',
              'model',
              'year',
              'price',
              'description',
              'mileage',
              'transmission',
              'fuelType',
              'condition',
              'listingType',
              'location',
              'governorate',
              'bodyType',
              'images',
              'isDemo',
            ].map((key) => [key, data[key]]),
          );
          await Model.collection.updateOne(
            { _id: record.id, demoKey: record.demoKey },
            { $set: fields },
            { session },
          );
        }
        if (
          !reset &&
          !refreshProfiles &&
          record.model === 'User' &&
          existingUsers[record.key] &&
          !(await bcrypt.compare(password, existingUsers[record.key].password))
        ) {
          await Model.collection.updateOne(
            { _id: record.id, demoKey: record.demoKey },
            { $set: { password: hashes[record.key], updatedAt: now }, $inc: { tokenVersion: 1 } },
            { session },
          );
        }
      }
      const retiredAdminFilter = {
        _id: retiredAdminId,
        demoKey: keyFor('User', 'admin'),
        role: 'admin',
      };
      if (await models.User.collection.findOne(retiredAdminFilter, { session })) {
        for (const [name, paths] of Object.entries({
          Vehicle: ['seller'],
          Booking: ['owner', 'renter'],
          Favorite: ['user'],
          Inquiry: ['buyer', 'seller'],
          Notification: ['user'],
          Report: ['reporter', 'reviewedBy'],
          SupportTicket: ['user'],
        }))
          for (const field of paths)
            await models[name].collection.updateMany(
              { [field]: retiredAdminId },
              { $set: { [field]: administrator._id } },
              { session },
            );
        await models.Inquiry.collection.updateMany(
          { 'messages.author': retiredAdminId },
          { $set: { 'messages.$[message].author': administrator._id } },
          { session, arrayFilters: [{ 'message.author': retiredAdminId }] },
        );
        await models.User.collection.deleteOne(retiredAdminFilter, { session });
      }
      if (refreshProfiles) {
        await models.User.collection.updateOne(
          { email: 'demo.owner@motorhub.example', name: 'MotorHub Demo Garage', role: 'user' },
          { $set: { name: 'Kareem Mansour', email: 'kareem.mansour@motorhub.example' } },
          { session },
        );
      }
      if (refreshInventory) {
        // Only the twelve known inventory keys from the old script are retired.
        // Hiding, rather than deleting, keeps previous bookings and receipts usable.
        const oldKeys = require('../data/demoVehicles').map((v) => v.demoKey);
        await models.Vehicle.collection.updateMany(
          { demoKey: { $in: oldKeys }, isDemo: true, moderationStatus: { $ne: 'Hidden' } },
          {
            $set: {
              moderationStatus: 'Hidden',
              moderationReason:
                'Replaced by the expanded MotorHub inventory. Existing booking history is preserved.',
            },
          },
          { session },
        );
      }
      await models.User.collection.updateOne(
        { _id: idFor('User', 'buyer'), demoKey: keyFor('User', 'buyer') },
        {
          $set: {
            resetTokenHash: resetHash,
            resetTokenExpires: resetExpires,
            resetIssuedAt: now,
            updatedAt: now,
          },
        },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
  // No SMTP call: this is deliberately a private local demo message.
  const message = {
    id: String(idFor('Mailbox', 'buyer-reset')),
    demoKey: mailKey,
    to: personas.find((p) => p[0] === 'buyer')[2],
    subject: 'Reset your MotorHub password',
    text: `Use this link within 30 minutes to reset your password. If you did not request a reset, ignore this message.\n\n${resetUrl}`,
    resetUrl,
    createdAt: now.toISOString(),
  };
  const temporaryMail = mailboxFile + '.tmp-' + crypto.randomUUID();
  try {
    await fs.writeFile(temporaryMail, JSON.stringify(message, null, 2) + '\n', {
      flag: 'wx',
      mode: 0o600,
    });
    await fs.rename(temporaryMail, mailboxFile);
  } catch (error) {
    await fs.unlink(temporaryMail).catch(() => {});
    throw new Error(
      `Scenario records were seeded, but the local reset email could not be saved (${error.code || error.name}). Rerun seed:demo after fixing mailbox access.`,
    );
  }
  const counts = {};
  for (const [name, Model] of Object.entries(models))
    counts[name] = await Model.collection.countDocuments({
      demoKey: { $in: records.filter((r) => r.model === name).map((r) => r.demoKey) },
    });
  const table = records.map(({ model, key, id, state, actors, feature }) => ({
    key,
    type: model,
    state,
    accounts: actors,
    feature,
    id: String(id),
  }));
  table.push({
    key: 'buyer-reset',
    type: 'Mailbox',
    state: 'Valid for 30 minutes',
    accounts: 'buyer / admin',
    feature: 'Local password recovery; raw link printed only at runtime',
    id: String(idFor('Mailbox', 'buyer-reset')),
  });
  return {
    mode: reset ? 'reset' : 'seed',
    counts: { ...counts, Mailbox: 1 },
    inserted,
    deleted,
    preservedFavorites,
    accounts: personas.map(([key, name, email, role, purpose]) => ({
      key,
      name,
      email,
      role,
      purpose,
      password: 'see DEMO_PASSWORD',
    })),
    resetUrl,
    resetExpires: resetExpires.toISOString(),
    mailboxFile,
    records: table,
  };
}
const resetDemo = (options) => seedDemo({ ...options, reset: true });
if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
  (async () => {
    requireDemoPassword();
    demoSettings();
    if (!process.env.MONGO_URI)
      throw new Error('Set MONGO_URI in backend/.env before running the scenario.');
    await require('../config/db')();
    const result = await seedDemo({
      reset: process.argv.includes('--reset'),
      refreshInventory: process.argv.includes('--refresh-inventory'),
      refreshProfiles: process.argv.includes('--refresh-profiles'),
    });
    console.log(
      `MotorHub instructor demo ${result.mode} complete. Passwords come from DEMO_PASSWORD and are not printed.`,
    );
    console.table(
      result.accounts.map(({ name, email, purpose }) => ({ account: name, email, purpose })),
    );
    console.table(
      result.records.map(({ key, type, state, accounts, feature }) => ({
        key,
        type,
        state,
        accounts,
        feature,
      })),
    );
    console.log('Scenario-owned counts:', JSON.stringify(result.counts));
    if (result.preservedFavorites.length)
      console.log(
        'Existing live favorites preserved for these pairs:',
        result.preservedFavorites.join(', '),
      );
    console.log(
      'Fresh Buyer reset link (private, expires ' + result.resetExpires + '):\n' + result.resetUrl,
    );
    console.log(
      'Before presenting, run npm run demo:reset to refresh dates and restore demo states. Live-created unkeyed data is preserved.',
    );
  })()
    .catch((error) => {
      console.error('Demo setup failed: ' + error.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
module.exports = { seedDemo, resetDemo, requireDemoPassword };
