# Goofy Kitchen Beta online stellen (kostenlos)

Das Spiel läuft auf **Render** (kostenloser Webserver) mit einer **Neon**-Datenbank (kostenlose
Postgres-Datenbank). Der Code liegt dafür in einem privaten **GitHub**-Repository.

| Dienst | Wofür | Kosten |
|---|---|---|
| GitHub | speichert den Code, Render holt ihn von dort | kostenlos |
| Neon | speichert Konten, Fortschritt und Freunde | kostenlos (1 GB pro Projekt) |
| Render | lässt Spiel und Server laufen, gibt den Link | kostenlos (Free-Plan) |

Keine Kreditkarte nötig, solange die Gratis-Pläne gewählt werden.

## 1. GitHub
1. Konto auf github.com anlegen (falls noch keins da ist).
2. Neues Repository: Name `goofy-kitchen-beta`, **Private**, ohne README.
3. Den Code hochladen (Git: `git push`, siehe unten).

## 2. Neon (Datenbank)
1. Auf neon.com mit dem GitHub-Konto anmelden.
2. Neues Projekt `goofy-kitchen`, Region **Europe (Frankfurt)**.
3. Unter „Connect“ den **Connection String** kopieren (beginnt mit `postgresql://…`, endet mit `sslmode=require`).

## 3. Render (Server + Link)
1. Auf render.com mit dem GitHub-Konto anmelden und Zugriff auf `goofy-kitchen-beta` erlauben.
2. **New → Blueprint** → Repository `goofy-kitchen-beta` wählen. Render liest `render.yaml`.
3. Bei `DATABASE_URL` den Neon-Connection-String einfügen. `GOOGLE_CLIENT_ID` leer lassen.
4. **Apply** → nach ein paar Minuten ist das Spiel unter
   `https://goofy-kitchen-beta.onrender.com` erreichbar (oder einem ähnlichen Namen, den Render anzeigt).

Jeder neue `git push` aktualisiert das Spiel automatisch.

## Als App auf dem Desktop
Link in Chrome oder Edge öffnen → im Hauptmenü auf **„Als App installieren“** klicken (oder das
Installieren-Symbol in der Adressleiste). Danach startet Goofy Kitchen wie ein normales Programm aus dem
Startmenü bzw. vom Desktop, im Vollbild.

## Gut zu wissen (Gratis-Plan)
- Nach 15 Minuten ohne Spieler schläft der Server ein. Der erste Aufruf danach dauert ca. 1 Minute.
- 750 Server-Stunden pro Monat sind frei – das reicht für einen dauerhaft laufenden Dienst.
- Ohne `DATABASE_URL` gehen bei jedem Neustart alle Konten verloren (Render löscht lokale Dateien).
- Google-Login braucht eine eigene `GOOGLE_CLIENT_ID` aus der Google Cloud Console (optional).
- Prüfen, ob der Server läuft: `https://<dein-link>/healthz` zeigt `{"ok":true,"db":"postgres"}`.
