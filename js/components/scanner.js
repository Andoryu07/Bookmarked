// Scan the ISBN barcode on the back of a book with the camera.
// Uses the browser's BarcodeDetector (Chrome on Android, Edge, recent
// desktop Chrome); the scan button is hidden where it isn't available.

import { openSheet, toast, icons } from '../ui.js';
import { haptic } from '../motion.js';

export async function canScan() {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) return false;
  try {
    const formats = await window.BarcodeDetector.getSupportedFormats();
    return formats.includes('ean_13');
  } catch {
    return false;
  }
}

/** A valid ISBN-13 (books use EAN-13 codes starting 978 or 979). */
export function isIsbn13(code) {
  if (!/^97[89]\d{10}$/.test(code)) return false;
  const sum = [...code.slice(0, 12)].reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(code[12]);
}

/** Open the camera and resolve the first ISBN seen, or null if cancelled. */
export function openScanner() {
  let stream = null;
  let timer = null;
  const stop = () => {
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
  };

  const result = openSheet((sheet, close) => {
    sheet.classList.add('scan-sheet');
    sheet.insertAdjacentHTML('beforeend', `
      <h2>Scan a barcode</h2>
      <p class="sheet-sub">Point the camera at the barcode on the back cover.</p>
      <div class="scan-view">
        <video playsinline muted></video>
        <div class="scan-frame"><i></i></div>
      </div>
      <p class="faint small center" id="scan-status">Starting the camera…</p>
      <button class="btn btn-block" id="scan-cancel">Cancel</button>`);
    const video = sheet.querySelector('video');
    const status = sheet.querySelector('#scan-status');
    sheet.querySelector('#scan-cancel').onclick = () => { stop(); close(null); };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch (err) {
        status.textContent = err.name === 'NotAllowedError'
          ? 'Camera access was blocked. Allow it in your browser settings to scan.'
          : 'Couldn’t start the camera.';
        return;
      }
      if (!sheet.isConnected) { stop(); return; }
      video.srcObject = stream;
      await video.play().catch(() => {});
      status.textContent = 'Looking for a barcode…';
      const detector = new window.BarcodeDetector({ formats: ['ean_13'] });
      const tick = async () => {
        if (!stream || !sheet.isConnected) { stop(); return; }
        try {
          const codes = await detector.detect(video);
          const hit = codes.map((c) => c.rawValue).find(isIsbn13);
          if (hit) {
            haptic(30);
            stop();
            close(hit);
            return;
          }
          if (codes.length) status.textContent = 'That barcode isn’t an ISBN — try the one with 978 or 979.';
        } catch { /* frame not ready yet */ }
        timer = setTimeout(tick, 250);
      };
      tick();
    })();
  });
  // Closing the sheet any other way (backdrop, swipe) also releases the camera.
  return result.then((v) => { stop(); return v || null; });
}

export function scanButtonHTML() {
  return `<button class="icon-btn scan-btn" id="scan" type="button" aria-label="Scan ISBN barcode" title="Scan ISBN barcode" hidden>${icons.camera}</button>`;
}

/** Show the scan button when supported; `onIsbn(isbn)` runs after a scan. */
export async function bindScanButton(root, onIsbn) {
  const btn = root.querySelector('#scan');
  if (!btn || !(await canScan())) return;
  btn.hidden = false;
  btn.onclick = async () => {
    const isbn = await openScanner();
    if (isbn) { toast(`Scanned ${isbn}`); onIsbn(isbn); }
  };
}
