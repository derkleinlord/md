# Witch Town Medical Department

Ein responsives GTA-RP-Dienstblatt mit React und TypeScript. Die Anwendung enthält eine Live-Einsatztafel, RP-Personalakten, gemeinsame Dokumente, Kalender, frei konfigurierbare Rechte und ein unveränderliches Auditprotokoll.

## Projektstruktur

Die Struktur orientiert sich am SDRR-Dienstblatt und trennt Oberfläche, Serverlogik, Infrastruktur und Betrieb klar voneinander:

```text
.
├── apps/
│   ├── frontend/       # React-, Vite- und TypeScript-Oberfläche
│   ├── backend/        # Fastify-REST-API, Authentifizierung und Fachrouter
│   ├── collaboration/  # Hocuspocus-/Yjs-WebSocket-Dienst
│   └── worker/         # Erinnerungen und Hintergrundaufgaben
├── infrastructure/
│   └── database/       # Versionierte PostgreSQL-Migrationen
├── packages/
│   └── shared/         # Gemeinsame Typen, Zod-Schemas und Rechte
├── deploy/             # Nginx-Konfiguration für den Server
├── scripts/            # Deployment- und Betriebsskripte
└── ecosystem.config.cjs # PM2-Prozesse für API, Dokumente und Worker
```

Wie im Referenzprojekt bleiben die Funktionsbereiche des Backends in getrennten Routern. Die zusätzlichen Echtzeit- und Worker-Dienste sind bewusst eigenständig, damit Dokumentbearbeitung und Erinnerungen unabhängig von der REST-API laufen können.

## Lokal entwickeln

Voraussetzungen: Node.js 22+, pnpm und für das vollständige Backend PostgreSQL 17+.

```bash
pnpm install
pnpm dev:frontend
```

Das Frontend ist anschließend unter `http://127.0.0.1:5173` erreichbar. Die mitgelieferten Demodaten machen alle Ansichten ohne laufende Datenbank sichtbar. Für den vollständigen Betrieb zusätzlich die Variablen aus `.env.example` setzen, Migration und Beispieldaten ausführen. Danach startet `pnpm dev` Frontend und Backend gemeinsam:

```bash
pnpm --filter @witch-town/backend migrate
pnpm --filter @witch-town/backend seed
pnpm --filter @witch-town/backend dev
pnpm --filter @witch-town/collaboration dev
pnpm --filter @witch-town/worker dev
pnpm dev
```

## Serverbetrieb ohne Docker

Voraussetzungen auf dem Server:

- Node.js 22.12 oder neuer
- pnpm und PM2
- PostgreSQL 17 oder neuer
- Nginx und ein TLS-Zertifikat, beispielsweise von Let's Encrypt
- `pg_dump`, GnuPG und gzip für die verschlüsselten Sicherungen

Das Repository wird beispielsweise unter `/var/www/witch-town-md` abgelegt. Danach `.env.example` als `.env` kopieren und Domain, Datenbankzugang sowie Geheimnisse ersetzen.

PostgreSQL einmalig einrichten:

```bash
sudo -u postgres createuser --pwprompt witchtown
sudo -u postgres createdb --owner=witchtown witchtown
```

Erstes Deployment und spätere Aktualisierungen:

```bash
corepack enable
npm install --global pm2
chmod +x scripts/deploy.sh
./scripts/deploy.sh
```

Das Skript installiert die festgelegten Pakete, baut Frontend und Node-Dienste, führt Datenbankmigrationen aus und startet Backend, Dokument-Zusammenarbeit und Worker über PM2. Beim ersten Aufbau anschließend die Beispieldaten anlegen:

```bash
node --env-file=.env apps/backend/dist/seed.js
pm2 startup
pm2 save
```

Nginx liefert `apps/frontend/dist` direkt aus und leitet nur die API sowie WebSockets an die lokalen Node-Prozesse weiter. Als Vorlage dient `deploy/nginx-host.conf.example`:

```bash
sudo cp deploy/nginx-host.conf.example /etc/nginx/sites-available/witch-town-md.conf
sudo ln -s /etc/nginx/sites-available/witch-town-md.conf /etc/nginx/sites-enabled/witch-town-md.conf
sudo nginx -t
sudo systemctl reload nginx
```

Vorher in der Vorlage `md.example.de`, die Zertifikatspfade und gegebenenfalls `/var/www/witch-town-md` anpassen. Die Ports `3001` und `1234` bleiben ausschließlich an `127.0.0.1` gebunden.

Beim ersten Start wird der Administrator aus den `BOOTSTRAP_ADMIN_*`-Variablen angelegt. Das temporäre Passwort muss nach der ersten Anmeldung geändert werden. Nach erfolgreichem Start sollte `BOOTSTRAP_ADMIN_PASSWORD` aus der `.env` entfernt oder durch einen zufälligen, nicht weiter verwendeten Wert ersetzt werden.

## Qualitätssicherung

```bash
pnpm typecheck
pnpm test
pnpm build
```

## Verschlüsselte Datenbanksicherung

Eine nur für `root` lesbare Passwortdatei anlegen und den Pfad in `.env` bei `BACKUP_PASSPHRASE_FILE` eintragen:

```bash
sudo install -d -m 700 /etc/witch-town-md
sudo sh -c 'umask 077; printf "%s" "EIN_LANGES_ZUFAELLIGES_BACKUP_PASSWORT" > /etc/witch-town-md/backup-passphrase'
chmod +x scripts/backup-database.sh
```

Für eine tägliche Sicherung um 03:15 Uhr mit 14 Tagen Aufbewahrung:

```cron
15 3 * * * /var/www/witch-town-md/scripts/backup-database.sh >> /var/www/witch-town-md/backups/backup.log 2>&1
```

Die Sicherungen werden verschlüsselt unter `./backups` gespeichert und sollten zusätzlich auf ein separates Speichersystem kopiert werden.
