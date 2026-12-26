# Installationsanleitung

DKL Homelab besteht aus einem React-Frontend, einem Node.js-Backend und einer
MariaDB-Datenbank. Das Backend kann dauerhaft mit PM2 betrieben werden.

## 1. Verzeichnisstruktur

```text
dkl-homelab/
├── apps/
│   ├── backend/
│   │   ├── src/
│   │   │   ├── config/
│   │   │   │   └── env.ts           # Lädt und prüft die .env
│   │   │   ├── db/
│   │   │   │   ├── database.ts      # MariaDB-Verbindung und Migration
│   │   │   │   └── schema.ts        # Tabellen und Spaltendefinitionen
│   │   │   ├── middleware/           # Anmeldung und Berechtigungen
│   │   │   ├── routes/               # API-Endpunkte
│   │   │   ├── services/             # Sicherheit und Verschlüsselung
│   │   │   └── server.ts             # Startpunkt des Backends
│   │   ├── dist/                      # Erzeugter Backend-Build
│   │   ├── package.json
│   │   └── tsconfig.json
│   └── frontend/
│       ├── src/
│       │   ├── components/            # Wiederverwendbare UI-Komponenten
│       │   ├── pages/                 # Seiten der Anwendung
│       │   ├── services/              # Verbindung zur Backend-API
│       │   ├── App.tsx
│       │   └── main.tsx
│       ├── dist/                       # Erzeugter Frontend-Build für Nginx
│       ├── index.html
│       ├── package.json
│       ├── tsconfig.json
│       └── vite.config.ts
├── deploy/
│   └── nginx/
│       └── dkl-homelab.conf.example  # Nginx-Konfigurationsvorlage
├── .env                               # Lokale Zugangsdaten, nicht in Git
├── .env.example                       # Vorlage für die .env
├── ecosystem.config.cjs               # PM2-Prozesskonfiguration
├── homelab.sh                         # Build und PM2-Neustart
├── INSTALLATION.md                    # Diese Installationsanleitung
├── package.json                       # Workspaces und Hauptbefehle
└── README.md                          # Projektübersicht
```

Die Ordner `apps/backend/dist` und `apps/frontend/dist` existieren erst nach
einem erfolgreichen Produktions-Build. Die Datei `.env` wird aus
`.env.example` erstellt und enthält die tatsächlichen Zugangsdaten.

## 2. Voraussetzungen

- Node.js 22 oder neuer, empfohlen ist die aktuelle LTS-Version
- npm, im Node.js-Installer enthalten
- MariaDB 10.6 oder neuer
- Git, falls das Projekt aus einem Repository geklont wird

Versionen prüfen:

```bash
node --version
npm --version
mariadb --version
```

## 3. MariaDB vorbereiten

Das Backend erstellt beim Start die konfigurierte Datenbank automatisch, falls
sie noch nicht existiert. Der MariaDB-Benutzer benötigt dafür mindestens die
Berechtigungen `CREATE`, `ALTER`, `SELECT`, `INSERT` und `UPDATE`.

Als MariaDB-Administrator anmelden:

```bash
mariadb -u root -p
```

Danach einen Benutzer anlegen. Passwort und Host müssen zur späteren `.env`
passen:

```sql
CREATE USER IF NOT EXISTS 'dkl_homelab'@'localhost'
  IDENTIFIED BY 'EIN_SICHERES_PASSWORT';

GRANT CREATE ON *.* TO 'dkl_homelab'@'localhost';
GRANT ALL PRIVILEGES ON dkl_homelab.* TO 'dkl_homelab'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

Die globale Berechtigung wird benötigt, damit die Datenbank beim ersten Start
automatisch erstellt werden kann. Nach der ersten Erstellung können die Rechte
bei Bedarf enger eingeschränkt werden.

## 4. Projekt und Abhängigkeiten

Projekt herunterladen und in den Projektordner wechseln:

```bash
git clone <REPOSITORY-URL>
cd dkl-homelab
```

Abhängigkeiten für Frontend, Backend und PM2 installieren:

```bash
npm install
```

## 5. Umgebungsvariablen

Die Vorlage im Projektordner kopieren:

### Windows PowerShell

```powershell
Copy-Item .env.example .env
```

### Linux und macOS

```bash
cp .env.example .env
```

Anschließend `.env` bearbeiten:

```env
PORT=4000
FRONTEND_ORIGIN=http://localhost:5173

