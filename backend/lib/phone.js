const { fail } = require('./http');
module.exports = (value) => {
  if (typeof value !== 'string' || value.length > 30)
    throw fail(400, 'Enter a valid phone number.');
  const phone = value.replace(/[\s()-]/g, '');
  if (phone && !/^\+?\d{10,15}$/.test(phone))
    throw fail(400, 'Enter a phone number with 10–15 digits, or leave it empty.');
  return phone;
};
