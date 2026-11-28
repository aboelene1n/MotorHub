const path = require('path'),
  fs = require('fs/promises'),
  crypto = require('crypto'),
  mongoose = require('mongoose'),
  bcrypt = require('bcryptjs');
const User = require('../models/User');
async function createDemoAdmin({
  credentialFile = path.join(
    process.env.DEMO_CREDENTIAL_DIR || path.join(__dirname, '..'),
    '.demo-admin.json',
  ),
} = {}) {
  await User.init();
  const administrator = await User.findOne({ role: 'admin' });
  if (administrator) return { created: false, email: administrator.email };
  const email = 'admin@motorhub.com';
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'admin')
      throw new Error('This email already belongs to a regular account. No roles were changed.');
    return { created: false, email };
  }
  const password = crypto.randomBytes(20).toString('base64url');
  const user = await User.create({
    name: 'MotorHub Administrator',
    email,
    password: await bcrypt.hash(password, 12),
    role: 'admin',
  });
  try {
    await fs.mkdir(path.dirname(credentialFile), { recursive: true, mode: 0o700 });
    await fs.writeFile(
      credentialFile,
      JSON.stringify(
        {
          email,
          password,
          note: 'Private local demo administrator. Do not distribute this file with project source.',
        },
        null,
        2,
      ) + '\n',
      { flag: 'wx', mode: 0o600 },
    );
  } catch (e) {
    await User.deleteOne({ _id: user._id });
    throw e;
  }
  return { created: true, email, id: String(user._id) };
}
if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
  (async () => {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    console.log(JSON.stringify(await createDemoAdmin()));
    console.log('Private login details: backend/.demo-admin.json');
  })()
    .catch((e) => {
      console.error('Administrator setup failed:', e.name);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
module.exports = { createDemoAdmin };