# Optional: letzter MySpeed-Test direkt im Dashboard
MYSPEED_URL=http://192.168.1.50:5216
# Nur setzen, wenn MySpeed passwortgeschützt ist
MYSPEED_PASSWORD=

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=dkl_homelab
DB_PASSWORD=EIN_SICHERES_PASSWORT
DB_DATABASE=dkl_homelab
DB_CONNECTION_LIMIT=10

SESSION_SECRET=EIN_LANGER_ZUFAELLIGER_WERT_MIT_MINDESTENS_32_ZEICHEN
TOKEN_ENCRYPTION_KEY=EIN_ZWEITER_LANGER_ZUFAELLIGER_WERT

VITE_API_URL=http://localhost:4000/api
```

Das Backend und das Frontend lesen die `.env` im Hauptordner. Die Datei `.env`
darf nicht in Git eingecheckt werden.

`NODE_ENV` gehört nicht in die `.env`, weil Vite diesen Eintrag beim
Frontend-Build ablehnt. Für den PM2-Produktionsprozess setzt
`ecosystem.config.cjs` den Wert automatisch auf `production`.

## 6. Automatische Datenbank-Migration

Bei jedem Backend-Start läuft die Initialisierung in dieser Reihenfolge:

1. Verbindung zum MariaDB-Server herstellen.
2. Datenbank mit `CREATE DATABASE IF NOT EXISTS` anlegen.
3. Tabellen mit `CREATE TABLE IF NOT EXISTS` anlegen.
4. Vorhandene Spalten über `information_schema.COLUMNS` prüfen.
5. Nur fehlende Spalten mit `ALTER TABLE ... ADD COLUMN` ergänzen.
6. Erst danach den Webserver starten.

Vorhandene Tabellen, Spalten und Daten werden dabei nicht gelöscht oder
überschrieben. Wenn später eine Spalte in
`apps/backend/src/db/schema.ts` ergänzt wird, legt das Backend sie beim nächsten
Start einmalig an.

Wichtig: Neue Pflichtspalten sollten einen Standardwert besitzen oder zunächst
`NULL` erlauben, wenn die Tabelle bereits Datensätze enthält.

## 7. Entwicklungsbetrieb

Frontend und Backend gemeinsam starten:

```bash
npm run dev
```

- Webseite: http://localhost:5173
- Backend-API: http://localhost:4000/api

Beim ersten Aufruf über **Ersten Eigentümer anlegen** das erste Benutzerkonto
mit Benutzername und Passwort erstellen. Eine E-Mail-Adresse wird nicht benötigt.
Das Passwort braucht mindestens 8 Zeichen. Weitere Personen legst du unter
**Einstellungen → Benutzer** an.

## 8. Produktions-Build und PM2

Frontend und Backend bauen:

```bash
npm run build
```

Backend über die mitgelieferte `ecosystem.config.cjs` starten:

```bash
npm run pm2:start
```

Weitere PM2-Befehle:

```bash
npm run pm2:logs
npm run pm2:restart
npm run pm2:stop
```

PM2-Prozessliste speichern und Autostart einrichten:

```bash
npx pm2 save
npx pm2 startup
```

Der von `pm2 startup` ausgegebene Systembefehl muss anschließend einmal mit den
angezeigten Rechten ausgeführt werden.

PM2 startet nur das Backend aus `apps/backend/dist/server.js`. Das gebaute
Frontend im Ordner `apps/frontend/dist` wird durch Nginx ausgeliefert.

## 9. Build und Neustart mit `homelab.sh`

Für spätere Aktualisierungen steht im Projektordner das Skript `homelab.sh`
bereit. Einmalig ausführbar machen:

```bash
chmod +x homelab.sh
```

Danach kann die Anwendung mit einem Befehl gebaut und neu gestartet werden:

```bash
./homelab.sh
```

Falls das Ausführungsrecht noch nicht gesetzt wurde, kann das Skript direkt über
Bash gestartet werden:

```bash
bash homelab.sh
```

Das Skript:

1. wechselt automatisch in den richtigen Projektordner,
2. prüft Node.js, npm und `.env`,
3. installiert fehlende Build-Werkzeuge einschließlich der
   Entwicklungsabhängigkeiten,
4. erstellt den Produktions-Build,
5. prüft die erzeugten Backend- und Frontend-Dateien,
6. startet oder aktualisiert den Backend-Prozess mit PM2 und
7. speichert die PM2-Prozessliste für den Autostart.

Beim ersten Einsatz muss die `.env` konfiguriert sein. Fehlen `tsc`, Vite oder
PM2, führt das Skript automatisch `npm install --include=dev` aus. Bricht die
Installation oder der Build ab, wird der laufende PM2-Prozess nicht neu
gestartet.

## 10. Nginx einrichten

Im Projekt liegt die Vorlage
`deploy/nginx/dkl-homelab.conf.example`. Vor der Verwendung müssen darin die
Domain und der absolute Projektpfad angepasst werden.

Vorlage nach Nginx kopieren:

```bash
sudo cp deploy/nginx/dkl-homelab.conf.example \
  /etc/nginx/sites-available/dkl-homelab
