import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// Besuche über Google-Anzeigen ohne Cookies zählen: nur das Kennzeichen aus der Adresse, im Browser wird nichts gespeichert
const gclid = new URLSearchParams(location.search).get('gclid');
if (gclid) navigator.sendBeacon?.('/api/werbeklick', gclid);

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);