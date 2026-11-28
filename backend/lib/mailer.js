const path = require('path'),
  fs = require('fs/promises'),
  crypto = require('crypto');
function mode() {
  return (
    process.env.MAIL_MODE ||
    (process.env.SMTP_HOST ? 'smtp' : process.env.NODE_ENV === 'production' ? 'disabled' : 'demo')
  );
}
const databaseStorage = () =>
  process.env.MAIL_STORAGE === 'mongodb' ||
  (!process.env.MAIL_STORAGE && process.env.VERCEL === '1');
const DemoMail = require('../models/DemoMail');
const outbox = () => process.env.MAIL_OUTBOX_DIR || path.join(__dirname, '../.mailbox');
async function sendReset(to, url) {
  const message = {
    id: crypto.randomUUID(),
    to,
    subject: 'Reset your MotorHub password',
    text:
      'Use this link within 30 minutes to reset your password. If you did not request a reset, ignore this message.\n\n' +
      url,
    resetUrl: url,
    createdAt: new Date().toISOString(),
  };
  if (mode() === 'demo') {
    if (databaseStorage()) {
      await DemoMail.create(message);
      return;
    }
    await fs.mkdir(outbox(), { recursive: true });
    await fs.writeFile(
      path.join(outbox(), message.id + '.json'),
      JSON.stringify(message, null, 2),
      { flag: 'wx', mode: 0o600 },
    );
    return;
  }
  if (mode() !== 'smtp' || !process.env.SMTP_HOST || !process.env.MAIL_FROM)
    throw new Error('Email delivery is not configured');
  const transporter = require('nodemailer').createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
    connectionTimeout: 10000,
    socketTimeout: 15000,
  });
  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject: message.subject,
    text: message.text,
  });
}
async function inbox() {
  if (mode() !== 'demo') return [];
  if (databaseStorage()) {
    const rows = await DemoMail.find().sort({ createdAt: -1 }).limit(50).lean();
    return rows.map(({ _id: _id, __v: _version, ...row }) => row);
  }
  let names;
  try {
    names = await fs.readdir(outbox());
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
  const rows = await Promise.all(
    names
      .filter((n) => /^[a-f0-9-]+\.json$/.test(n))
      .map((n) => fs.readFile(path.join(outbox(), n), 'utf8').then(JSON.parse)),
  );
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50);
}
module.exports = { mode, sendReset, inbox };
