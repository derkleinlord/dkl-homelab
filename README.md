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
- Mehrere Benutzer mit den Rollen Betrachter, Bediener, Admin und Eigentümer
- Projekte mit Kanban-Board, Priorität, Fälligkeit und Zuständigkeit
- Wiki mit verschachtelten Seiten, Markdown und Suche
- Dashboard mit persönlichen Smart-Home-Favoriten, fälligen Aufgaben und zuletzt geänderten Wiki-Seiten
- Login mit Benutzername und Passwort, Bootstrap des ersten Eigentümers und rollenbasierte Backend-Prüfung
- Dark-Mode-Grundlayout im orangen Glow-Stil mit fester Navigation
- Dashboard mit klar gekennzeichneten Mockdaten
- Proxmox-Verbindungsverwaltung mit verschlüsselter Token-Speicherung
- Proxmox-VM-/LXC-Übersicht und Start/Stop/Neustart als Mock-Aktion
- Verwaltung externer SSH-Server mit verschlüsseltem Passwort oder Private Key
- SSH-Webterminal und SFTP-Dateimanager mit Upload/Download bis 10 MB
- Home-Assistant-Integration mit verschlüsseltem Access Token, Geräteübersicht und Steuerung von Lichtern, Schaltern, Szenen, Skripten und Automationen
