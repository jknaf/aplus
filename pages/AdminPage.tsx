import React, { useCallback, useEffect, useState } from 'react';
import PageShell from '../components/PageShell';
import { usePreise, type CodeZeile } from '../components/katalog/usePreise';
import { STICHPROBE, STICHPROBE_STAND } from '../googleStichprobe';

// Nur für A+: Kundencodes erzeugen und sehen, wer welchen Code bekommen und eingelöst hat; dazu die Analyse (Google Analytics, Google Ads).
// Nirgends verlinkt; ohne Betreiber-Code zeigt die Seite nur die Anmeldung.
const datum = (s: string) => new Date(s).toLocaleDateString('de-DE');
const zeit = (s: string) => new Date(s).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });

const Status: React.FC<{ z: CodeZeile }> = ({ z }) => z.eingeloest
  ? <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-brand-orange/15 text-brand-dark">Eingelöst am {zeit(z.eingeloest)}</span>
  : z.abgelaufen
    ? <span className="text-xs text-brand-muted">Abgelaufen</span>
    : <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-brand-surface text-brand-dark">Offen</span>;

const feld = 'w-full px-4 py-3 rounded-lg border border-brand-dark/15 bg-white focus:outline-none focus:border-brand-orange';
const knopf = 'px-6 py-3 rounded-lg bg-brand-orange text-white font-bold uppercase tracking-wider text-sm hover:bg-brand-dark transition-colors disabled:opacity-50';

// Analyse: Google Analytics und Search Console kommen über /api/analyse (Dienstkonto „GSC Audit“, nur lesend);
// Google Ads kommt über die Verknüpfung des Ads-Kontos mit Analytics. Der Server gibt die Zugangsdaten nie an den Browser.
// Für A+, nicht für Web-Experten: Alltagssprache, und zu jeder Tabelle ein Satz, was man damit tut.
type Zeile = { name: string; klicks: number; impressionen: number; ctr: number; position: number };
type Kern = { name: string; anfragen: number; klicks: number; impressionen: number; position: number; positionDe?: number };
type Suchbegriff = Zeile & { vorher: number };
type GaWerte = { besucher: number; sitzungen: number; verweildauer: number };
type GaDaten = GaWerte & { vorher: GaWerte; quellen: { quelle: string; besucher: number }[]; einstieg: { seite: string; sitzungen: number; absprung: number }[];
  ereignisse?: Record<string, number>; ads?: { kampagnen: Kampagne[] } | { fehler: string } | null };
type Kampagne = { name: string; gezeigt: number; klicks: number; kosten: number; anfragen: number };
type GscDaten = Zeile & { vorher: Zeile; suchbegriffe?: Suchbegriff[]; begriffe: Zeile[]; chancen: Zeile[]; kern: Kern[]; seiten: Zeile[]; ohneKlick: Zeile[] };
type Probe = { stand: string; liste: { begriff: string; platz: number | null; davor: string[] }[] };
// Preis-Links: der Katalog MIT Preisen, nur für Kunden, die A+ ihn schickt. Die Website selbst zeigt ihn ohne Preise.
const SPRACHEN = [['de', 'Deutsch'], ['en', 'Englisch'], ['fr', 'Französisch']] as const;
const PreisLinks: React.FC<{ laden: (sperren?: boolean) => Promise<{ schluessel?: string; seit?: string; fehler?: string }> }> = ({ laden }) => {
  const [stand, setStand] = useState<{ schluessel?: string; seit?: string; fehler?: string } | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [kopiert, setKopiert] = useState('');
  useEffect(() => { laden().then(setStand); }, [laden]);
  const sperren = async () => {
    if (!window.confirm('Alle bisher verschickten Preis-Links funktionieren danach nicht mehr. Es gibt sofort drei neue Links. Fortfahren?')) return;
    setLaeuft(true); setStand(await laden(true)); setLaeuft(false);
  };
  const link = (l: string) => `${window.location.origin}/preise/${stand?.schluessel}/${l}`;
  const kopieren = (l: string) => { navigator.clipboard?.writeText(link(l)); setKopiert(l); };
  return (
    <div className="bg-white rounded-2xl shadow-[0_2px_12px_rgba(0,0,0,0.05)] p-6 max-w-4xl">
      <h2 className="font-heading font-extrabold text-xl text-brand-dark mb-2">Katalog mit Preisen</h2>
      <p className="text-sm text-brand-muted mb-5">Diese Links öffnen den Katalog mit allen Preisen. Schicken Sie sie nur an Kunden, die Preise sehen sollen. Auf der Website steht der Katalog ohne Preise.</p>
      {!stand && <p className="text-sm text-brand-muted">Links werden geladen …</p>}
      {stand?.fehler && <p className="text-sm text-red-700" role="alert">{stand.fehler}</p>}
      {stand?.schluessel && <>
        <div className="space-y-3">
          {SPRACHEN.map(([l, name]) => (
            <div key={l} className="flex flex-wrap items-center gap-3">
              <span className="w-28 font-mono text-xs uppercase tracking-widest text-brand-muted">{name}</span>
              <a href={link(l)} target="_blank" rel="noreferrer" className="flex-1 min-w-[240px] font-mono text-sm break-all text-brand-dark underline">{link(l)}</a>
              <button type="button" onClick={() => kopieren(l)} className="px-4 py-2 rounded-lg border border-brand-dark/15 text-sm font-semibold hover:border-brand-orange">{kopiert === l ? 'Kopiert' : 'Kopieren'}</button>
            </div>
          ))}
        </div>
        <div className="mt-6 pt-5 border-t border-brand-dark/10 flex flex-wrap items-center gap-4">
          <button type="button" onClick={sperren} disabled={laeuft} className={knopf}>{laeuft ? 'Sperre …' : 'Links sperren'}</button>
          <p className="text-sm text-brand-muted flex-1 min-w-[240px]">Gültig seit {stand.seit && zeit(stand.seit)}. Sperren macht alle verschickten Links ungültig und erzeugt drei neue.</p>
        </div>
      </>}
    </div>
  );
};

