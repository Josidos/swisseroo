// Prüfskript für swisseroo.ch: startet einen lokalen statischen Server
// (python3 -m http.server) und prüft alle Seiten in drei Breiten.
// Aufruf: node .github/pruefung/pruefen.mjs   (aus dem Repository-Stamm)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'node:net';

const WURZEL = resolve(process.cwd());
// Freien Port suchen, damit kein fremder Server auf einem festen Port stört.
const freierPort = () => new Promise((ok, nein) => {
  const t = createServer();
  t.once('error', nein);
  t.listen(0, '127.0.0.1', () => { const p = t.address().port; t.close(() => ok(p)); });
});
const PORT = Number(process.env.PRUEF_PORT) || await freierPort();
const BASIS = `http://127.0.0.1:${PORT}`;
const BREITEN = [320, 375, 768, 1280];
const EIGENE_HOSTS = new Set(['swisseroo.ch', 'www.swisseroo.ch', `127.0.0.1:${PORT}`]);

// Deutsche Seiten; die Fassung in /fr/ wird danach automatisch ergänzt.
const DE = ['/', '/bbc-immo/', '/branding/',
  ...['makler', 'projekt', 'inserat', 'firma', 'uhren', 'kueche', 'auto'].map(n => `/muster/${n}/`)];

// Französische Fassung suchen: <pfad>fr/ oder /fr<pfad> (je nachdem, was im Repo liegt).
function frVon(p) {
  if (p === '/') return '/fr/';
  const kandidaten = [p + 'fr/', '/fr' + p];
  return kandidaten.find(k => existsSync(resolve(WURZEL, '.' + k, 'index.html')));
}
const SEITEN = [];
const fehlendeFr = [];
for (const p of DE) {
  SEITEN.push(p);
  const fr = frVon(p);
  if (fr) SEITEN.push(fr); else fehlendeFr.push(p);
}

const zeilen = [];            // Tabellenzeilen für die Zusammenfassung
const probleme = [];          // alle Fehler, einzeln
const linkCache = new Map();  // Ziel-URL -> Statuscode

function melde(seite, breite, text) { probleme.push({ seite, breite, text }); }

// Server starten und warten, bis er antwortet.
const PYTHON = process.platform === 'win32' ? 'python' : 'python3';
let server;
function starteServer() {
  server = spawn(PYTHON, ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'],
    { cwd: WURZEL, stdio: 'ignore' });
}
starteServer();
// Antwortet der Server nicht mehr, neu starten (der einfache Server stirbt gelegentlich).
async function serverLebt() {
  try { await fetch(BASIS + '/', { signal: AbortSignal.timeout(3000) }); return; } catch { /* tot */ }
  try { server.kill(); } catch { /* egal */ }
  starteServer();
  await warteAufServer();
}
async function warteAufServer() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASIS + '/'); if (r.status) return; } catch { /* noch nicht bereit */ }
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('Lokaler Server startet nicht');
}

