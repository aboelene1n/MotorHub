// The app replaces this fallback on mount. A failed bundle must not leave a
// blank page or a loader with no way to recover.
(() => {
  const retry = document.getElementById('startup-retry');
  retry?.addEventListener('click', () => window.location.reload());
  window.setTimeout(() => {
    const status = document.getElementById('startup-status');
    if (!status) return;
    document.getElementById('startup-message').textContent =
      'MotorHub could not finish loading. Check your connection and reload the page.';
    retry.hidden = false;
    status.setAttribute('role', 'alert');
  }, 30000);
})();
