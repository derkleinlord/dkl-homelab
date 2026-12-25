# Projektregeln

- Verwende React, Vite und TypeScript für die Oberfläche. Die Oberfläche liegt in `apps/frontend/`. Ein Backend liegt bei Bedarf in `apps/backend/`.
- Verwende `WebsiteLayout` aus dem zentralen Paket für Navigation, Inhaltsbereich und Footer. Konfiguriere Markenname, Logo, Links und Farben im Projekt.
- Prüfe vor der Arbeit den Git-Status und den Diff. Rufe den Remote-Stand ab und prüfe unveröffentlichte Commits und Abweichungen. Integriere Remote-Änderungen nur, wenn dabei keine lokale Arbeit verloren geht. Halte bei Konflikten oder unklarer Lage an und benenne den Zustand.
- Verfasse Commit-Nachrichten auf Deutsch. Nimm nur projektbezogene Änderungen in den Commit auf.
- Wenn im Chat nur `git` steht, prüfe Status und Diff, committe die Änderungen des aktuellen Projekts und pushe sie zum eingerichteten Remote. Nenne bei einem fehlgeschlagenen Push den konkreten Grund.
- Prüfe zu Beginn eines neuen Chats in einem bereits bearbeiteten Projekt offene Änderungen aus vorherigen Chats. Committe und pushe eindeutig zuordenbare Projektänderungen vor neuer Arbeit, sofern das sicher möglich ist. Halte bei Konflikten, fehlenden Zugangsdaten oder unklarer Zuordnung an.
- Führe lokale npm-Befehle und Builds nur auf ausdrücklichen Auftrag aus.
- GitHub prüft die Projektstruktur und TypeScript bei Pull Requests. Übernimm Änderungen der gemeinsamen Regeln per Pull Request.
