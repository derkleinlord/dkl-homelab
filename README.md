# DKL Homelab

Modulare Verwaltungsoberfläche für Server, Proxmox, Dienste und spätere
Homelab-Integrationen. Das Backend verwendet MariaDB und kann mit PM2 dauerhaft
betrieben werden.

## Installation

Die vollständige Anleitung mit Voraussetzungen, Konfiguration und Startbefehlen
steht in [INSTALLATION.md](./INSTALLATION.md).

Kurzstart im Projektordner:

```bash
cp .env.example .env
npm install
npm run dev
```

Produktions-Build erstellen und das PM2-Backend starten oder neu starten:

```bash
chmod +x homelab.sh
./homelab.sh
```

Danach sind die Anwendungen standardmäßig unter folgenden Adressen erreichbar:

- Webseite: http://localhost:5173
- Backend-API: http://localhost:4000/api

## Aktueller Umfang

- Projektstruktur mit getrenntem React-Frontend und Node.js-Backend
- SQLite-Schema für Benutzer, Proxmox-Verbindungen und Aktivitätsprotokoll
- Login, Bootstrap des ersten Eigentümers und rollenbasierte Backend-Prüfung
- Dark-Mode-Grundlayout mit fester Navigation
- Dashboard mit klar gekennzeichneten Mockdaten
- Proxmox-Verbindungsverwaltung mit verschlüsselter Token-Speicherung
- Proxmox-VM-/LXC-Übersicht und Start/Stop/Neustart als Mock-Aktion
- Verwaltung externer SSH-Server mit verschlüsseltem Passwort oder Private Key
- SSH-Webterminal und SFTP-Dateimanager mit Upload/Download bis 10 MB
- Home-Assistant-Integration mit verschlüsseltem Access Token, Geräteübersicht und Steuerung von Lichtern, Schaltern, Szenen, Skripten und Automationen

## Gemeinsamer Seitenrahmen

Die Oberfläche verwendet das [Layout-Paket](https://github.com/derkleinlord/website-layout) in einer festgelegten Version. Navigation, Logo und Farben werden in `apps/frontend/src/components/Layout.tsx` konfiguriert. GitHub prüft bei Pull Requests die Projektstruktur und TypeScript. Die gemeinsamen Arbeitsregeln stehen in [AGENTS.md](AGENTS.md).
