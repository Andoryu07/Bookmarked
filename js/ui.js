// UI primitives shared across views: top bar, toast, bottom sheets, icons.

export const icons = {
  heart: '<svg viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/></svg>',
  calendar: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg>',
  bookOpen: '<svg viewBox="0 0 24 24"><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/></svg>',
  library: '<svg viewBox="0 0 24 24"><path d="M4 4h4v16H4zM10 4h4v16h-4zM16.2 4.6l3.9-1 3.6 15.6-3.9 1z"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>',
  quote: '<svg viewBox="0 0 24 24"><path d="M3 21c3 0 7-1 7-8V5H3v7h4M14 21c3 0 7-1 7-8V5h-7v7h4"/></svg>',
  tag: '<svg viewBox="0 0 24 24"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path d="M4 22V4M4 4h13l-2 4.5 2 4.5H4"/></svg>',
  headphones: '<svg viewBox="0 0 24 24"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/></svg>',
  tablet: '<svg viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M11 18h2"/></svg>',
  target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M10 8v8M13 8v8M17 8v8"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>',
  repeat: '<svg viewBox="0 0 24 24"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
  text: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>',
  upload: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M8 3.5h8v5a4 4 0 0 1-8 0zM8 5.5H4.5a3.5 3.5 0 0 0 3.7 4.2M16 5.5h3.5a3.5 3.5 0 0 1-3.7 4.2M12 12.5v4M8.5 20.5h7M9.5 16.5h5v4h-5z"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="1"/><path d="M5 15H3V3h12v2"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 3v13M7 8l5-5 5 5M5 13v8h14v-8"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>',
};

/** Configure the sticky top bar for the current view. */
export const APP_NAME = 'Bookmarked';

export function setTopbar({ title = APP_NAME, back = false, actions = '', overlay = false } = {}) {
  document.body.classList.toggle('overlay-top', overlay);
  document.getElementById('topbar-title').textContent = title;
  document.getElementById('back-btn').hidden = !back;
  document.getElementById('topbar-actions').innerHTML = actions;
  document.title = title === APP_NAME ? title : `${title} · ${APP_NAME}`;
}

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/**
 * Open a bottom sheet. `render(sheetEl, close)` fills it.
 * Returns a promise resolved with whatever is passed to close().
 * Sheets animate in/out and can be swiped down to dismiss.
 */
export function openSheet(render) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'sheet-backdrop';
    const sheet = document.createElement('div');
    sheet.className = 'sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    backdrop.appendChild(sheet);

    let closed = false;
    const close = (value) => {
      if (closed) return;
      closed = true;
      window.removeEventListener('hashchange', onNav);
      document.removeEventListener('keydown', onKey);
      const instant = matchMedia('(prefers-reduced-motion: reduce)').matches;
      backdrop.classList.add('closing');
      sheet.style.transform = '';
      setTimeout(() => {
        backdrop.remove();
        if (!document.querySelector('.sheet-backdrop')) document.body.style.overflow = '';
      }, instant ? 0 : 230);
      resolve(value);
    };
    const onNav = () => close(undefined);
    const onKey = (e) => { if (e.key === 'Escape') close(undefined); };

    const openedAt = Date.now();
    // Ignore taps on the backdrop right after opening (e.g. the end of a long-press).
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop && Date.now() - openedAt > 450) close(undefined); });
    window.addEventListener('hashchange', onNav);
    document.addEventListener('keydown', onKey);

    // Swipe down to dismiss (when the sheet is scrolled to the top).
    let startY = null;
    let dy = 0;
    let startT = 0;
    sheet.addEventListener('touchstart', (e) => {
      if (e.target.closest('input, textarea, select, .rating-input') || sheet.scrollTop > 0) return;
      startY = e.touches[0].clientY;
      startT = Date.now();
      dy = 0;
    }, { passive: true });
    sheet.addEventListener('touchmove', (e) => {
      if (startY === null) return;
      dy = e.touches[0].clientY - startY;
      if (dy <= 0) { sheet.style.transform = ''; return; }
      e.preventDefault();
      sheet.classList.add('dragging');
      sheet.style.transform = `translateY(${dy}px)`;
      backdrop.style.setProperty('--drag', String(Math.max(0, 1 - dy / 400)));
    }, { passive: false });
    sheet.addEventListener('touchend', () => {
      if (startY === null) return;
      const velocity = dy / Math.max(1, Date.now() - startT);
      sheet.classList.remove('dragging');
      backdrop.style.removeProperty('--drag');
      startY = null;
      if (dy > 120 || (dy > 40 && velocity > 0.6)) {
        sheet.style.transform = `translateY(${dy}px)`;
        close(undefined);
      } else {
        sheet.style.transform = '';
      }
    });

    document.body.appendChild(backdrop);
    document.body.style.overflow = 'hidden';
    sheet.innerHTML = '<div class="sheet-handle"></div>';
    render(sheet, close);
  });
}

