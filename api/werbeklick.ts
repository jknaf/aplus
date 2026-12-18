import type { VercelRequest, VercelResponse } from '@vercel/node';
import { list, put } from '@vercel/blob';
import { createHash } from 'node:crypto';

// Zählt Besuche über Google-Anzeigen ohne Cookies: index.tsx schickt das Kennzeichen gclid aus der Adresse.
// Gespeichert wird je Klick eine winzige Datei mit Datum und Prüfwert des Kennzeichens; keine IP-Adresse, kein Browser.
// Gleiches Kennzeichen = gleiche Datei, ein Neuladen zählt also nicht doppelt. Staging zählt getrennt von live.
const ORDNER = `werbeklicks/${process.env.VERCEL_ENV ?? 'development'}/`;
const tag = (vor: number) => new Date(Date.now() - vor * 86400000).toISOString().slice(0, 10);

// Besuche der letzten `tage` Tage (wie GA: ab `tage` Tage zurück bis heute) und der erste gezählte Tag überhaupt
export const werbeklicks = async (tage: number) => {
  const tageListe: string[] = [];
  let cursor: string | undefined;
  do {
    const r = await list({ prefix: ORDNER, cursor, limit: 1000 });
    tageListe.push(...r.blobs.map((b) => b.pathname.slice(ORDNER.length, ORDNER.length + 10)));
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  const ab = tag(tage);
  return { besuche: tageListe.filter((d) => d >= ab).length, seit: tageListe.sort()[0] ?? null };
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  // shortcut: jeder kann diese Adresse aufrufen und den Zähler mit erfundenen Kennzeichen erhöhen; bei auffälligen Sprüngen Herkunft prüfen
  const herkunft = String(req.headers.origin ?? req.headers.referer ?? '');
  if (herkunft && !/^https:\/\/([a-z0-9-]+\.)*(aplusurbandesign\.com|vercel\.app)(\/|$)/.test(herkunft)) return res.status(403).end();
  const gclid = typeof req.body === 'string' ? req.body.trim() : '';
  if (!/^[A-Za-z0-9_-]{20,300}$/.test(gclid)) return res.status(400).end();
  const pruefwert = createHash('sha256').update(gclid).digest('hex').slice(0, 32);
  try {
    await put(`${ORDNER}${tag(0)}/${pruefwert}`, '1', { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'text/plain' });
  } catch { return res.status(503).end(); }
  return res.status(204).end();
}
