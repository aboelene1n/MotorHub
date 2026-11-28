module.exports = (
  max = 20,
  windowMs = 900000,
  { key = (req) => req.user?.id || req.ip, skipSuccessfulRequests = false } = {},
) => {
  const hits = new Map();
  const timer = setInterval(() => {
    for (const [k, v] of hits) if (v.until < Date.now()) hits.delete(k);
  }, 60000);
  timer.unref();
  return (req, res, next) => {
    const id = key(req);
    let hit = hits.get(id);
    if (!hit || hit.until < Date.now()) {
      hit = { count: 0, until: Date.now() + windowMs };
      hits.set(id, hit);
    }
    if (++hit.count > max) {
      res.setHeader('Retry-After', Math.ceil((hit.until - Date.now()) / 1000));
      return res.status(429).json({ message: 'Too many attempts. Please try again later.' });
    }
    if (skipSuccessfulRequests)
      res.once('finish', () => {
        if (res.statusCode < 400) hit.count = Math.max(0, hit.count - 1);
      });
    next();
  };
};
