import type { VercelRequest, VercelResponse } from '@vercel/node';
import { list } from '@vercel/blob';
import { timingSafeEqual } from 'node:crypto';
import { r2Link } from './_r2.js';

// Katalog MIT Preisen, nur über den Link, den A+ an Kunden weitergibt: /preise/<schlüssel>/<de|en|fr> (Rewrite in vercel.json).
// Der gültige Schlüssel liegt als leere Datei preislink/<schlüssel> im Blob-Store; „Links sperren“ im Admin tauscht ihn aus
// (api/skate-preise.ts), danach führen alle alten Links hierher ins Leere. Die PDFs liegen privat in R2 unter preise/,
// der Besucher bekommt einen signierten Link (6 Stunden, _r2.ts). Die Website selbst zeigt nur die Fassung ohne Preise.
const DATEI: Record<string, string> = {
  de: 'preise/A-Plus-Urban-Design_Katalog-und-Preisliste-2026.pdf',
  en: 'preise/A-Plus-Urban-Design_Catalogue-and-Price-List-2026.pdf',
  fr: 'preise/A-Plus-Urban-Design_Catalogue-et-Tarifs-2026.pdf',
};

export const preisSchluessel = async (): Promise<{ schluessel: string; seit: Date } | null> => (await list({ prefix: 'preislink/', limit: 10 })).blobs
  .map((b) => ({ schluessel: b.pathname.slice('preislink/'.length), seit: b.uploadedAt }))
  .sort((a, b) => +new Date(b.seit) - +new Date(a.seit))[0] ?? null;

const gleich = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

const GESPERRT = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>A+ Urban Design</title></head>
<body style="font-family:system-ui,sans-serif;max-width:36rem;margin:15vh auto;padding:0 1.5rem;color:#2C3530;line-height:1.5">
<h1 style="font-size:1.4rem">Dieser Link ist nicht mehr gültig.</h1><p>Bitte fragen Sie bei A+ Urban Design einen neuen Link an: <a href="mailto:post@aplusurbandesign.com">post@aplusurbandesign.com</a></p>
<p lang="en">This link is no longer valid. Please ask A+ Urban Design for a new one.</p><p lang="fr">Ce lien n’est plus valable. Veuillez demander un nouveau lien à A+ Urban Design.</p></body></html>`;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  const t = String(req.query.t ?? '');
  const datei = DATEI[String(req.query.l ?? 'de')];
  let aktuell: Awaited<ReturnType<typeof preisSchluessel>> = null;
  try { aktuell = await preisSchluessel(); } catch { return res.status(503).send('Bitte später erneut versuchen.'); }
  const link = datei && aktuell && gleich(t, aktuell.schluessel) ? r2Link(datei) : null;
  if (!link) return res.status(410).setHeader('Content-Type', 'text/html; charset=utf-8').send(GESPERRT);
  return res.redirect(302, link);
}
