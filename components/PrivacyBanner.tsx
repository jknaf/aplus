import React, { useState, useEffect } from 'react';
import { Link, useT } from '../i18n';

const CONSENT_KEY = 'a-plus-urban-design-privacy-consent';

// --- SAFE STORAGE HELPER ---
// CRITICAL FIX: iOS Safari in Private Mode throws an error when accessing localStorage.
// This wrapper catches the error and prevents the white screen of death.
const safeStorage = {
    getItem: (key: string): string | null => {
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                return window.localStorage.getItem(key);
            }
        } catch (e) {
            // Storage is blocked/restricted. Return null to fail gracefully.
            return null;
        }
        return null;
    },
    setItem: (key: string, value: string) => {
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                window.localStorage.setItem(key, value);
            }
        } catch (e) {
            // Write failed (likely Private Mode). Ignore silently.
        }
    }
};

const GA_ID = 'G-RZLK1BN72G';

// Lädt gtag.js für Analytics einmal.
const gtagLaden = (id: string) => {
    const w = window as any;
    w.dataLayer = w.dataLayer || [];
    if (w.gtag) return;
    w.gtag = function () { w.dataLayer.push(arguments); };
    w.gtag('js', new Date());
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.appendChild(s);
};

// Jeder Klick auf einen Mail-Link an A+ ist eine Anfrage (Kontakt, Konfigurator, Code-Anfrage, Footer).
const beiMailKlick = (tun: (betreff: string) => void) => {
    document.addEventListener('click', (e) => {
        const a = (e.target as Element | null)?.closest?.('a[href^="mailto:post@aplusurbandesign.com"]') as HTMLAnchorElement | null;
        if (!a) return;
        tun(new URLSearchParams(a.href.split('?')[1] ?? '').get('subject') ?? '');
    }, true);
};

// Google Analytics loads only after the visitor allowed "analytics" in this banner.
const loadAnalytics = () => {
    const w = window as any;
    if (w.__aplusGa) return;
    w.__aplusGa = true;
    gtagLaden(GA_ID);
    w.gtag('config', GA_ID);
    beiMailKlick((betreff) => messen('anfrage_mail', { seite: location.pathname, betreff: betreff.slice(0, 100) }));
};

// Ereignis an Analytics und an den Tag Manager; ohne Zustimmung passiert nichts.
export const messen = (name: string, werte: Record<string, string> = {}) => {
    const w = window as any;
    w.gtag?.('event', name, werte);
    if (w.__aplusGtm) w.dataLayer.push({ event: name, ...werte });
};

// Google Tag Manager der Ads-Agentur: lädt nur, wenn der Besucher "Werbung" erlaubt hat.
const GTM_ID = 'GTM-K85ZS6XF';
const loadAds = () => {
    const w = window as any;
    if (w.__aplusGtm) return;
    w.__aplusGtm = true;
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
    document.head.appendChild(s);
    loadEigeneAds();
};

