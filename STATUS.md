# Goofy Kitchen – Entwicklungsstand

## Starten
```
npm install
npm run dev        # Entwicklung: http://localhost:5173 (Server + Client in einem Prozess)
npm run build      # Produktions-Build nach dist/
npm start          # Produktion (liefert dist/ aus)
npm test           # Simulationstests
npm run typecheck
```
Optionale Umgebungsvariablen: `PORT`, `DATABASE_URL` (PostgreSQL – sonst lokale Datei `data/goofy-db.json`),
`GOOGLE_CLIENT_ID` (aktiviert den Google-Login; ohne sie ist der Button deaktiviert und sagt das).

## Fertig und im Browser getestet
- **Charaktere**: einfache, lustige Chibi-Köche (großer Kopf, kleiner Körper). Editor mit 6 Bereichen:
  39 Hüte (+ Hutfarbe), 12 Frisuren (+ Haarfarbe), 12 Augen, Augenfarbe, 9 Münder, 6 Augenbrauen, 5 Nasen,
  Wangen, 5 Körperformen, Größe, Hautfarbe (+ freie Farbe), Handschuhe, Schuhfarbe, 13 Outfits mit Farbe und
  5 Mustern, Gesichts-Extras, Halsschmuck, Rücken-Extras. Jede Option mit echtem 3D-Vorschaubild,
  Live-Vorschau, Zufall, Zurücksetzen, Kaufen direkt im Editor. Gesperrte Teile können anprobiert,
  aber erst nach dem Kauf gespeichert werden (Server prüft das ebenfalls).
- **Haare unter Hüten**: Neue Einstellung „Haare unter dem Hut“ (Tab Hüte und Tab Haare):
  *Eingesteckt* (Standard – nur Koteletten/Nacken, Pony bei Zylinder & Co., Zöpfe/Pferdeschwanz/lange Haare
  hängen unten raus, nichts sticht durch den Hut), *Schaut raus* (alte Frisur komplett, Hut sitzt obendrauf),
  *Versteckt* (keine Haare). Haarreifen/Ohren/Heiligenschein lassen die Frisur immer frei. Wird vom Server geprüft.
- **Restaurant-Gebäude** (`client/src/three/restaurant.ts`): Die Küche steht jetzt in einem echten Restaurant –
  Gastraum vorne (Tische mit Karo-Decken, Stühle, Hängelampen, Teppich mit Bühne), Gästeraum hinter der
  Durchreiche, geschlossene Wände mit Fenstern und Vorhängen, Eingang mit Markise und Namensschild, Blumenkästen,
  draußen Gehweg, Wiese, Bäume, Büsche, Laternen, Bänke (Hafen: Steg + Wasser). Gekaufte Deko steht im Gastraum.
  In der **Lobby sieht jeder das Restaurant des Hosts** (Name, Einrichtung, Deko kommen vom Server mit).
  Restaurant-Bildschirm zeigt den Gastraum mit eigener Kamera.
- **UI im Küchen-Look**: Rezeptkarten (liniertes Papier, Karo-Klebeband), Kreidetafel-Titel im Holzrahmen,
  Emaille-Knöpfe mit Geschirrtuch-Naht, Teller als Icons, Bestellzettel an einer Schiene im Spiel,
  warme Küchenfarben (Espresso, Tomate, Senf, Basilikum, Aubergine, Blaubeere) statt Lila.
- **Editor in der Lobby**: „Koch bearbeiten“ öffnet den Editor über der Lobby; nach dem Speichern sehen alle
  Mitspieler den neuen Look sofort (über `lobby:update`).
- Login (Gast, E-Mail/Passwort, Gast → Konto verknüpfen behält den Fortschritt), Hauptmenü mit lebender
  3D-Küche, Story (12 Level, Sterne, Freischaltungen), Spaß-Modus, Online-Lobby (Code, QR, Chat, Bereit,
  Host-Einstellungen, Kick), echtes Online-Spiel (getestet mit zweitem Client), Restaurant (Name, Ausbau,
  Deko-Plätze, Themes), Freunde (Suche, Anfrage, Annehmen, Blockieren, Melden), Profil + Erfolge,
  Einstellungen (wirken sofort und bleiben gespeichert), Pause, Ergebnisse mit Server-Belohnungen.
- Steuerung (alles frei belegbar, auch Maustasten): WASD laufen, Maus = Blickrichtung,
  **Linksklick / F / E = Holen/Ablegen**, **R / Strg = Aktion**, **Rechtsklick / Q = Werfen** (antippen = kurz,
  halten = weiter, mit Flugbahn-Vorschau), **G = Fallen lassen**, Shift = Sprint. Touch: Joystick, Knöpfe, Gesten.
