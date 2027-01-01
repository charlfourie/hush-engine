// Fills every slider's dots up to where it's set, whoever moved it: a hand, a place or a glide.
(function () {
  const fill = (x) => { const v = 100 * (x.value - x.min) / ((x.max || 100) - x.min) + '%'; if (x.style.getPropertyValue('--v') !== v) x.style.setProperty('--v', v); };
  const all = () => document.querySelectorAll('input[type=range]').forEach(fill);
  addEventListener('input', (e) => { if (e.target.type === 'range') fill(e.target); }); setInterval(all, 300); all();
})();
