(() => {
  'use strict';
  const lastDay = Date.parse('2027-01-17T00:00:00+09:00');
  const end = Date.parse('2027-01-18T00:00:00+09:00');
  const key = 'archive:vivasam:2027-01';
  if (Date.now() >= end || typeof HTMLDialogElement === 'undefined') return;

  let state = '';
  try { state = localStorage.getItem(key) || ''; } catch {}
  if (state === 'done') return;
  const fragment = document.getElementById('viva-campaign').content.cloneNode(true);
  const dialog = fragment.querySelector('#viva-vote');
  const mini = fragment.querySelector('#viva-mini');
  document.body.append(fragment);

  let timer;
  const controller = new AbortController();
  const options = {signal:controller.signal};
  const onHome = () => ['', '#home', '#top', '#featured'].includes(location.hash)
    && !!document.querySelector('main .deskhome');
  function remember(value) {
    state = value;
    try { localStorage.setItem(key, value); } catch {}
  }
  function remove() {
    clearTimeout(timer);
    controller.abort();
    dialog.close();
    dialog.remove();
    mini.remove();
  }
  function open() {
    if (Date.now() >= end) return remove();
    if (!onHome() || dialog.open || document.querySelector('dialog[open]')) return;
    // Remember the first impression; only an explicit opt-out hides the small button.
    dialog.showModal();
    mini.hidden = true;
    remember('folded');
  }
  function fold() {
    if (Date.now() >= end) return remove();
    dialog.close();
    mini.hidden = !onHome();
    if (!mini.hidden) mini.focus({preventScroll:true});
  }
  function sync() {
    const now = Date.now();
    clearTimeout(timer);
    if (now >= end || state === 'done') return remove();
    // Recheck at midnight KST even when the home tab stays open for days.
    const final = now >= lastDay;
    timer = setTimeout(sync, Math.min(86400000, (final ? end : lastDay) - now));
    if (!onHome()) {
      mini.hidden = true;
      dialog.close();
      return;
    }
    // The router rebuilds the home page. Reattach the compact button after each visit.
    const subjects = document.querySelector('main .deskhome .subjects');
    if (subjects && subjects.nextElementSibling !== mini) subjects.after(mini);
    dialog.querySelector('strong').textContent = final ? '오늘 밤 11시 59분 마감' : '1월 17일(일) 23:59까지';
    mini.querySelector('small').textContent = final ? '오늘 마감' : '1.17까지';
    if (!state && !document.hidden) open();
    mini.hidden = dialog.open || !state;
  }

  mini.addEventListener('click', open);
  dialog.querySelector('.viva-x').addEventListener('click', fold);
  dialog.querySelector('#viva-fold').addEventListener('click', fold);
  dialog.querySelector('#viva-done').addEventListener('click', () => {
    remember('done');
    remove();
  });
  dialog.querySelector('.viva-cta').addEventListener('click', event => {
    if (Date.now() >= end) event.preventDefault();
    fold();
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); fold(); });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) fold();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key === '/') event.stopPropagation();
  });
  window.addEventListener('hashchange', sync, options);
  window.addEventListener('pageshow', sync, options);
  window.addEventListener('focus', sync, options);
  window.addEventListener('storage', event => {
    if (event.key === key && event.newValue === 'done') remove();
  }, options);
  document.addEventListener('visibilitychange', sync, options);
  sync();
})();
