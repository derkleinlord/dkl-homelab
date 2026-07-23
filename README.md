# DKL Homelab

Modulare Verwaltungsoberfläche für Server, Proxmox, Dienste und spätere Homelab-Integrationen.

## Start

```bash
cp .env.example .env
npm install
npm run dev
```

Frontend: http://localhost:5173
Backend: http://localhost:4000/api

## Aktueller Umfang

- Projektstruktur mit getrenntem React-Frontend und Node.js-Backend
- SQLite-Schema für Benutzer, Proxmox-Verbindungen und Aktivitätsprotokoll
- Login, Bootstrap des ersten Eigentümers und rollenbasierte Backend-Prüfung
- Dark-Mode-Grundlayout mit fester Navigation
- Dashboard mit klar gekennzeichneten Mockdaten
- Proxmox-Verbindungsverwaltung mit verschlüsselter Token-Speicherung
- Proxmox-VM-/LXC-Übersicht und Start/Stop/Neustart als Mock-Aktion