```

Konfiguration bearbeiten:

```bash
sudo nano /etc/nginx/sites-available/dkl-homelab
```

Seite aktivieren:

```bash
sudo ln -s /etc/nginx/sites-available/dkl-homelab \
  /etc/nginx/sites-enabled/dkl-homelab
```

Konfiguration prüfen und Nginx neu laden:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

Die Vorlage übernimmt:

- Auslieferung des gebauten Frontends
- React-Routen über den Fallback auf `index.html`
- Weiterleitung von `/api` an `127.0.0.1:4000`
- Weitergabe der ursprünglichen Host-, IP- und Protokoll-Header
- Caching statischer Dateien

Für diese Konfiguration sollte in `.env` Folgendes gesetzt sein:

```env
FRONTEND_ORIGIN=http://homelab.example.de
VITE_API_URL=/api
```

Bei HTTPS muss `FRONTEND_ORIGIN` ebenfalls mit `https://` beginnen. Ein
TLS-Zertifikat kann anschließend beispielsweise mit Certbot eingerichtet
werden.

## Fehlerbehebung

### `Access denied` oder Datenbank kann nicht erstellt werden

`DB_USER`, `DB_PASSWORD` und `DB_HOST` in `.env` prüfen. Außerdem sicherstellen,
dass der Benutzer die Datenbank erstellen und Tabellen ändern darf.

### PM2 meldet, dass `dist/server.js` fehlt

PM2 kann nur die bereits kompilierte Datei
`apps/backend/dist/server.js` starten. Im Projektordner prüfen:

```bash
cd /var/www/dkl-homelab
ls -la apps/backend/dist/server.js
```

Fehlt die Datei, den vollständigen Build und Neustart über das Deploy-Skript
ausführen:

```bash
chmod +x homelab.sh
./homelab.sh
```

Falls der Build mit einer Fehlermeldung endet, muss dieser Fehler zuerst behoben
werden. Das aktualisierte Skript prüft nach dem Build sowohl
`apps/backend/dist/server.js` als auch `apps/frontend/dist/index.html` und
startet PM2 nur, wenn beide Dateien vorhanden sind.

