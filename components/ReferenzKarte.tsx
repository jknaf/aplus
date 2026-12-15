import React, { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useT } from '../i18n';
import Plankopf from './Plankopf';

// Alle Anlagen aus der Referenzliste 2026 (Referenzlisten seit 1999 und Lieferscheine): [Ort, Art, Jahre, Breite, Länge, Land].
// Lage = Gemeinde nach dem Gemeindeverzeichnis des BKG, Ausland und Ortsteile von Hand.
type Anlage = [string, string, string, number, number, string];

const ARTEN: { art: string; farbe: string; name: [string, string, string] }[] = [
  { art: 'Skatepark', farbe: '#6B8F4A', name: ['Skateparks', 'Skateparks', 'Skateparks'] },
  { art: 'Umkleidekabine', farbe: '#2E6F8E', name: ['Umkleidekabinen', 'Changing cabins', 'Cabines de change'] },
  { art: 'Grillstelle', farbe: '#D9822B', name: ['Grillstellen', 'Barbecue areas', 'Espaces barbecue'] },
  { art: 'Überdachung', farbe: '#8A8A80', name: ['Überdachungen', 'Shelters', 'Abris'] },
  { art: 'Hockey-Bande', farbe: '#7B5EA7', name: ['Hockey-Banden', 'Hockey boards', 'Bandes de hockey'] },
  { art: 'Pumptrack', farbe: '#2C3530', name: ['Pumptracks', 'Pump tracks', 'Pumptracks'] },
];
const FARBE = Object.fromEntries(ARTEN.map((a) => [a.art, a.farbe]));

