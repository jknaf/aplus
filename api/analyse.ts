import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createSign, timingSafeEqual } from 'node:crypto';
import { get } from '@vercel/blob';
import { PFAD } from './google-plaetze.js';

// Letzte Wochenprüfung bei google.de; fehlt sie, nimmt das Admin die feste Liste aus googleStichprobe.ts
const plaetze = async () => {
  try {
    const r = await get(PFAD, { access: 'private', useCache: false });
    return r?.stream ? await new Response(r.stream).json() : null;
  } catch { return null; }
};

// Nur für /admin: Zahlen aus Google Analytics (GA4) und der Search Console, gelesen mit dem Dienstkonto „GSC Audit“.
// Der Schlüssel (GOOGLE_SA_KEY, JSON) bleibt auf dem Server; der Browser bekommt nur die Zahlen.
const GA_PROPERTY = '564281734';
const GSC_SITE = 'sc-domain:aplusurbandesign.com';

const gleich = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

const zugang = async (key: { client_email: string; private_key: string }) => {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const jetzt = Math.floor(Date.now() / 1000);
  const kopf = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: key.client_email, aud: 'https://oauth2.googleapis.com/token', iat: jetzt, exp: jetzt + 3600,
    scope: 'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/spreadsheets.readonly',
  })}`;
  const sig = createSign('RSA-SHA256').update(kopf).sign(key.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${kopf}.${sig}` }),
  });
  const d = await r.json();
  if (!d.access_token) throw new Error('Google-Anmeldung fehlgeschlagen');
  return d.access_token as string;
};

// Eigene Ereignisse der Webseite, gesendet von messen() in components/PrivacyBanner.tsx
const EREIGNISSE = ['konfigurator_start', 'preis_freigeschaltet', 'anfrage_mail'];

const tag = (vor: number) => new Date(Date.now() - vor * 86400000).toISOString().slice(0, 10);

