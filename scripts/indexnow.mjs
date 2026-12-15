/**
 * Meldet nach einem Live-Build alle Seiten der Sitemap an IndexNow (Bing, Yandex u. a.).
 * Bing liefert auch die Websuche von ChatGPT. Google nutzt IndexNow nicht.
 * Läuft nur bei VERCEL_ENV=production und bricht den Build nie ab.
 */
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const KEY = 'eab10b6a531b72a953b311bb9a9b728b'; // gleichnamige Datei liegt in public/
const HOST = 'www.aplusurbandesign.com';

export const urlsAusSitemap = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => !/\.(jpe?g|png|webp|avif)$/i.test(u));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.env.VERCEL_ENV !== 'production') {
    console.log('[indexnow] kein Live-Build, nichts gemeldet.');
    process.exit(0);
  }
  try {
    const xml = await readFile(join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'sitemap.xml'), 'utf8');
    const urlList = urlsAusSitemap(xml);
    // shortcut: meldet beim Build, Sekunden bevor die Fassung live ist, und immer alle Seiten; bei Ärger auf Deploy-Hook und nur geänderte Seiten umstellen
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
    });
    console.log(`[indexnow] ${urlList.length} URLs gemeldet, Antwort ${res.status}`);
  } catch (err) {
    console.warn('[indexnow] Meldung fehlgeschlagen, Build läuft weiter:', err.message);
  }
}