- **Minispiele mit Nah-Kamera**: Schneiden (Maus/Finger hoch-runter, die Zutat schrumpft sichtbar, daneben
  wächst ein Häufchen Stücke), Rühren (Kreise; blaue Hitze-Leiste unten und am Topf – volle Leiste kocht bis
  ~2× schneller und verhindert Anbrennen), **Abwaschen** (Schwamm über die Flecken rubbeln, jeder Fleck braucht
  ein paar Durchgänge, Teller für Teller).
- **Geschirr-Kreislauf**: Gäste, die gegessen haben, bringen ihren Teller zur Rückgabe; dort holen, zur Spüle,
  schrubben, saubere Teller landen wieder im Stapel.
- **Bewertung**: Jedes Gericht 1–3 Sterne (Abzug: vom Boden, verkocht, zu langsam). Man kann **immer abgeben** –
  falsches Essen gibt 1 Stern und wenig Punkte. Gäste reagieren (🤮 / 🙂 / 😋 / 😠).
  **Über jedem Gast steht, was er bestellt hat** (mit Geduld-Leiste); die Wand über den Gästen ist jetzt niedrig.
- **Mehrspieler = jeder hat seine eigene Station**: Die Küchen sind durch eine Durchreiche-Theke getrennt,
  die Zutaten-Kisten sind auf die Stationen verteilt – man muss sich Sachen über die Theke reichen oder werfen.
  Mit zwei echten Clients über den Server getestet (getrennte Stationen, Weitergeben auf die Theke).
- **Tutorial**: startet beim ersten Level automatisch (und jederzeit über „Tutorial“ im Story-Menü):
  8 Schritte mit Pfeilen über den Stationen, Tasten-/Maus-/Touch-Symbolen und Text, schaltet von selbst weiter.
  Die Zeit und die Geduld der Gäste stehen währenddessen still.
- **Ergebnis-Bildschirm** neu: Banner, hochzählende Punkte, bunte Kacheln, Gäste-Bewertung mit Smiley –
  ohne kleine graue Texte.
- **Handy**: neues Hauptmenü (Leiste unten, Hoch- und Querformat), neue Lobby (Koch auf der Bühne,
  Spielerkarten, Start-Leiste), runde Bestellzettel mit Zeit-Ring im Spiel, schärferes Bild (Kantenglättung,
  höhere Auflösung) und automatische Auflösungsanpassung, wenn es ruckelt.
  Im Spiel füllt die Küche den Bildschirm (kein Gras-Rand), die Kamera folgt dem Koch bis zur Wand.
  Touch-Knöpfe neu (Hand-Symbol zum Greifen, „Ablegen“, wenn man etwas trägt).
- **Profil / Spielerkarte**: Bio, Titel (über Level oder Erfolge freigeschaltet), Spielstil, Lieblingsposten,
  Abzeichen, Kartenfarbe. Übersicht mit Trefferquote, Bestwert, Gerichten pro Runde, Sternen und Detail-Werten.
  Privatsphäre: Online-Status, Statistiken, Freundschaftsanfragen und Einladungen einzeln abschaltbar
  (wird auf dem Server durchgesetzt). Karten anderer Spieler per Klick in Freundesliste, Suche und Lobby.
- **Story-Sticker**: transparentes PNG (1080×1080) mit Runden- oder Profilwerten in 3 Stilen, hell/dunkel;
  „Teilen“ öffnet auf dem Handy das Teilen-Menü (z. B. Instagram-Story), sonst wird es gespeichert.
- **Hauptmenü**: Restaurant-Karte mit „Upgrade bereit!“, Zahnrad oben rechts für die Einstellungen.
- Größerer, detaillierter Feuerlöscher (Schlauch, Manometer, Etikett).

## Hinweise
- Musik und Soundeffekte werden im Browser erzeugt (Web Audio) – keine fremden Audiodateien.
- Hüte: Es wurde nach frei nutzbaren (CC0) Hut-Modellen gesucht. Bei Kenney, Quaternius und Poly Pizza gab es
  keine passenden Hut-Pakete; auf OpenGameArt gibt es CC0-Hüte im Blender-Format
  (z. B. https://opengameart.org/content/hats). Heruntergeladen wurde nichts – alle 39 Hüte sind eigene,
  im Code gebaute 3D-Modelle im Stil der Köche.
- Capacitor: Client ist ein statischer Build (`dist/`), Safe-Area und Touch sind berücksichtigt.

## Noch nicht erledigt
- Google-Login braucht eine eigene `GOOGLE_CLIENT_ID` (Google Cloud Console).
- Capacitor-Projekt (`npx cap init/add android/ios`) ist nicht angelegt.
- Ein komplettes 3-Minuten-Online-Spiel bis zum Ergebnis wurde nicht durchgespielt (Start, Bewegung,
  Synchronisation, Weitergeben und Verlassen schon).
- Auf einem echten Handy wurde nicht getestet – nur in der Handy-Ansicht des Browsers (Hoch- und Querformat).
- Gäste, die ihren Teller zurückbringen, laufen außen an der Küche entlang; je nach Kamera sind sie am
  unteren Bildrand nicht immer zu sehen.
