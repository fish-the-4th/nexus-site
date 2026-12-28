const DN_GOAL = 5;

function initDonationDial() {
  const box = document.getElementById('perks');
  const range = document.getElementById('dn-range');
  const total = document.getElementById('dn-total');
  const say = document.getElementById('dn-say');
  if (!box || !range || !total || !say) return;

  function show(value) {
    const amount = Math.max(0, Math.floor(Number(value) || 0));
    const open = amount >= DN_GOAL;
    range.style.setProperty('--at', (Number(value) / Number(range.max)) * 100 + '%');
    range.setAttribute('aria-valuetext', '$' + amount);
    total.textContent = '$' + amount;
    box.toggleAttribute('data-open', open);
    const text = open ? 'Everything is unlocked, and it never expires.' : '$' + (DN_GOAL - amount) + (amount ? ' more unlocks all of this.' : ' unlocks all of this.');
    if (say.textContent !== text) say.textContent = text;
  }

  let frame = 0;
  const stop = () => { cancelAnimationFrame(frame); frame = 0; range.step = '1'; };
  range.addEventListener('input', () => { stop(); show(range.value); });
  range.addEventListener('pointerdown', stop);
  range.addEventListener('keydown', stop);

  if (REDUCED) { show(range.value); return; }
  range.step = 'any';
  range.value = '0';
  show(0);
  const wait = 700, length = 1300;
  let began = 0;
  const tick = now => {
    if (!began) began = now;
    const t = Math.min(1, Math.max(0, (now - began - wait) / length));
    const value = DN_GOAL * (1 - Math.pow(1 - t, 3));
    range.value = String(value);
    show(t === 1 ? DN_GOAL : value);
    if (t < 1) frame = requestAnimationFrame(tick);
    else { stop(); range.value = String(DN_GOAL); }
  };
  frame = requestAnimationFrame(tick);
}

initDonationDial();
