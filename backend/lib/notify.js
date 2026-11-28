const Notification = require('../models/Notification');
async function notify(user, title, message, href, session) {
  if (!user) return;
  await Notification.create([{ user, title, message, href }], session ? { session } : {});
}
async function both(booking, title, message, session) {
  await notify(booking.renter, title, message, '/bookings', session);
  await notify(booking.owner, title, message, '/bookings?view=received', session);
}
module.exports = { notify, both };
