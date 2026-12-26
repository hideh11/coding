/* Offline Korean OCR. Only the normalized dialogue strip is passed in.
 * Both runtime and model are packaged with the app, never fetched by URL. */
'use strict';
importScripts('tc-ocr-core.js', 'tc-ocr-ko.js');

let ready;
async function init() {
  const tess = await self.TesseractCore({ TesseractProgress: () => {} });
  const model = Uint8Array.from(atob(self.KOR), (c) => c.charCodeAt(0));
  self.KOR = null;
  tess.FS.writeFile('/kor.traineddata', model);
  const api = new tess.TessBaseAPI();
  if (api.Init('/', 'kor', 1) !== 0) throw new Error('Korean OCR initialization failed');
  api.SetPageSegMode(6); // One dialogue block, with natural line breaks.
  return { tess, api };
}

self.onmessage = async ({ data }) => {
  try {
    const { width, height, pixels } = data;
    if (
      !(pixels instanceof Uint8Array) ||
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1 ||
      width > 1800 ||
      height > 1400 ||
      width * height > 1120000 ||
      width * height !== pixels.length
    )
      throw new Error('Invalid OCR strip');
    const { tess, api } = await (ready || (ready = init()));
    // PGM avoids a PNG roundtrip on the UI thread. Tesseract reads the
    // grayscale bytes from its in-memory filesystem, cleared on every job.
    const header = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`);
    const pgm = new Uint8Array(header.length + pixels.length);
    pgm.set(header);
    pgm.set(pixels, header.length);
    tess.FS.writeFile('/input', pgm);
    try {
      if (api.SetImageFile(1, 0) !== 0) throw new Error('Unsupported OCR strip');
      const text = api.GetUTF8Text().trim().slice(0, 512);
      const conf = Math.min(100, Math.max(0, api.MeanTextConf()));
      self.postMessage({ text, conf });
    } finally {
      api.Clear();
      tess.FS.unlink('/input');
    }
  } catch {
    self.postMessage({ error: true });
  }
};
