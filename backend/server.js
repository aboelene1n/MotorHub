require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const mongoose = require('mongoose');
async function start() {
  const config = require('./config/env').validateEnv();
  const app = require('./app');
  await require('./config/db')();
  const lifecycle = require('./lib/bookingLifecycle').startScheduler();
  const clean = () =>
    require('./lib/uploads')
      .sweep()
      .catch((e) => console.error('Upload cleanup:', e.name));
  clean();
  const cleanup = setInterval(clean, 3600000);
  cleanup.unref();
  const server = app.listen(config.port, () =>
    console.log('MotorHub API listening on port ' + config.port),
  );
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () => {
      clearInterval(lifecycle);
      clearInterval(cleanup);
      server.close(async () => {
        await mongoose.disconnect();
        process.exit(0);
      });
    });
  return server;
}
if (require.main === module)
  start().catch(async (err) => {
    console.error('Startup failed:', err.message);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
module.exports = { start };
