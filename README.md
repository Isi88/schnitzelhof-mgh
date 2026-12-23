# Schnitzelhof Bad Mergentheim – Webseite

Kompakte, schnelle Seite ohne Baukasten und ohne Tracking. Reines HTML/CSS/JS, die Inhalte stehen in `data/*.json`. Dazu eine kleine Redaktion unter `/admin/` (PHP, keine Datenbank).

## Ordner

| Pfad | Inhalt |
|---|---|
| `index.html` | die Seite (Hero, Karte, Biergarten, Kontakt, Reservierung) |
| `impressum.html`, `datenschutz.html`, `bildnachweise.html` | Rechtliches (Entwurf, gelb markierte Stellen ausfüllen) |
| `data/site.json` | Kontakt, Öffnungszeiten, Hinweis-Leiste, Schnitzel des Monats, Sprüche |
| `data/speisekarte.json`, `data/getraenke.json` | Speisen und Getränke |
| `admin/` | Redaktion (Login, Formulare, Sicherungen) |
| `assets/` | Stile, Skripte, Schriften (lokal), Bilder |
| `sw.js`, `manifest.webmanifest` | App-Funktion (Startbildschirm, teilweise offline) |

## Online stellen

1. Alles aus diesem Ordner auf einen Webspace mit **PHP 8.0+** laden (z. B. per FTP). Ohne PHP läuft die Seite, nur die Redaktion nicht.
2. Der Ordner `data/` und der Ordner `admin/` brauchen **Schreibrechte** für PHP (meist 755 oder 775). `data/_backup/` und `admin/_state.php` legt das Programm selbst an.
3. HTTPS aktivieren (für Login und App-Funktion nötig).
4. `admin/config.php.example` nach `admin/config.php` kopieren und einen eigenen Passwort-Hash eintragen (`admin/config.php` ist aus Sicherheitsgründen nicht im Repo, siehe `.gitignore`).
5. `https://deine-domain/admin/` öffnen und anmelden. **Sofort das Passwort ändern** unter „Passwort & Sicherungen“.
5. Impressum und Datenschutz ausfüllen (gelbe Stellen), Anbieter eintragen.

Zeigt der Server nach dem Hochladen einen Fehler 500, die Datei `.htaccess` testweise umbenennen. Dann liegt es an einer Einstellung des Hosters.

## Täglich ändern

Unter `/admin/`:
- **Aktuelles:** Hinweis-Leiste („Heute geschlossen“), Schnitzel des Monats
- **Speisekarte / Getränke:** Preise, Namen, Beschreibungen, Reihenfolge, neue Gerichte
- **Zeiten & Kontakt:** Öffnungszeiten (steuern auch „Jetzt geöffnet“ und das Reservierungsformular), Telefon, Links, Plätze
- **Sprüche**, **Passwort & Sicherungen** (frühere Stände wiederherstellen)

„Änderungen speichern“ schreibt direkt in `data/*.json`. Der vorherige Stand wird gesichert (die letzten 40 je Bereich).

## Fotos austauschen

Dateien in `assets/img/` ersetzen, Name und Format (WebP) beibehalten:
`hero-schnitzel.webp` (Startseite, eigenes Foto), `raum-1/2.webp`, `garten-1/2/3.webp`.

## Lokal ansehen

```
python -m http.server 8000      # Seite ohne Redaktion
php -S 127.0.0.1:8000           # Seite mit Redaktion (PHP nötig)
```

## Eingebaute Punkte

- Hell/Dunkel automatisch nach Geräteeinstellung, mit Schalter
- Bento-Raster, Karten-Suche über alles, Filter, Schnitzel-Orakel, Galerie
- Barrierearm: Tastatur, Fokus, semantisches HTML, Kontraste, `prefers-reduced-motion`
- Schnell: eigene Schriften, WebP, kein Fremdserver, kein Cookie, kein Tracking
- Installierbar (PWA), Karte funktioniert zuletzt geladen auch offline
- Sicherheit der Redaktion: Passwort-Hash, CSRF-Schutz, Sperre nach 5 Fehlversuchen, serverseitige Prüfung aller Eingaben

## Grenzen

- Reservierung ist eine Anfrage per E-Mail (oder WhatsApp, wenn eine Nummer eingetragen ist). Es gibt keine Tischverwaltung.
- Die Karte wird im Browser aus den JSON-Dateien aufgebaut. Suchmaschinen können das lesen, eine serverseitig erzeugte Karte wäre noch etwas SEO-freundlicher.
- Fotos hochladen geht in der Redaktion nicht, Bilder werden per FTP getauscht.
- Englische Version ist nicht enthalten.