const ReferenzKarte: React.FC = () => {
  const t = useT();
  const feld = useRef<HTMLDivElement>(null);
  const ebenen = useRef<Record<string, Leaflet.LayerGroup>>({});
  const karte = useRef<Leaflet.Map>();
  const [anlagen, setAnlagen] = useState<Anlage[]>([]);
  const [zeigen, setZeigen] = useState(false);
  const [an, setAn] = useState<Set<string>>(() => new Set(ARTEN.map((a) => a.art)));
  const name = (art: string) => {
    const a = ARTEN.find((x) => x.art === art);
    return a ? t(a.name[0], a.name[1], a.name[2]) : art;
  };

  // Leaflet braucht window: erst im Browser laden, nicht beim Vorrendern.
  // Kartenbilder kommen vom BKG: erst nach Klick laden, damit ohne Zustimmung keine Anfrage hinausgeht.
  useEffect(() => {
    if (!zeigen) return;
    let aus = false;
    Promise.all([import('leaflet'), fetch('/referenzen/anlagen.json').then((r) => r.json())]).then(([L, daten]: [typeof Leaflet, Anlage[]]) => {
      if (aus || !feld.current) return;
      const m = L.map(feld.current, { scrollWheelZoom: false, attributionControl: true }).setView([49.5, 9], 5);
      L.tileLayer('https://sgx.geodatenzentrum.de/wmts_topplus_open/tile/1.0.0/web_grau/default/WEBMERCATOR/{z}/{y}/{x}.png', {
        maxZoom: 16,
        attribution: '© BKG (2026) <a href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noopener">dl-de/by-2-0</a>',
      }).addTo(m);
      for (const a of ARTEN) ebenen.current[a.art] = L.layerGroup().addTo(m);
      for (const [ort, art, jahre, la, lo] of daten) {
        const punkt = L.circleMarker([la, lo], { radius: 6, color: '#fff', weight: 2, fillColor: FARBE[art], fillOpacity: 1 });
        const kopf = document.createElement('div');
        kopf.innerHTML = '<b style="font-size:15px"></b><div style="color:#5a5a52;margin-top:2px"></div>';
        (kopf.firstChild as HTMLElement).textContent = ort;
        (kopf.lastChild as HTMLElement).textContent = jahre ? `${name(art)} · ${jahre}` : name(art);
        punkt.bindPopup(kopf);
        ebenen.current[art]?.addLayer(punkt);
      }
      karte.current = m;
    });
    return () => { aus = true; karte.current?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zeigen]);

  useEffect(() => { fetch('/referenzen/anlagen.json').then((r) => r.json()).then(setAnlagen).catch(() => {}); }, []);

  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    for (const [art, ebene] of Object.entries(ebenen.current)) (an.has(art) ? ebene.addTo(m) : ebene.remove());
  }, [an, anlagen]);

  const zahl = (art: string) => anlagen.filter((a) => a[1] === art).length;
  const umschalten = (art: string) => setAn((s) => { const n = new Set(s); n.has(art) ? n.delete(art) : n.add(art); return n; });
  const laender = new Set(anlagen.map((a) => a[5])).size;

  return (
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 pb-16">
      <Plankopf label={t('Karte', 'Map', 'Carte')} klein
        text={t('Jeder Punkt ist ein Ort, an den wir eine Anlage aus Beton-Fertigteilen geliefert haben.', 'Every dot is a place where we have delivered a precast concrete facility.', 'Chaque point est un lieu où nous avons livré une installation en béton préfabriqué.')}>
        {t(<>Unsere <span className="text-brand-orange">Anlagen</span> in Europa</>, <>Our <span className="text-brand-orange">facilities</span> in Europe</>, <>Nos <span className="text-brand-orange">installations</span> en Europe</>)}
      </Plankopf>

      <div className="mt-8 flex flex-wrap gap-x-10 gap-y-4">
        {['Skatepark', 'Umkleidekabine', 'Grillstelle'].map((art) => (
          <div key={art}>
            <div className="font-heading font-extrabold text-4xl text-brand-dark">{anlagen.length ? `${Math.floor(zahl(art) / 10) * 10}+` : '–'}</div>
            <div className="text-sm text-brand-dark/70">{name(art)}</div>
          </div>
        ))}
        <div>
          <div className="font-heading font-extrabold text-4xl text-brand-dark">{anlagen.length ? laender : '–'}</div>
          <div className="text-sm text-brand-dark/70">{t('Länder', 'Countries', 'Pays')}</div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label={t('Anlagen zeigen', 'Show facilities', 'Afficher les installations')}>
        {ARTEN.map((a) => (
          <button key={a.art} type="button" aria-pressed={an.has(a.art)} onClick={() => umschalten(a.art)}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full border border-brand-dark/15 bg-white text-sm font-semibold text-brand-dark transition-opacity ${an.has(a.art) ? '' : 'opacity-40'}`}>
            <span className="w-3 h-3 rounded-full" style={{ background: a.farbe }} aria-hidden="true" />
            {name(a.art)}
          </button>
        ))}
      </div>

      <div ref={feld} className="mt-6 h-[460px] md:h-[620px] rounded-2xl border border-brand-dark/10 overflow-hidden bg-brand-surface z-0 relative"
        aria-label={t('Karte unserer Anlagen', 'Map of our facilities', 'Carte de nos installations')}>
        {!zeigen && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
            <button type="button" onClick={() => setZeigen(true)}
              className="inline-flex items-center gap-2 min-h-[52px] px-7 rounded-lg bg-brand-orange hover:bg-brand-dark text-white font-extrabold uppercase tracking-wider text-sm transition-colors">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">map</span>
              {t('Karte anzeigen', 'Show map', 'Afficher la carte')}
            </button>
            <p className="max-w-md text-sm text-brand-dark/70">{t('Die Karte lädt Kartenbilder vom Bundesamt für Kartographie und Geodäsie (BKG). Dabei wird Ihre IP-Adresse an das BKG übermittelt.', 'The map loads map tiles from the German Federal Agency for Cartography and Geodesy (BKG). Your IP address is sent to the BKG.', "La carte charge des fonds de carte de l'Office fédéral allemand de cartographie et de géodésie (BKG). Votre adresse IP est transmise au BKG.")}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReferenzKarte;