const ga = async (token: string, tage: number) => {
  const post = (body: object) => fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${GA_PROPERTY}:runReport`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }).then((r) => r.json());
  const zeitraum = [{ startDate: `${tage}daysAgo`, endDate: 'today' }, { startDate: `${2 * tage}daysAgo`, endDate: `${tage + 1}daysAgo` }];
  const jetzt = [zeitraum[0]];
  type R = { dimensionValues: { value: string }[]; metricValues: { value: string }[] };
  const nurAnfragen = { filter: { fieldName: 'eventName', stringFilter: { value: 'anfrage_mail' } } };
  const [summe, quellen, einstieg, ereignisse, ads, adsAnfragen] = await Promise.all([
    post({ dateRanges: zeitraum, metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'averageSessionDuration' }] }),
    post({ dateRanges: jetzt, dimensions: [{ name: 'sessionSourceMedium' }], metrics: [{ name: 'activeUsers' }], orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }], limit: 10 }),
    post({ dateRanges: jetzt, dimensions: [{ name: 'landingPage' }], metrics: [{ name: 'sessions' }, { name: 'bounceRate' }], orderBys: [{ metric: { metricName: 'sessions' }, desc: true }], limit: 10 }),
    post({ dateRanges: jetzt, dimensions: [{ name: 'eventName' }], metrics: [{ name: 'eventCount' }],
      dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: EREIGNISSE } } } }),
    // Ads-Zahlen kommen über die Verknüpfung Ads mit Analytics; ohne sie bleiben die Zeilen leer
    post({ dateRanges: jetzt, dimensions: [{ name: 'sessionGoogleAdsCampaignName' }], metrics: [{ name: 'advertiserAdImpressions' }, { name: 'advertiserAdClicks' }, { name: 'advertiserAdCost' }] }),
    post({ dateRanges: jetzt, dimensions: [{ name: 'sessionGoogleAdsCampaignName' }], metrics: [{ name: 'eventCount' }], dimensionFilter: nurAnfragen }),
  ]);
  if (summe.error) throw new Error(summe.error.message);
  const zaehler = Object.fromEntries(EREIGNISSE.map((e) => [e, Number((ereignisse.rows ?? []).find((r: R) => r.dimensionValues[0].value === e)?.metricValues[0].value ?? 0)]));
  const anfragenJe = new Map<string, number>((adsAnfragen.rows ?? []).map((r: R) => [r.dimensionValues[0].value, Number(r.metricValues[0].value)]));
  const kampagnen = (ads.rows ?? []).map((r: R) => ({ name: r.dimensionValues[0].value, gezeigt: Number(r.metricValues[0].value), klicks: Number(r.metricValues[1].value), kosten: Number(r.metricValues[2].value), anfragen: anfragenJe.get(r.dimensionValues[0].value) ?? 0 }))
    .filter((k: { gezeigt: number; klicks: number }) => k.gezeigt || k.klicks);
  // Mit zwei Zeiträumen liefert GA je Zeitraum eine Zeile (dateRange_0 = jetzt, dateRange_1 = vorher)
  const werte = (i: number) => summe.rows?.find((r: R) => r.dimensionValues?.[0]?.value === `date_range_${i}`)?.metricValues?.map((m: { value: string }) => Number(m.value)) ?? [0, 0, 0];
  const w = werte(0);
  const v = werte(1);
  return {
    besucher: w[0], sitzungen: w[1], verweildauer: Math.round(w[2]),
    vorher: { besucher: v[0], sitzungen: v[1], verweildauer: Math.round(v[2]) },
    quellen: (quellen.rows ?? []).map((r: R) => ({ quelle: r.dimensionValues[0].value, besucher: Number(r.metricValues[0].value) })),
    einstieg: (einstieg.rows ?? []).map((r: R) => ({ seite: r.dimensionValues[0].value, sitzungen: Number(r.metricValues[0].value), absprung: Number(r.metricValues[1].value) })),
    ereignisse: zaehler,
    ads: ads.error ? { fehler: String(ads.error.message) } : kampagnen.length ? { kampagnen } : null,
  };
};

// Begriffe, mit denen A+ gefunden werden will; je Begriff zählen alle Suchanfragen, die ihn enthalten.
const KERNBEGRIFFE: [string, string][] = [
  ['skate', 'Skate (alle Suchen)'], ['skatepark', 'Skatepark'], ['skateanlage', 'Skateanlage'], ['pumptrack', 'Pumptrack'], ['bowl', 'Bowl'],
  ['miniramp', 'Mini-Ramp'], ['umkleide', 'Umkleidekabine'], ['eishockey', 'Eishockey-Bande'], ['grill', 'Grill'], ['pavillon', 'Pavillon'], ['beton', 'Beton'],
];

type Zeile = { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number };
const zeile = (r: Zeile) => ({ name: r.keys?.[0] ?? '', klicks: r.clicks, impressionen: r.impressions, ctr: r.ctr, position: r.position });

// Platz in Deutschland je fest gewählter Suche (genauer Wortlaut), dazu der Platz im Zeitraum davor
const inDeutschland = (liste: string[], de: Zeile[], deVorher: Zeile[]) => {
  const finde = (rows: Zeile[], b: string) => rows.map(zeile).find((z) => z.name.toLowerCase() === b);
  return liste.map((b) => {
    const z = finde(de, b);
    return { name: b, klicks: z?.klicks ?? 0, impressionen: z?.impressionen ?? 0, ctr: z?.ctr ?? 0, position: z?.position ?? 0, vorher: finde(deVorher, b)?.position ?? 0 };
  });
};

export const auswerten = (begriffe: Zeile[], seiten: Zeile[], de: Zeile[] = [], deVorher: Zeile[] = [], liste: string[] = []) => {
  const q = begriffe.map(zeile);
  const qDe = de.map(zeile);
  return {
    suchbegriffe: inDeutschland(liste, de, deVorher),
    begriffe: q.filter((z) => z.klicks > 0).slice(0, 15),
    // Fast auf Seite 1: Platz 4–20, oft gezeigt; hier bringt besserer Inhalt am meisten
    chancen: q.filter((z) => z.position >= 4 && z.position <= 20 && z.impressionen >= 5).sort((a, b) => b.impressionen - a.impressionen).slice(0, 10),
    kern: KERNBEGRIFFE.map(([k, name]) => {
      const t = q.filter((z) => z.name.toLowerCase().includes(k));
      const impr = t.reduce((n, z) => n + z.impressionen, 0);
      const tDe = qDe.filter((z) => z.name.toLowerCase().includes(k));
      const imprDe = tDe.reduce((n, z) => n + z.impressionen, 0);
      return { name, anfragen: t.length, klicks: t.reduce((n, z) => n + z.klicks, 0), impressionen: impr, position: impr ? t.reduce((n, z) => n + z.position * z.impressionen, 0) / impr : 0,
        positionDe: imprDe ? tDe.reduce((n, z) => n + z.position * z.impressionen, 0) / imprDe : 0 };
    }).filter((k) => k.anfragen).sort((a, b) => b.impressionen - a.impressionen),
    seiten: seiten.map(zeile).slice(0, 10),
    // Gezeigt, aber nicht angeklickt: Titel und Beschreibung dieser Seiten prüfen
    ohneKlick: seiten.map(zeile).filter((z) => z.klicks === 0 && z.impressionen >= 20).sort((a, b) => b.impressionen - a.impressionen).slice(0, 10),
  };
};

const gsc = async (token: string, tage: number, liste: string[]) => {
  const post = (body: object) => fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/searchAnalytics/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }).then((r) => r.json());
  const zeitraum = { startDate: tag(tage), endDate: tag(0) };
  const zeitraumVorher = { startDate: tag(2 * tage), endDate: tag(tage + 1) };
  const nurDe = { dimensions: ['query'], rowLimit: 1000, dimensionFilterGroups: [{ filters: [{ dimension: 'country', operator: 'equals', expression: 'deu' }] }] };
  const [summe, vorher, begriffe, seiten, de, deVorher] = await Promise.all([
    post(zeitraum),
    post(zeitraumVorher),
    post({ ...zeitraum, dimensions: ['query'], rowLimit: 1000 }),
    post({ ...zeitraum, dimensions: ['page'], rowLimit: 200 }),
    post({ ...zeitraum, ...nurDe }),
    post({ ...zeitraumVorher, ...nurDe }),
  ]);
  if (summe.error) throw new Error(summe.error.message);
  const leer: Zeile = { clicks: 0, impressions: 0, ctr: 0, position: 0 };
  return { ...zeile(summe.rows?.[0] ?? leer), vorher: zeile(vorher.rows?.[0] ?? leer), ...auswerten(begriffe.rows ?? [], seiten.rows ?? [], de.rows ?? [], deVorher.rows ?? [], liste) };
};

// Eigenes Ads-Konto 692-775-3993 (Grill, Umkleide): nicht mit Analytics verknüpft, damit die Agentur es nicht sieht.
// Ein Google-Ads-Skript im Konto schreibt jede Nacht die Zahlen in diese Tabelle (Quelle: 01_SEO/Tools/ads_skript_tabelle.js).
const ADS_TABELLE = '1zdCd0h7Y2rFfGVU5UTsyP9OpB3Wk-4-WTGBfrEi5kUw';

const eigeneAds = async (token: string, tage: number) => {
  if (!ADS_TABELLE) return null;
  const blatt = (name: string) => fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ADS_TABELLE}/values/${name}!A2:F?valueRenderOption=UNFORMATTED_VALUE`, {
    headers: { Authorization: `Bearer ${token}` },
  }).then((r) => r.json());
  const [t, s] = await Promise.all([blatt('Tage'), blatt('Suchbegriffe')]);
  if (t.error) throw new Error(t.error.message);
  const ab = Number(tag(tage).replace(/-/g, ''));
  // Zeilen: Datum, Name, Gezeigt, Klicks, Kosten, Anfragen; je Name im Zeitraum aufsummiert
  const summe = (rows: unknown[][] = []) => {
    const m = new Map<string, { name: string; gezeigt: number; klicks: number; kosten: number; anfragen: number }>();
    for (const [datum, name, g, k, c, a] of rows) {
      if (Number(datum) < ab) continue;
      const z = m.get(String(name)) ?? { name: String(name), gezeigt: 0, klicks: 0, kosten: 0, anfragen: 0 };
      z.gezeigt += Number(g); z.klicks += Number(k); z.kosten += Number(c); z.anfragen += Number(a);
      m.set(z.name, z);
    }
    return [...m.values()].sort((x, y) => y.gezeigt - x.gezeigt);
  };
  return { kampagnen: summe(t.values), suchbegriffe: summe(s.values).slice(0, 30) };
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ fehler: 'Nur POST' });
  const soll = process.env.SKATE_PREIS_CODE?.trim().toUpperCase();
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {};
  const code = String(body.code ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!soll || !gleich(code, soll)) return res.status(401).json({ fehler: 'Nicht angemeldet.' });
  const tage = [7, 30, 90].includes(Number(body.tage)) ? Number(body.tage) : 30;
  // Suchbegriffe kommen aus googleStichprobe.ts im Admin; nur kurze Texte, höchstens 30
  const liste = (Array.isArray(body.begriffe) ? body.begriffe : []).filter((b: unknown) => typeof b === 'string' && b.length <= 60).slice(0, 30).map((b: string) => b.toLowerCase().trim());

  let key;
  try { key = JSON.parse(process.env.GOOGLE_SA_KEY ?? ''); } catch { return res.status(503).json({ fehler: 'Google-Zugang ist auf dem Server nicht hinterlegt.' }); }
  try {
    const token = await zugang(key);
    const [g, s, p, e] = await Promise.allSettled([ga(token, tage), gsc(token, tage, liste), plaetze(), eigeneAds(token, tage)]);
    return res.status(200).json({
      tage,
      plaetze: p.status === 'fulfilled' ? p.value : null,
      ga: g.status === 'fulfilled' ? g.value : { fehler: String(g.reason?.message ?? g.reason) },
      gsc: s.status === 'fulfilled' ? s.value : { fehler: String(s.reason?.message ?? s.reason) },
      eigeneAds: e.status === 'fulfilled' ? e.value : { fehler: String(e.reason?.message ?? e.reason) },
    });
  } catch (e) {
    return res.status(502).json({ fehler: (e as Error).message });
  }
}