export type AnalyseDaten = { ga: GaDaten | { fehler: string }; gsc: GscDaten | { fehler: string }; plaetze?: Probe | null;
  eigeneAds?: { kampagnen: Kampagne[]; suchbegriffe: Kampagne[] } | { fehler: string } | null };
const FEST: Probe = { stand: STICHPROBE_STAND, liste: STICHPROBE };

const zahl = (n: number) => Math.round(n).toLocaleString('de-DE');
const euro = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const prozent = (n: number) => `${(n * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`;
const platz = (n: number) => n ? `Platz ${Math.round(n)}` : '–';
const seite = (n: number) => !n ? '–' : n <= 10 ? 'Seite 1' : n <= 20 ? 'Seite 2' : n <= 30 ? 'Seite 3' : 'weiter hinten';
const dauer = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`;
const pfad = (url: string) => url.replace(/^https?:\/\/[^/]+/, '') || '/';
const QUELLEN: Record<string, string> = { 'google / organic': 'Google-Suche', '(direct) / (none)': 'Direkt (Adresse eingetippt, Lesezeichen)', 'bing / organic': 'Bing-Suche' };
const quelle = (q: string) => QUELLEN[q] ?? q.replace(' / referral', ' (Link)').replace(' / organic', ' (Suche)');
// Vergleich mit dem gleich langen Zeitraum davor; bei Platz ist weniger besser
const trend = (jetzt: number, vorher: number, kleinerBesser = false) => {
  if (!vorher) return undefined;
  const d = Math.round(((jetzt - vorher) / vorher) * 100);
  if (Math.abs(d) < 3) return 'etwa gleich wie davor';
  const besser = kleinerBesser ? d < 0 : d > 0;
  return `${besser ? '▲ besser' : '▼ schlechter'} als davor (${zahl(vorher)})`;
};

// Platz-Entwicklung einer Suche: verglichen werden die angezeigten (gerundeten) Plätze, sonst stünde „schlechter“ bei gleichem Platz
const entwicklung = (jetzt: number, vorher: number) => {
  if (!jetzt || !vorher) return null;
  const d = Math.round(vorher) - Math.round(jetzt);
  if (!d) return { text: 'gleich wie davor', farbe: 'text-brand-muted' };
  const n = Math.abs(d) === 1 ? '1 Platz' : `${Math.abs(d)} Plätze`;
  return d > 0 ? { text: `▲ ${n} besser`, farbe: 'text-[#4E6F33]' } : { text: `▼ ${n} schlechter`, farbe: 'text-red-700' };
};
// Farbe nach Google-Seite: Seite 1 grün, Seite 2 ocker, dahinter rot
const seitenFarbe = (p: number) => p <= 10 ? '#4E6F33' : p <= 20 ? '#B7791F' : '#B91C1C';
const SKALA = 30;

// Wo A+ bei den Kernbegriffen steht: je Begriff eine Zeile mit Platz, Leiste 1–30 und wer davor steht
const Rangliste: React.FC<{ gsc: GscDaten | null; laeuft: boolean; probe: Probe }> = ({ gsc, laeuft, probe }) => (
  <div className="rounded-xl border border-brand-dark/10 mb-6">
    <div className="px-5 pt-5 pb-4">
      <h3 className="font-heading text-lg font-extrabold text-brand-dark">Wo A+ bei Google steht</h3>
      <p className="text-sm text-brand-muted mt-1 max-w-3xl">Die wichtigsten Suchbegriffe in Deutschland. Der Platz ist Googles eigener Schnitt im Zeitraum. Platz 1 bis 10 ist Seite 1.
        Wer davor steht, stammt aus der Prüfung bei google.de vom {new Date(probe.stand).toLocaleDateString('de-DE')}. Sie läuft jede Woche auf dem A+-Rechner.</p>
      <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-xs text-brand-dark/80">
        {[['#4E6F33', 'Seite 1'], ['#B7791F', 'Seite 2'], ['#B91C1C', 'Seite 3 und weiter']].map(([f, t]) => (
          <span key={t} className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: f }} />{t}</span>
        ))}
      </div>
    </div>
    <div className="hidden md:grid grid-cols-[minmax(10rem,1.1fr)_minmax(14rem,1.5fr)_minmax(14rem,1.6fr)] gap-6 px-5 py-2 border-t border-brand-dark/10 font-mono text-[11px] uppercase tracking-widest text-brand-muted">
      <span>Suchbegriff</span><span>Platz von A+</span><span>Wer davor steht</span>
    </div>
    <ul>
      {!gsc && <li className="border-t border-brand-dark/5 px-5 py-5 text-sm text-brand-muted">{laeuft ? 'Lädt …' : 'Keine Daten.'}</li>}
      {gsc && probe.liste.map((s) => {
        const z = gsc.suchbegriffe?.find((b) => b.name === s.begriff);
        const p = z?.position ?? 0;
        const e = entwicklung(p, z?.vorher ?? 0);
        return (
          <li key={s.begriff} className="border-t border-brand-dark/5 px-5 py-4 grid md:grid-cols-[minmax(10rem,1.1fr)_minmax(14rem,1.5fr)_minmax(14rem,1.6fr)] gap-x-6 gap-y-3 md:items-center">
            <div>
              <div className="font-semibold text-brand-dark">{s.begriff}</div>
              {z?.impressionen ? <div className="text-xs text-brand-muted mt-0.5">{zahl(z.impressionen)}-mal bei Google gezeigt</div> : null}
            </div>
            <div className="flex items-center gap-4">
              {p ? <>
                <div className="w-16 shrink-0">
                  <div className="text-3xl font-extrabold leading-none tabular-nums" style={{ color: seitenFarbe(p) }}>{Math.round(p)}</div>
                  <div className="text-[11px] text-brand-muted mt-1">{seite(p)}</div>
                </div>
                <div className="flex-1 min-w-0">
                  {/* Leiste Platz 1–30, je Google-Seite ein Drittel; der Punkt zeigt den Platz von A+ */}
                  <div className="relative h-2 rounded-full bg-brand-surface" aria-hidden="true">
                    <div className="absolute inset-y-0 left-0 w-1/3 rounded-l-full bg-[#4E6F33]/15" />
                    <div className="absolute inset-y-0 left-1/3 w-px bg-white" /><div className="absolute inset-y-0 left-2/3 w-px bg-white" />
                    <span className="absolute top-1/2 w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white"
                      style={{ left: `${(Math.min(p, SKALA) - 0.5) / SKALA * 100}%`, background: seitenFarbe(p) }} />
                  </div>
                  {e && <div className={`text-xs font-semibold mt-2 ${e.farbe}`}>{e.text}</div>}
                </div>
              </> : <div className="text-sm text-brand-muted">Zu selten gesucht, Google nennt keinen Platz.</div>}
            </div>
            <div>
              {s.davor.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {s.davor.map((d) => <span key={d} className="px-2 py-0.5 rounded-md bg-brand-bg text-xs text-brand-dark">{d}</span>)}
                </div>
              ) : <div className="text-sm font-semibold text-[#4E6F33]">Niemand, A+ steht ganz oben</div>}
              <div className="text-[11px] text-brand-muted mt-1.5">{s.platz ? `Bei google.de geprüft: Platz ${s.platz}` : 'Bei google.de geprüft: nicht auf Seite 1'}</div>
            </div>
          </li>
        );
      })}
    </ul>
  </div>
);

type Kennzahl = { name: string; frage: string; wert?: string; trend?: string };
type Tabelle = { titel: string; hinweis?: string; spalten: string[]; zeilen?: (string | number)[][] };
type Bereich = { id: 'ga' | 'gsc' | 'ads' | 'eigeneAds'; titel: string; was: string; zahlen: Kennzahl[]; tabellen: Tabelle[]; braucht?: string[]; fehler?: string };

const adsBereich = (id: Bereich['id'], titel: string, was: string, ads: Kampagne[] | null, fehler: string | undefined, braucht: string[] | undefined, mehr: Tabelle[] = []): Bereich => {
  const summe = (f: (k: Kampagne) => number) => ads ? ads.reduce((n, k) => n + f(k), 0) : 0;
  const [gezeigt, klicks, kosten, anfragen] = [summe((k) => k.gezeigt), summe((k) => k.klicks), summe((k) => k.kosten), summe((k) => k.anfragen)];
  return { id, titel, was, fehler, braucht,
    zahlen: [
      { name: 'Anzeigen gezeigt', frage: 'Wie oft wurden die Anzeigen angezeigt?', wert: ads ? zahl(gezeigt) : undefined },
      { name: 'Klicks', frage: 'Wie oft wurde darauf geklickt?', wert: ads ? zahl(klicks) : undefined },
      { name: 'Klickrate', frage: 'Von 100, die eine Anzeige sehen, klicken so viele.', wert: ads && gezeigt ? prozent(klicks / gezeigt) : undefined },
      { name: 'Kosten', frage: 'Was wurde im Zeitraum ausgegeben?', wert: ads ? euro(kosten) : undefined },
      { name: 'Kosten je Klick', frage: 'Was berechnet Google im Schnitt für einen Klick auf eine Anzeige?', wert: ads && klicks ? euro(kosten / klicks) : undefined },
      { name: 'Anfragen', frage: 'Wie viele Mail-Anfragen kamen von Besuchern über Anzeigen?', wert: ads ? zahl(anfragen) : undefined },
      { name: 'Kosten je Anfrage', frage: 'Was kostet eine Anfrage?', wert: ads && anfragen ? euro(kosten / anfragen) : undefined },
    ],
    tabellen: [{ titel: 'Kampagnen', spalten: ['Kampagne', 'Gezeigt', 'Klicks', 'Kosten', 'Je Klick', 'Anfragen'],
      zeilen: ads?.map((k) => [k.name, zahl(k.gezeigt), zahl(k.klicks), euro(k.kosten), k.klicks ? euro(k.kosten / k.klicks) : '–', zahl(k.anfragen)]) }, ...mehr] };
};

const bereiche = (d: AnalyseDaten | null): Bereich[] => {
  const ga = d && !('fehler' in d.ga) ? d.ga : null;
  const gsc = d && !('fehler' in d.gsc) ? d.gsc : null;
  const ev = ga?.ereignisse;
  const ads = ga?.ads && 'kampagnen' in ga.ads ? ga.ads.kampagnen : null;
  // Statt Googles Gesamtschnitt (zählt auch belanglose Suchen): wie viele der wichtigen Suchen in Deutschland auf Seite 1 stehen
  const wichtig = gsc?.suchbegriffe ?? [];
  const seite1 = (p: number) => p > 0 && Math.round(p) <= 10;
  const [vorn, vornVorher] = [wichtig.filter((b) => seite1(b.position)).length, wichtig.filter((b) => seite1(b.vorher)).length];
  const eigen = d?.eigeneAds && 'kampagnen' in d.eigeneAds ? d.eigeneAds : null;
  return [
    { id: 'gsc', titel: 'Google-Suche', was: 'Wie gut wird A+ bei Google gefunden? Platz 1 steht ganz oben, ab Platz 11 ist man auf Seite 2, und dort klickt kaum noch jemand. Die letzten 2–3 Tage fehlen noch.',
      fehler: d && 'fehler' in d.gsc ? d.gsc.fehler : undefined,
      zahlen: [
        { name: 'Besuche aus Google', frage: 'Wie oft hat jemand in der Google-Suche auf A+ geklickt?', wert: gsc ? zahl(gsc.klicks) : undefined, trend: gsc ? trend(gsc.klicks, gsc.vorher.klicks) : undefined },
        { name: 'Bei Google gezeigt', frage: 'Wie oft stand A+ in den Suchergebnissen?', wert: gsc ? zahl(gsc.impressionen) : undefined, trend: gsc ? trend(gsc.impressionen, gsc.vorher.impressionen) : undefined },
        { name: 'Wichtige Suchen auf Seite 1', frage: 'Bei wie vielen der wichtigsten Suchbegriffe steht A+ in Deutschland auf Seite 1? Die Begriffe stehen unten in „Wo A+ bei Google steht“.',
          wert: wichtig.length ? `${vorn} von ${wichtig.length}` : undefined, trend: wichtig.length ? trend(vorn, vornVorher) : undefined },
        { name: 'Wer klickt', frage: 'Von 100, die A+ in der Suche sehen, klicken so viele.', wert: gsc ? prozent(gsc.ctr) : undefined },
      ],
      tabellen: [
        { titel: 'Unsere Themen bei Google', hinweis: 'Alle Suchen, die das Wort enthalten. „Alle Länder“ zählt auch Suchen aus den Niederlanden, England oder der Schweiz mit; dort steht A+ meist weit hinten, das drückt den Schnitt. Für Kunden in Deutschland zählt die Spalte „Deutschland“.',
          spalten: ['Thema', 'Gezeigt', 'Besuche', 'Platz alle Länder', 'Platz Deutschland', 'Seite (Deutschland)'],
          zeilen: gsc?.kern.map((k) => [k.name, zahl(k.impressionen), zahl(k.klicks), platz(k.position), platz(k.positionDe ?? 0), seite(k.positionDe ?? 0)]) },
        { titel: 'Fast oben: hier lohnt sich Arbeit', hinweis: 'Diese Suchen zeigen A+ schon, aber nicht ganz vorn. Ein Absatz Text, ein Bild oder eine Referenz zu genau diesem Begriff bringt hier am schnellsten mehr Besuche.',
          spalten: ['Suche', 'Gezeigt', 'Platz', 'Seite'], zeilen: gsc?.chancen.map((z) => [z.name, zahl(z.impressionen), platz(z.position), seite(z.position)]) },
        { titel: 'Oft gezeigt, nie angeklickt', hinweis: 'Diese Seiten erscheinen bei Google, aber niemand klickt. Meist passen Überschrift oder Kurzbeschreibung in der Trefferliste nicht zur Suche.',
          spalten: ['Seite', 'Gezeigt', 'Platz'], zeilen: gsc?.ohneKlick.map((z) => [pfad(z.name), zahl(z.impressionen), platz(z.position)]) },
        { titel: 'Womit die Besucher kommen', hinweis: 'Die Suchen, über die tatsächlich jemand auf die Webseite kam.',
          spalten: ['Suche', 'Besuche', 'Gezeigt', 'Platz'], zeilen: gsc?.begriffe.map((z) => [z.name, zahl(z.klicks), zahl(z.impressionen), platz(z.position)]) },
      ] },
    { id: 'ga', titel: 'Google Analytics', was: 'Was passiert auf der Webseite: wer kommt, woher, und wo steigen die Besucher ein? Gezählt wird nur, wer im Cookie-Hinweis zugestimmt hat.',
      fehler: d && 'fehler' in d.ga ? d.ga.fehler : undefined,
      zahlen: [
        { name: 'Besucher', frage: 'Wie viele verschiedene Personen waren da?', wert: ga ? zahl(ga.besucher) : undefined, trend: ga ? trend(ga.besucher, ga.vorher.besucher) : undefined },
        { name: 'Besuche', frage: 'Wie oft wurde die Seite insgesamt besucht?', wert: ga ? zahl(ga.sitzungen) : undefined, trend: ga ? trend(ga.sitzungen, ga.vorher.sitzungen) : undefined },
        { name: 'Verweildauer', frage: 'Wie lange bleibt ein Besuch im Schnitt?', wert: ga ? dauer(ga.verweildauer) : undefined, trend: ga ? trend(ga.verweildauer, ga.vorher.verweildauer) : undefined },
        { name: 'Konfigurator gestartet', frage: 'Wie oft hat jemand im Konfigurator selbst etwas geändert? Gemessen seit 15.12.2026.', wert: ev ? zahl(ev.konfigurator_start ?? 0) : undefined },
        { name: 'Codes eingelöst', frage: 'Wie oft wurde ein Code für Preise oder den Konfigurator eingelöst? Gemessen seit 15.12.2026.', wert: ev ? zahl(ev.preis_freigeschaltet ?? 0) : undefined },
        { name: 'Anfragen per Mail', frage: 'Wie oft wurde ein Mail-Link an A+ geklickt? Gemessen seit 15.12.2026.', wert: ev ? zahl(ev.anfrage_mail ?? 0) : undefined },
      ],
      tabellen: [
        { titel: 'Woher die Besucher kommen', spalten: ['Herkunft', 'Besucher'], zeilen: ga?.quellen.map((q) => [quelle(q.quelle), zahl(q.besucher)]) },
        { titel: 'Wo die Besucher einsteigen', hinweis: 'Die erste Seite eines Besuchs. „Gleich wieder weg“ heißt: nach dieser einen Seite gegangen. Ist der Wert hoch, überzeugt die Seite nicht.',
          spalten: ['Seite', 'Besuche', 'Gleich wieder weg'], zeilen: ga?.einstieg.map((e) => [e.seite || '/', zahl(e.sitzungen), prozent(e.absprung)]) },
      ] },
    adsBereich('ads', 'Google Ads: Agentur (Skateanlagen)', 'Konto 286-402-3586, betreut von der Agentur. Anfragen zählen nur, wenn der Besucher im Cookie-Hinweis Statistik erlaubt hat.',
      ads, ga?.ads && 'fehler' in ga.ads ? ga.ads.fehler : undefined,
      ads ? undefined : ['Ads-Konto 286-402-3586 mit Google Analytics verknüpft (Property 564281734)', 'Conversion „Anfrage“ in Ads, im Tag Manager GTM-K85ZS6XF auf das Ereignis anfrage_mail oder den Klick auf den Mail-Link gelegt']),
    adsBereich('eigeneAds', 'Google Ads: eigenes Konto (Grill, Umkleide)', 'Konto 692-775-3993. Die Zahlen sind vom Vortag. Anfragen zählen nur, wenn der Besucher im Cookie-Hinweis Werbung erlaubt hat.',
      eigen?.kampagnen ?? null, d?.eigeneAds && 'fehler' in d.eigeneAds ? d.eigeneAds.fehler : undefined,
      eigen ? undefined : ['Google-Ads-Skript im Konto 692-775-3993 schreibt in die Tabelle, Tabellen-ID in api/analyse.ts (ADS_TABELLE)'],
      [{ titel: 'Wonach gesucht wurde', hinweis: 'Die Suchen, bei denen eine Anzeige erschien. Steht hier etwas Unpassendes, kommt es als Ausschluss in die Kampagne.',
        spalten: ['Suche', 'Gezeigt', 'Klicks', 'Kosten', 'Anfragen'],
        zeilen: eigen?.suchbegriffe.map((k) => [k.name, zahl(k.gezeigt), zahl(k.klicks), euro(k.kosten), zahl(k.anfragen)]) }]),
  ];
};
const ZEITRAEUME = [7, 30, 90];

const BEGRIFFE = STICHPROBE.map((s) => s.begriff);
const Analyse: React.FC<{ laden: (tage: number, begriffe?: string[]) => Promise<AnalyseDaten | { fehler: string }> }> = ({ laden }) => {
  const [tage, setTage] = useState(30);
  const [daten, setDaten] = useState<AnalyseDaten | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(true);
  useEffect(() => {
    let aktiv = true;
    setLaeuft(true);
    laden(tage, BEGRIFFE).then((d) => {
      if (!aktiv) return;
      if ('fehler' in d) { setFehler(d.fehler); setDaten(null); } else { setFehler(null); setDaten(d); }
      setLaeuft(false);
    });
    return () => { aktiv = false; };
  }, [tage, laden]);
  const status = laeuft ? 'Lädt …' : fehler ? 'Nicht verbunden' : 'Verbunden';
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-brand-surface text-brand-dark" role="status">{status}</span>
        <div className="flex gap-2" role="group" aria-label="Zeitraum">
          {ZEITRAEUME.map((n) => (
            <button key={n} type="button" onClick={() => setTage(n)} aria-pressed={tage === n}
              className={`px-3 py-1.5 rounded-md text-sm border ${tage === n ? 'bg-brand-dark text-white border-brand-dark' : 'border-brand-dark/15 text-brand-dark'}`}>{n} Tage</button>
          ))}
        </div>
        {fehler && <p className="text-sm text-red-700 basis-full" role="alert">{fehler}</p>}
      </div>
      {bereiche(daten).map((a) => (
        <section key={a.id} className="bg-white rounded-2xl shadow-[0_2px_12px_rgba(0,0,0,0.05)] p-6" aria-labelledby={`an-${a.id}`}>
          <h2 id={`an-${a.id}`} className="text-2xl font-extrabold font-heading text-brand-dark uppercase tracking-tight">{a.titel}</h2>
          <p className="text-sm text-brand-muted mt-1 mb-5">{a.was} Zeitraum: letzte {tage} Tage.</p>
          {a.fehler && <p className="text-sm text-red-700 mb-4" role="alert">{a.fehler}</p>}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
            {a.zahlen.map((z) => (
              <div key={z.name} className="rounded-xl border border-brand-dark/10 p-4">
                <div className="font-mono text-xs uppercase tracking-widest text-brand-muted">{z.name}</div>
                <div className="text-3xl font-extrabold text-brand-dark my-1">{z.wert ?? '–'}</div>
                {z.trend && <div className={`text-xs font-semibold mb-1 ${z.trend.startsWith('▲') ? 'text-[#4E6F33]' : z.trend.startsWith('▼') ? 'text-red-700' : 'text-brand-muted'}`}>{z.trend}</div>}
                <div className="text-xs text-brand-muted">{z.frage}</div>
              </div>
            ))}
          </div>
          {a.id === 'gsc' && <Rangliste gsc={daten && !('fehler' in daten.gsc) ? daten.gsc : null} laeuft={laeuft} probe={daten?.plaetze ?? FEST} />}
          {a.tabellen.map((t) => (
            <div key={t.titel} className="rounded-xl border border-brand-dark/10 mb-6">
              <div className="px-5 pt-5 pb-3">
                <h3 className="font-heading text-lg font-extrabold text-brand-dark">{t.titel}</h3>
                {t.hinweis && <p className="text-sm text-brand-muted mt-1 max-w-3xl">{t.hinweis}</p>}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-brand-bg/70 font-mono text-[11px] uppercase tracking-widest text-brand-muted">
                    <tr>{t.spalten.map((c, j) => <th key={c} className={`px-5 py-2.5 font-medium whitespace-nowrap ${j ? 'text-right' : ''}`}>{c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {t.zeilen?.length ? t.zeilen.map((z, i) => (
                      <tr key={i} className="border-t border-brand-dark/5 hover:bg-brand-bg/40">{z.map((c, j) => {
                        // „Platz 7“ und „Seite 1“ in der Farbe der Google-Seite
                        const p = typeof c === 'string' ? Number(c.match(/^Platz (\d+)/)?.[1] ?? 0) || ({ 'Seite 1': 1, 'Seite 2': 11, 'Seite 3': 21, 'weiter hinten': 31 } as Record<string, number>)[c] || 0 : 0;
                        return <td key={j} className={`px-5 py-3 ${j ? 'text-right whitespace-nowrap tabular-nums' : 'text-brand-dark font-medium break-words min-w-[10rem]'}`}
                          style={p ? { color: seitenFarbe(p), fontWeight: 600 } : undefined}>{c}</td>;
                      })}</tr>
                    )) : <tr className="border-t border-brand-dark/5"><td colSpan={t.spalten.length} className="px-5 py-5 text-brand-muted">{a.braucht ? `Keine Daten, solange ${a.titel} nicht angebunden ist.` : laeuft ? 'Lädt …' : 'Keine Daten im Zeitraum.'}</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          {a.braucht && (
            <div>
              <h3 className="font-mono text-xs uppercase tracking-widest text-brand-muted mb-2">Für die Anbindung nötig</h3>
              <ul className="list-disc pl-5 text-sm text-brand-dark space-y-1">{a.braucht.map((b) => <li key={b}>{b}</li>)}</ul>
            </div>
          )}
        </section>
      ))}
    </div>
  );
};

const AdminPage: React.FC = () => {
  const { betreiber, freischalten, kundencode, codeliste, preislink, analyse, abmelden } = usePreise();
  const [codes, setCodes] = useState<CodeZeile[] | null>(null);
  const [anmeldung, setAnmeldung] = useState('');
  const [fuer, setFuer] = useState('');
  const [art, setArt] = useState<'preise' | 'konfigurator'>('preise');
  const [neu, setNeu] = useState<{ code?: string; bis?: string; fehler?: string } | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [reiter, setReiter] = useState<'codes' | 'preislinks' | 'analyse'>('codes');

  const laden = useCallback(async () => setCodes(await codeliste()), [codeliste]);
  useEffect(() => { if (betreiber) laden(); }, [betreiber, laden]);

  const anmelden = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setLaeuft(true);
    const f = await freischalten(anmeldung);
    setLaeuft(false);
    setNeu(f ? { fehler: f } : null);
  };
  const erzeugen = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setLaeuft(true);
    const r = await kundencode(art, fuer);
    setLaeuft(false);
    setNeu(r);
    if (r.code) { setFuer(''); laden(); }
  };

  return (
    <PageShell title="Admin" noIndex>
      <section className="container mx-auto px-4 sm:px-6 lg:px-8 pt-32 md:pt-40 pb-32 max-w-6xl">
        <span className="inline-block py-1 px-3 border border-brand-orange/30 text-brand-orange font-mono text-xs mb-6 uppercase tracking-widest bg-brand-orange/5 rounded-md">Nur für A+</span>
        <h1 className="text-4xl md:text-6xl font-extrabold font-heading text-brand-dark uppercase tracking-normal [word-spacing:0.12em] leading-none mb-10">Admin</h1>

        {!betreiber ? (
          <form onSubmit={anmelden} className="max-w-md bg-white rounded-2xl shadow-[0_2px_12px_rgba(0,0,0,0.05)] p-6">
            <label htmlFor="betreiber-code" className="block font-mono text-xs uppercase tracking-widest text-brand-muted mb-2">Betreiber-Code</label>
            <input id="betreiber-code" value={anmeldung} onChange={(e) => setAnmeldung(e.target.value)} autoComplete="off" className={`${feld} font-mono uppercase tracking-widest`} />
            {neu?.fehler && <p className="mt-3 text-sm text-red-700" role="alert">{neu.fehler}</p>}
            <button type="submit" disabled={!anmeldung.trim() || laeuft} className={`${knopf} mt-4`}>{laeuft ? 'Prüfe …' : 'Anmelden'}</button>
          </form>
        ) : (
          <>
            <div className="flex gap-2 mb-6" role="tablist">
              {([['codes', 'Kundencodes'], ['preislinks', 'Preis-Links'], ['analyse', 'Analyse']] as const).map(([id, name]) => (
                <button key={id} type="button" role="tab" aria-selected={reiter === id} onClick={() => setReiter(id)}
                  className={`px-5 py-2.5 rounded-lg text-sm font-bold uppercase tracking-wider ${reiter === id ? 'bg-brand-dark text-white' : 'bg-white text-brand-dark border border-brand-dark/15'}`}>{name}</button>
              ))}
            </div>
            {reiter === 'analyse' ? <Analyse laden={analyse} /> : reiter === 'preislinks' ? <PreisLinks laden={preislink} /> : <>
            <form onSubmit={erzeugen} className="flex flex-wrap items-end gap-3 bg-white rounded-2xl shadow-[0_2px_12px_rgba(0,0,0,0.05)] p-5 mb-4">
              <label className="flex-1 min-w-[240px]">
                <span className="block font-mono text-xs uppercase tracking-widest text-brand-muted mb-2">Für wen *</span>
                <input value={fuer} onChange={(e) => setFuer(e.target.value)} required maxLength={120} placeholder="z. B. Gemeinde, Ansprechpartner" className={feld} />
              </label>
              <label>
                <span className="block font-mono text-xs uppercase tracking-widest text-brand-muted mb-2">Art</span>
                <select value={art} onChange={(e) => setArt(e.target.value as 'preise' | 'konfigurator')} className={feld}>
                  <option value="preise">Katalog</option>
                  <option value="konfigurator">Konfigurator</option>
                </select>
              </label>
              <button type="submit" disabled={!fuer.trim() || laeuft} className={knopf}>{laeuft ? 'Erzeuge …' : 'Code erzeugen'}</button>
            </form>

            {neu && (
              <div className="mb-10 rounded-2xl border border-brand-orange/30 bg-brand-orange/5 p-5" role="status">
                {neu.code ? (
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="font-mono text-lg tracking-wider bg-white border border-brand-dark/15 rounded-lg px-4 py-2 select-all break-all">{neu.code}</span>
                    <button type="button" onClick={() => navigator.clipboard?.writeText(neu.code!)} className={knopf}>Kopieren</button>
                    <p className="text-sm text-brand-muted basis-full">
                      Einlösbar einmal bis {neu.bis && datum(neu.bis)}. {neu.code.startsWith('K-')
                        ? 'Danach kann der Kunde 2 Tage lang im Konfigurator planen.'
                        : 'Danach sieht der Kunde den Katalog, bis er die Seite neu lädt.'}
                    </p>
                  </div>
                ) : <p className="text-sm text-red-700" role="alert">{neu.fehler}</p>}
              </div>
            )}

            <div className="overflow-x-auto bg-white rounded-2xl shadow-[0_2px_12px_rgba(0,0,0,0.05)]">
              <table className="w-full text-sm text-left">
                <thead className="font-mono text-xs uppercase tracking-widest text-brand-muted">
                  <tr>{['Code', 'Für wen', 'Art', 'Erstellt', 'Einlösbar bis', 'Status'].map((t) => <th key={t} className="px-5 py-4 font-medium whitespace-nowrap">{t}</th>)}</tr>
                </thead>
                <tbody>
                  {codes === null && <tr><td colSpan={6} className="px-5 py-6 text-brand-muted">Liste wird geladen …</td></tr>}
                  {codes?.length === 0 && <tr><td colSpan={6} className="px-5 py-6 text-brand-muted">Noch keine Codes erzeugt.</td></tr>}
                  {codes?.map((z) => (
                    <tr key={z.code} className="border-t border-brand-dark/5">
                      <td className="px-5 py-3 font-mono whitespace-nowrap select-all">{z.code}</td>
                      <td className="px-5 py-3">{z.fuer}</td>
                      <td className="px-5 py-3">{z.art === 'konfigurator' ? 'Konfigurator' : 'Katalog'}</td>
                      <td className="px-5 py-3 whitespace-nowrap">{datum(z.erstellt)}</td>
                      <td className="px-5 py-3 whitespace-nowrap">{datum(z.bis)}</td>
                      <td className="px-5 py-3 whitespace-nowrap"><Status z={z} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>}
            <button type="button" onClick={abmelden} className="mt-6 text-sm text-brand-muted hover:text-brand-dark">Auf diesem Gerät abmelden</button>
          </>
        )}
      </section>
    </PageShell>
  );
};

export default AdminPage;