// Eigenes Ads-Konto von A+ (692-775-3993): direkt im Code, nicht im Tag Manager der Agentur.
// Eigener Datenkanal statt dataLayer, damit der Tag Manager der Agentur die Einträge nicht sieht.
const ADS_ID = 'AW-18642496172';
const ADS_ANFRAGE = 'AW-18642496172/Q-H2CPXdos8dEKzVt7lF';
const ADS_LAYER = 'aplusAdsLayer';
const loadEigeneAds = () => {
    const w = window as any;
    if (w.__aplusAds) return;
    w.__aplusAds = true;
    w[ADS_LAYER] = w[ADS_LAYER] || [];
    const ads = function (..._: unknown[]) { w[ADS_LAYER].push(arguments); };
    ads('js', new Date());
    ads('config', ADS_ID);
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${ADS_ID}&l=${ADS_LAYER}`;
    document.head.appendChild(s);
    beiMailKlick(() => ads('event', 'conversion', { send_to: ADS_ANFRAGE }));
};

const PrivacyBanner: React.FC = () => {
    const t = useT();
    const [isVisible, setIsVisible] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    
    const [preferences, setPreferences] = useState({
        necessary: true,
        analytics: false,
        marketing: false
    });

    useEffect(() => {
        // Check consent after mount to ensure UI doesn't block LCP
        const timer = setTimeout(() => {
            const consent = safeStorage.getItem(CONSENT_KEY);
            if (!consent) {
                setIsVisible(true);
            } else {
                try {
                    const c = JSON.parse(consent);
                    if (c.analytics) loadAnalytics();
                    if (c.marketing) loadAds();
                } catch (e) { /* broken entry: no analytics */ }
            }
        }, 1000);

        const showSettingsHandler = () => {
            setIsVisible(true);
            setIsModalOpen(true);
        };
        
        window.addEventListener('showPrivacySettings', showSettingsHandler);

        return () => {
            window.removeEventListener('showPrivacySettings', showSettingsHandler);
            clearTimeout(timer);
        };
    }, []);

    const saveConsent = (settings: typeof preferences) => {
        const consent = { ...settings, timestamp: new Date().toISOString() };
        safeStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
        if (settings.analytics) loadAnalytics();
        if (settings.marketing) loadAds();

        setIsVisible(false);
        setIsModalOpen(false);
    };

    const handleAcceptAll = () => {
        saveConsent({ necessary: true, analytics: true, marketing: true });
    };

    const handleDeclineAll = () => {
        saveConsent({ necessary: true, analytics: false, marketing: false });
    };

    const handleSavePreferences = () => {
        saveConsent(preferences);
    };
    
    const togglePreference = (key: 'analytics' | 'marketing') => {
        setPreferences(prev => ({...prev, [key]: !prev[key]}));
    }

    if (!isVisible) {
        return null;
    }

    return (
        <>
            {/* Banner */}
            <div role="region" aria-label={t('Datenschutzeinstellungen', 'Privacy settings', 'Paramètres de confidentialité')} className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-xl border-t border-brand-dark/10 z-[100] animate-[fade-in-up_0.5s_ease-out] shadow-[0_-10px_40px_rgba(0,0,0,0.1)]">
                <div className="container mx-auto p-4 md:p-6 flex flex-col xl:flex-row items-center justify-between gap-4 md:gap-6">
                    <div className="text-center xl:text-left w-full xl:w-auto">
                        <h3 className="text-sm md:text-lg font-bold text-brand-dark uppercase tracking-wider mb-2">{t('Datenschutzeinstellungen', 'Privacy settings', 'Paramètres de confidentialité')}</h3>
                        <p className="text-xs md:text-sm text-brand-muted leading-relaxed max-w-3xl">
                            {t('Wir nutzen Cookies und ähnliche Technologien, um unsere Website für Sie zu optimieren und Ihnen ein bestmögliches Nutzungserlebnis zu bieten.', 'We use cookies and similar technologies to improve our website and make it work as well as possible for you.', 'Nous utilisons des cookies et des technologies similaires pour améliorer notre site et vous offrir la meilleure expérience possible.')}
                            <br className="md:hidden" />
                            <Link to="/impressum" className="text-brand-orange hover:text-white underline mx-1">{t('Impressum', 'Legal notice', 'Mentions légales')}</Link> 
                            &bull;
                            <Link to="/datenschutz" className="text-brand-orange hover:text-white underline ml-1">{t('Datenschutz', 'Privacy', 'Confidentialité')}</Link>
                        </p>
                    </div>
                    {/* Buttons: Grid on mobile, Flex on desktop for better spacing */}
                    <div className="w-full xl:w-auto grid grid-cols-1 sm:grid-cols-3 xl:flex gap-3">
                         <button onClick={() => setIsModalOpen(true)} className="px-4 py-3 text-xs font-bold border border-brand-dark/20 hover:bg-brand-surface rounded bg-transparent transition-colors text-brand-muted uppercase tracking-widest whitespace-nowrap">
                            {t('Dateneinstellungen', 'Data settings', 'Paramètres des données')}
                        </button>
                        <button onClick={handleDeclineAll} className="px-4 py-3 text-xs font-bold border border-brand-dark/20 hover:bg-brand-surface rounded bg-transparent transition-colors text-brand-dark uppercase tracking-widest whitespace-nowrap">
                            {t('Alles ablehnen', 'Reject all', 'Tout refuser')}
                        </button>
                        <button onClick={handleAcceptAll} className="px-6 py-3 text-xs font-bold bg-brand-orange text-black rounded hover:bg-white transition-colors shadow-lg shadow-brand-orange/20 uppercase tracking-widest whitespace-nowrap">
                            {t('Alles akzeptieren', 'Accept all', 'Tout accepter')}
                        </button>
                    </div>
                </div>
            </div>

            {/* Modal */}
            {isModalOpen && (
                 <div className="fixed inset-0 bg-black/90 backdrop-blur-sm flex items-end md:items-center justify-center z-[110] animate-[fade-in-up_0.2s_ease-out] md:animate-none">
                    <div className="bg-white w-full md:rounded-xl shadow-2xl md:max-w-lg md:m-4 border-t md:border border-brand-dark/10 max-h-[90vh] flex flex-col">
                        <div className="p-6 border-b border-brand-dark/10">
                            <h2 className="text-xl font-bold text-brand-dark font-heading uppercase tracking-wide">{t('Privatsphäre', 'Privacy', 'Confidentialité')}</h2>
                            <p className="text-sm text-brand-muted mt-1">{t('Entscheiden Sie selbst, welche Daten wir nutzen dürfen.', 'You decide which data we may use.', 'Vous décidez des données que nous pouvons utiliser.')}</p>
                        </div>
                        
                        <div className="p-6 space-y-4 overflow-y-auto custom-scrollbar flex-grow">
                            <div className="flex justify-between items-center p-4 rounded-lg bg-brand-surface/60 border border-brand-dark/5">
                                <div>
                                    <h3 className="font-bold text-brand-dark text-sm uppercase tracking-wider">{t('Technisch notwendig', 'Strictly necessary', 'Strictement nécessaires')}</h3>
                                    <p className="text-xs text-brand-muted mt-1">{t('Essenziell für die Funktion der Website.', 'Required for the website to work.', 'Indispensables au fonctionnement du site.')}</p>
                                </div>
                                {/* always on: same switch look as the others, but locked */}
                                <span role="switch" aria-checked="true" aria-disabled="true" className="relative inline-block w-9 ml-2 align-middle select-none opacity-60 cursor-not-allowed">
                                    <span className="block overflow-hidden h-5 rounded-full bg-brand-orange/50"></span>
                                    <span className="absolute block w-5 h-5 rounded-full border-2 border-gray-900 top-0 right-0 bg-brand-orange"></span>
                                </span>
                            </div>
                            
                            <div className="flex justify-between items-center p-4 rounded-lg bg-brand-surface/40 border border-brand-dark/5 hover:border-brand-dark/20 transition-colors">
                                 <div>
                                    <h3 className="font-bold text-brand-dark text-sm uppercase tracking-wider">{t('Statistik', 'Statistics', 'Statistiques')}</h3>
                                    <p className="text-xs text-brand-muted mt-1">{t('Anonyme Nutzungsdaten zur Verbesserung.', 'Anonymous usage data to help us improve.', "Données d'usage anonymes pour nous aider à nous améliorer.")}</p>
                                </div>
                                 <button
                                    type="button"
                                    role="switch"
                                    aria-checked={preferences.analytics}
                                    onClick={() => togglePreference('analytics')}
                                    className="relative inline-block w-9 ml-2 align-middle select-none focus:outline-none"
                                >
                                    <span className={`block overflow-hidden h-5 rounded-full transition-colors duration-300 ${preferences.analytics ? 'bg-brand-orange/50' : 'bg-gray-700'}`}></span>
                                    <span className={`${preferences.analytics ? 'right-0 bg-brand-orange' : 'right-4 bg-gray-400'} pointer-events-none absolute block w-5 h-5 rounded-full border-2 border-gray-900 top-0 transform transition-all duration-200 ease-in`}></span>
                                </button>
                            </div>

                            <div className="flex justify-between items-center p-4 rounded-lg bg-brand-surface/40 border border-brand-dark/5 hover:border-brand-dark/20 transition-colors">
                                 <div>
                                    <h3 className="font-bold text-brand-dark text-sm uppercase tracking-wider">{t('Werbung', 'Advertising', 'Publicité')}</h3>
                                    <p className="text-xs text-brand-muted mt-1">{t('Erfolg unserer Google-Anzeigen messen (Google Tag Manager, Google Ads).', 'Measure the success of our Google ads (Google Tag Manager, Google Ads).', 'Mesurer le succès de nos annonces Google (Google Tag Manager, Google Ads).')}</p>
                                </div>
                                 <button
                                    type="button"
                                    role="switch"
                                    aria-checked={preferences.marketing}
                                    onClick={() => togglePreference('marketing')}
                                    className="relative inline-block w-9 ml-2 align-middle select-none focus:outline-none"
                                >
                                    <span className={`block overflow-hidden h-5 rounded-full transition-colors duration-300 ${preferences.marketing ? 'bg-brand-orange/50' : 'bg-gray-700'}`}></span>
                                    <span className={`${preferences.marketing ? 'right-0 bg-brand-orange' : 'right-4 bg-gray-400'} pointer-events-none absolute block w-5 h-5 rounded-full border-2 border-gray-900 top-0 transform transition-all duration-200 ease-in`}></span>
                                </button>
                            </div>
                        </div>

                        <div className="p-4 bg-brand-surface/40 border-t border-brand-dark/10 flex flex-col sm:flex-row justify-end gap-3 rounded-b-xl">
                            <button onClick={handleDeclineAll} className="px-4 py-3 sm:py-2 text-xs font-bold border border-brand-dark/10 hover:bg-brand-surface rounded transition-colors text-brand-muted uppercase tracking-widest w-full sm:w-auto">
                                {t('Ablehnen', 'Reject', 'Refuser')}
                            </button>
                            <button onClick={handleSavePreferences} className="px-6 py-3 sm:py-2 text-xs font-bold bg-brand-orange text-black rounded hover:bg-brand-dark hover:text-white transition-colors uppercase tracking-widest w-full sm:w-auto">
                                {t('Speichern', 'Save', 'Enregistrer')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default PrivacyBanner;