// Zugehörige URL (gleiche Domain) zu lokaler URL umbauen; null = fremd/ignorieren.
function lokal(roh, seitenUrl) {
  if (!roh) return null;
  roh = roh.trim();
  if (/^(mailto:|tel:|javascript:|data:|blob:|#|sms:|whatsapp:)/i.test(roh)) return null;
  let u;
  try { u = new URL(roh, seitenUrl); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  if (!EIGENE_HOSTS.has(u.host)) return null;
  return BASIS + u.pathname + u.search;   // Hash weglassen
}

async function pruefeZiel(url) {
  if (linkCache.has(url)) return linkCache.get(url);
  let status = 0;
  for (let versuch = 0; versuch < 2 && status !== 200; versuch++) {
    try { status = (await fetch(url, { redirect: 'follow' })).status; } catch { status = 0; }
  }
  if (status === 200) linkCache.set(url, status);   // nur Erfolge merken
  return status;
}

const VORUEBERGEHEND = /ERR_CONNECTION|ERR_EMPTY_RESPONSE|Timeout|Laden fehlgeschlagen|crashed/;

// Prüft eine Seite; bei Verbindungsproblemen des einfachen Servers einmal wiederholen.
async function pruefeSeite(browser, pfad, breite) {
  for (let versuch = 1; ; versuch++) {
    const vorher = probleme.length;
    await serverLebt();
    let n;
    try { n = await pruefeSeiteEinmal(browser, pfad, breite); }
    catch (e) { melde(pfad, breite, 'Laden fehlgeschlagen: ' + e.message.split('\n')[0]); n = 1; }
    const neu = probleme.slice(vorher);
    if (versuch < 3 && neu.some(p => VORUEBERGEHEND.test(p.text))) {
      probleme.length = vorher;   // erster Versuch verwerfen
      continue;
    }
    return n;
  }
}

async function pruefeSeiteEinmal(browser, pfad, breite) {
  const kontext = await browser.newContext({ viewport: { width: breite, height: 800 } });
  // Intro überspringen
  await kontext.addInitScript(() => { try { sessionStorage.setItem('intro-gesehen', '1'); } catch {} });
  const seite = await kontext.newPage();
  const konsole = [];
  seite.on('console', m => { if (m.type() === 'error') konsole.push(m.text()); });
  seite.on('pageerror', e => konsole.push('Skriptfehler: ' + e.message));
  const antwort = await seite.goto(BASIS + pfad, { waitUntil: 'load', timeout: 45000 }).catch(e => { melde(pfad, breite, 'Laden fehlgeschlagen: ' + e.message); return null; });
  await seite.waitForTimeout(800); // kurz warten, damit Skripte laufen und Konsolenfehler auftauchen
  let fehler = 0;
  const f = t => { melde(pfad, breite, t); fehler++; };

  if (antwort) {
    if (antwort.status() !== 200) f(`HTTP ${antwort.status()}`);

    // Kein waagrechtes Scrollen
    const breiten = await seite.evaluate(() => ({ s: document.documentElement.scrollWidth, b: document.body.scrollWidth, f: window.innerWidth }));
    if (Math.max(breiten.s, breiten.b) > breiten.f + 1) f(`Waagrechtes Scrollen (Inhalt ${Math.max(breiten.s, breiten.b)} px > Fenster ${breiten.f} px)`);

    // Knöpfe einzeilig: Höhe darf höchstens 1,6 Zeilen betragen.
    const knoepfe = await seite.evaluate(() => {
      const sel = '.knopf, .knopf-hinein, button, [role="button"], a[class*="btn"], a[class*="knopf"]';
      const out = [];
      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') continue;
        const text = (el.textContent || '').trim().replace(/\s+/g, ' ');
        // Nur kurze Beschriftungen gelten als Knopf; Karten mit viel Inhalt sind keine.
        if (!text || text.length > 40) continue;
        // Zeilen zählen: Textrechtecke mit deutlich verschiedener Oberkante.
        const bereich = document.createRange();
        bereich.selectNodeContents(el);
        const oben = [];
        for (const rc of bereich.getClientRects()) {
          if (rc.width < 1 || rc.height < 1) continue;
          if (!oben.some(o => Math.abs(o - rc.top) < rc.height * 0.6)) oben.push(rc.top);
        }
        if (oben.length > 1) out.push(text);
      }
      return out;
    });
    for (const t of knoepfe) f(`Knopf mehrzeilig: «${t}»`);

    // Meta-Angaben für Vorschau beim Teilen
    const meta = await seite.evaluate(() => {
      const g = n => (document.querySelector(`meta[property="${n}"]`)?.content || '').trim();
      return { t: g('og:title'), d: g('og:description'), i: g('og:image') };
    });
    if (!meta.t) f('og:title fehlt');
    if (!meta.d) f('og:description fehlt');
    if (!meta.i) f('og:image fehlt');
    else {
      const u = lokal(meta.i, BASIS + pfad);
      if (u && (await pruefeZiel(u)) !== 200) f(`og:image nicht erreichbar: ${meta.i}`);
    }

    // Links und Bilder (gleiche Domain)
    const rohe = await seite.evaluate(() => {
      const l = [];
      document.querySelectorAll('a[href], link[href]').forEach(e => l.push(e.getAttribute('href')));
      document.querySelectorAll('[src]').forEach(e => l.push(e.getAttribute('src')));
      document.querySelectorAll('video[poster]').forEach(e => l.push(e.getAttribute('poster')));
      document.querySelectorAll('[srcset]').forEach(e => {
        e.getAttribute('srcset').split(',').forEach(teil => { const u = teil.trim().split(/\s+/)[0]; if (u) l.push(u); });
      });
      return l;
    });
    const ziele = new Set();
    for (const r of rohe) { const u = lokal(r, BASIS + pfad); if (u) ziele.add(u); }
    for (const u of ziele) {
      const s = await pruefeZiel(u);
      if (s !== 200) f(`Ziel nicht erreichbar (${s || 'keine Antwort'}): ${u.replace(BASIS, '')}`);
    }
  }

  // Konsolenfehler (Duplikate zusammenfassen)
  for (const t of [...new Set(konsole)]) f('Konsolenfehler: ' + t.slice(0, 200));

  await kontext.close();
  return fehler;
}

let exitCode = 0;
try {
  await warteAufServer();
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
  for (const pfad of SEITEN) {
    const zelle = [];
    for (const b of BREITEN) {
      const n = await pruefeSeite(browser, pfad, b);
      zelle.push(n === 0 ? 'ok' : `${n} Fehler`);
    }
    zeilen.push(`| \`${pfad}\` | ${zelle.join(' | ')} |`);
    console.log(pfad.padEnd(28), zelle.join('  '));
  }
  await browser.close();
} catch (e) {
  melde('(Lauf)', '-', 'Abbruch: ' + e.message);
} finally {
  server.kill();
}

// Zusammenfassung ausgeben (GitHub-Job-Summary, sonst Konsole)
let md = '## Seitenprüfung swisseroo.ch\n\n';
md += `Ergebnis: **${probleme.length === 0 ? 'bestanden' : probleme.length + ' Fehler'}** · ${SEITEN.length} Seiten · Breiten ${BREITEN.join(', ')} px · ${linkCache.size} Links und Bilder geprüft\n\n`;
md += `| Seite | ${BREITEN.join(' px | ')} px |\n|---|${BREITEN.map(() => '---').join('|')}|\n${zeilen.join('\n')}\n`;
if (fehlendeFr.length) md += `\nHinweis: keine französische Fassung gefunden für ${fehlendeFr.map(p => '`' + p + '`').join(', ')}.\n`;
if (probleme.length) {
  md += '\n### Fehler\n\n';
  for (const p of probleme) md += `- \`${p.seite}\` (${p.breite} px): ${p.text}\n`;
  exitCode = 1;
}
console.log('\n' + md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
process.exit(exitCode);


