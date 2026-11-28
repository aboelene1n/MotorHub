const key = 'motorhub:recently-viewed',
  event = 'motorhub:recently-viewed-changed';
export function readRecentlyViewed() {
  try {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(list)
      ? list
          .filter(
            (x) =>
              typeof x?.id === 'string' &&
              /^[a-f0-9]{24}$/i.test(x.id) &&
              Number.isFinite(x.viewedAt),
          )
          .slice(0, 12)
      : [];
  } catch {
    return [];
  }
}
export function rememberVehicle(id) {
  if (!/^[a-f0-9]{24}$/i.test(id)) return;
  try {
    localStorage.setItem(
      key,
      JSON.stringify(
        [{ id, viewedAt: Date.now() }, ...readRecentlyViewed().filter((v) => v.id !== id)].slice(
          0,
          12,
        ),
      ),
    );
    window.dispatchEvent(new Event(event));
  } catch {
    /* Viewing still works when browser storage is disabled. */
  }
}
export function clearRecentlyViewed() {
  try {
    localStorage.removeItem(key);
  } catch {
    /* Storage may be blocked. */
  }
  window.dispatchEvent(new Event(event));
}
export const recentlyViewedEvent = event;