Wenn `server.js` an einem anderen Ort erzeugt wurde, die tatsächliche Position
ermitteln:

```bash
find apps/backend -type f -name server.js
```

Die vorgesehene Position ist `apps/backend/dist/server.js`. Stimmen
Projektordner und Build-Ausgabe, kann der Prozess anschließend geprüft werden:

```bash
npm exec -- pm2 status
npm exec -- pm2 logs dkl-homelab-backend
```

### `tsc: not found`

`tsc` gehört zu den Entwicklungsabhängigkeiten und wird zum Kompilieren des
Backends benötigt. Dieser Fehler tritt auf, wenn zuvor beispielsweise nur mit
`--omit=dev` oder bei gesetztem `NODE_ENV=production` installiert wurde.

Sicherstellen, dass die aktuelle `package.json` verwendet wird. Dort ist
`typescript` im Hauptprojekt unter `devDependencies` eingetragen.

Die aktuelle Version von `homelab.sh` erkennt diesen Zustand und installiert die
fehlenden Build-Abhängigkeiten automatisch:

```bash
./homelab.sh
```

Alternativ können sie einmalig manuell installiert werden:

```bash
npm install --include=dev
```

### `homelab.sh: Permission denied`

Der Datei fehlt das Linux-Ausführungsrecht. Dieses einmalig setzen:

```bash
chmod +x homelab.sh
./homelab.sh
```

Alternativ ohne Änderung der Dateirechte starten:

```bash
bash homelab.sh
```

### `npm WARN EBADENGINE` bei Node.js 20

Mindestens eine verwendete Abhängigkeit benötigt Node.js 22 oder neuer. Die
installierte Version prüfen:

```bash
node --version
```

Node.js anschließend auf Version 22 oder neuer aktualisieren und die
Abhängigkeiten erneut installieren. `homelab.sh` beendet sich künftig mit einer
verständlichen Meldung, wenn eine ältere Node.js-Version verwendet wird.

Auf Debian oder Ubuntu kann Node.js 22 als `root` über das NodeSource-Repository
installiert werden:

```bash
apt install -y curl
curl -fsSL https://deb.nodesource.com/setup_22.x \
  -o /tmp/nodesource_setup_22.sh
bash /tmp/nodesource_setup_22.sh
apt install -y nodejs
hash -r
node --version
npm --version
```

Danach die Abhängigkeiten aktualisieren und das Deployment erneut starten:

```bash
cd /var/www/dkl-homelab
npm install --include=dev
./homelab.sh
```

Die Ausgabe von `npm audit` sollte getrennt geprüft werden. Nicht ungeprüft
`npm audit fix --force` einsetzen, da dieser Befehl inkompatible
Hauptversionsupdates installieren kann.

### Frontend erreicht das Backend nicht

`VITE_API_URL` muss auf die öffentlich erreichbare API zeigen.
`FRONTEND_ORIGIN` muss exakt der Adresse entsprechen, unter der das Frontend im
Browser geöffnet wird. Nach einer Änderung von `VITE_API_URL` ist ein neuer
Frontend-Build erforderlich.

### Vite warnt vor `NODE_ENV=production`

Die Zeile `NODE_ENV=production` aus der `.env` entfernen. PM2 setzt die
Produktionsumgebung bereits über `env_production` in
`ecosystem.config.cjs`.

### PM2 meldet unterschiedliche Versionen

Wenn der laufende PM2-Daemon und die lokal installierte PM2-Version voneinander
abweichen, zuerst die Projektabhängigkeiten aktualisieren:

```bash
npm install --include=dev
```

`pm2 update` startet den PM2-Daemon neu und kann dabei auch andere verwaltete
Anwendungen betreffen. Diesen Befehl daher nur in einem geplanten
Wartungsfenster ausführen und vorher mit `pm2 status` prüfen, welche Prozesse
verwaltet werden.
