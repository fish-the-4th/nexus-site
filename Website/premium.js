(function () {
  const buttons = document.querySelectorAll('[data-period]');
  if (!buttons.length) return;

  function setPeriod(period) {
    buttons.forEach(b => {
      const on = b.dataset.period === period;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.querySelectorAll('[data-monthly][data-yearly]').forEach(node => {
      node.textContent = node.dataset[period];
    });
    try { localStorage.setItem('nexus_period', period); } catch (e) {}
  }

  buttons.forEach(b => b.addEventListener('click', () => setPeriod(b.dataset.period)));

  let saved = null;
  try { saved = localStorage.getItem('nexus_period'); } catch (e) {}
  setPeriod(saved === 'monthly' ? 'monthly' : 'yearly');
})();