/** Simple confirmation sheet. Resolves true when confirmed. */
export function confirmSheet({ title, message = '', confirmLabel = 'Delete', danger = true }) {
  return openSheet((sheet, close) => {
    sheet.insertAdjacentHTML('beforeend', `
      <h2></h2>
      <p class="sheet-sub"></p>
      <div class="btn-row">
        <button class="btn" data-act="cancel">Cancel</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="ok"></button>
      </div>`);
    sheet.querySelector('h2').textContent = title;
    sheet.querySelector('.sheet-sub').textContent = message;
    sheet.querySelector('[data-act="ok"]').textContent = confirmLabel;
    sheet.querySelector('[data-act="cancel"]').onclick = () => close(false);
    sheet.querySelector('[data-act="ok"]').onclick = () => close(true);
  }).then(Boolean);
}

export function emptyState({ icon = icons.book, title, text = '', action = '' }) {
  return `<div class="empty">${icon}<h2>${title}</h2>${text ? `<p>${text}</p>` : ''}${action}</div>`;
}

/**
 * Show a dismissible banner under the top bar.
 * actions: [{ label, primary, run }] — `run` may return a promise; the banner
 * closes after it unless it returns false.
 */
export function showBanner({ icon = '', title, text = '', actions = [] }) {
  const slot = document.getElementById('banner-slot');
  slot.innerHTML = `
    <div class="banner" role="status">
      <div class="banner-icon">${icon}</div>
      <div class="banner-body"><strong></strong><p></p></div>
      <div class="banner-actions">${actions.map((a, i) => `<button class="btn btn-sm ${a.primary ? 'btn-primary' : 'btn-ghost'}" data-i="${i}"></button>`).join('')}</div>
    </div>`;
  slot.querySelector('strong').textContent = title;
  slot.querySelector('p').textContent = text;
  slot.querySelectorAll('[data-i]').forEach((b) => {
    const action = actions[Number(b.dataset.i)];
    b.textContent = action.label;
    b.onclick = async () => {
      const keep = await action.run?.();
      if (keep !== false) hideBanner();
    };
  });
}

export function hideBanner() {
  const banner = document.querySelector('#banner-slot .banner');
  if (!banner) return;
  banner.classList.add('leaving');
  setTimeout(() => { document.getElementById('banner-slot').innerHTML = ''; }, 250);
}

/**
 * Render a long list in batches: the first batch right away, the next ones
 * as the user scrolls near the end (keeps big libraries / diaries snappy).
 * weight(item) lets one item count as several (e.g. a month of diary rows).
 */
export function renderInChunks(container, items, toHTML, { size = 120, weight = () => 1 } = {}) {
  container._chunker?.disconnect();
  let i = 0;
  const sentinel = document.createElement('div');
  sentinel.className = 'chunk-sentinel';
  container.appendChild(sentinel);
  const obs = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) step();
  }, { rootMargin: '1500px 0px' });
  function step() {
    let w = 0;
    let html = '';
    while (i < items.length && w < size) {
      html += toHTML(items[i], i);
      w += weight(items[i]);
      i++;
    }
    sentinel.insertAdjacentHTML('beforebegin', html);
    if (i >= items.length) {
      obs.disconnect();
      sentinel.remove();
    }
  }
  container._chunker = obs;
  step();
  if (i < items.length) obs.observe(sentinel);
}
