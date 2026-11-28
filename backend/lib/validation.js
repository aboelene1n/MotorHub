const { fail } = require('./http');
const text = (v, label, max = 2000) => {
  if (typeof v !== 'string' || !v.trim() || v.trim().length > max)
    throw fail(400, `Enter ${label} (up to ${max} characters).`);
  return v.trim();
};
const email = (v) => {
  if (typeof v !== 'string' || v.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()))
    throw fail(400, 'Enter a valid email address.');
  return v.trim().toLowerCase();
};
const integer = (v, fallback, min, max) => {
  if (v === undefined || v === '') return fallback;
  if (typeof v !== 'string' || !/^\d+$/.test(v) || Number(v) < min || Number(v) > max)
    throw fail(400, 'Invalid page or page size.');
  return Number(v);
};
const paging = (query, defaultLimit = 20, max = 50) => ({
  page: integer(query.page, 1, 1, 100000),
  limit: integer(query.limit, defaultLimit, 1, max),
});
module.exports = { text, email, paging };
