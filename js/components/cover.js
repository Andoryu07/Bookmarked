// Book covers: the image when there is one, otherwise a generated cover in
// a colour derived from the title, so manual books still look like books.

import { esc } from '../utils.js';

const PALETTE = [
  ['#7a2e1d', '#f3d9b1'], ['#1f3b5a', '#e6edf5'], ['#2e5a3a', '#e9f1df'], ['#5a2350', '#f6e3f1'],
  ['#8a6a12', '#fff6d6'], ['#20484f', '#dff5f3'], ['#3d2f6e', '#ece6ff'], ['#6b1f2b', '#ffe3e6'],
  ['#3b3b3b', '#f1eee7'], ['#14532d', '#dcfce7'],
];

function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Inner HTML of a `.cover` box. `size`: 'sm' hides the author line. */
export function coverInner(book, { size = 'md', large = false } = {}) {
  const src = large && book.coverLarge ? book.coverLarge : book.cover;
  const [bg, ink] = PALETTE[hash(book.title || '') % PALETTE.length];
  const author = (book.authors || [])[0]?.name || '';
  // The generated cover sits underneath: it shows while the image loads and
  // whenever the image is missing or broken.
  return `<span class="cover-gen" style="--cg-bg:${bg};--cg-ink:${ink}" aria-hidden="true">
      <span class="cg-title">${esc(book.title || '')}</span>
      ${size !== 'sm' && author ? `<span class="cg-author">${esc(author)}</span>` : ''}
    </span>${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ''}`;
}

/** A complete cover box. `cls` adds size classes such as 'cover-sm'. */
export function coverHTML(book, cls = '', opts = {}) {
  const size = /cover-(xs|sm)/.test(cls) ? 'sm' : 'md';
  return `<div class="cover ${cls}">${coverInner(book, { size, ...opts })}</div>`;
}
