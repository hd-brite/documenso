# Run Brite Sign locally

Use this guide to run the Brite fork on your machine with live reload, so you can see a UI or
email change before an image is published. It uses the dev tooling that upstream ships. The
fork adds nothing to it.

Last checked on 2026-12-01 against fork `main` at `0b77ba45e` (upstream v2.22.0) on macOS with
Node 24.22.3 and npm 11.19.1.

## What you need

- Node 24 or newer and npm 11.17 or newer (`package.json` `engines`). With nvm: `nvm install 24 && nvm use 24`.
- Docker, running.
- These host ports free: 3000 (app), 9000, 2500 and 1100 (mail), 54320 (Postgres), 63790 (Redis) and 3005 (Gotenberg).

## Start it

```sh
[ -f .env ] || cp .env.example .env
npm run dx
npm run dev
```

- The first line copies the example only when you have no `.env` yet, so a later run keeps your own settings.
- `npm run dx` runs `npm ci`, starts the containers in `docker/development/compose.yml`, applies the Prisma migrations and seeds the database. The first run takes a few minutes because it builds the Gotenberg image.
- `npm run dev` compiles the translations and starts the app (`react-router dev`). Keep it running in its own terminal.
- `npm run d` does both in one command.

The defaults in `.env.example` work as they are. You need no Azure login, no Key Vault access and no Brite secret.

## Where things are

| What                       | Where                                                              |
| -------------------------- | ------------------------------------------------------------------ |
| App                        | <http://localhost:3000>                                            |
| Outgoing email (Inbucket)  | <http://localhost:9000>                                            |
| Postgres                   | `127.0.0.1:54320`, database and user in `docker/development/compose.yml` |
| Prisma Studio              | `npm run prisma:studio`                                            |

## Sign in

The seed creates two users. Sign in with email and password:

- `example@documenso.com`: a normal user with test documents.
- `admin@documenso.com`: an instance admin (`/admin`).

Both use the default password in `packages/prisma/seed/users.ts` (`seedUser`).

## What the seed gives you

- "Envelope Full Field Test": a pending document that holds every field type. Open it and choose Sign to see the signer page with real fields.
- "Envelope Content Alignment Test" and "A4 Size Dimension Test": layout checks.
- "Example Document 1" to "4", "Document 1" to "4" and "Direct Template 1".

Completing a signature works with no extra setup. With `NEXT_PRIVATE_SIGNING_LOCAL_FILE_PATH`
unset, the app seals the PDF with `apps/remix/example/cert.p12`. The "Signing Complete!" email
then shows up in Inbucket.

## See the Brite email behavior

The Brite sender name and email logo are off unless the team is on an allowlist (see
`BRITE_CHANGES.md`, changes 7 and 12). To try them, add these to `.env` and restart `npm run dev`:

```sh
NEXT_PRIVATE_BRITE_SENDER_NAME_TEAM_IDS=<team id>
NEXT_PRIVATE_BRITE_EMAIL_LOGO_TEAM_IDS=<team id>
NEXT_PRIVATE_BRITE_EMAIL_LOGO_URL_PREFIXES=https://hdbrite.com/email-assets/rln/
```

Team ids are local to your database. List them with:

```sh
docker exec database psql -U documenso -d documenso -c 'select id, url, name from "Team" order by id;'
```

The `url` column matches the `/t/<url>/` part of the address bar when you are in that team.

To accept DOCX uploads, uncomment the four `NEXT_PRIVATE_DOCUMENT_CONVERSION_*` lines in `.env`.
If your `.env` is older and does not have them, copy those four lines from `.env.example` into
it. Do not replace the whole file.

## Stop and reset

```sh
npm run dx:down                                            # stop the containers, keep the data
docker volume rm documenso-development_documenso_database  # after dx:down: wipe the database
```

After a wipe, run `npm run dx` again to migrate and seed.

## Things that will surprise you

- **One stack per machine.** The compose project name (`documenso-development`), the container names (`database`, `redis`, `mailserver`, `gotenberg`) and the volumes are fixed. Every clone and git worktree on your machine shares the same database. A second checkout does not get its own data, and another project with a container named `database` or `redis` collides with this one.
- **The seed runs once.** `initial-seed.ts` does nothing when `example@documenso.com` or `admin@documenso.com` already exists. To get the seed documents back, wipe the database.
- **A branch with a new migration changes the shared database.** After you switch back to a branch without it, `npm run prisma:migrate-dev` reports drift and asks to reset. Wipe the database and seed again.
- **New dependencies.** After pulling a change to `package-lock.json`, run `npm ci` again (`npm run dx` does it).

## What local does not prove

Local differs from the deployed environments. Check these on `sign.dev.hdbrite.com` after the
image is published:

- **Sign-in.** Dev and prod accept only Brite SSO (Zitadel OIDC). Local uses email and password, so it says nothing about access control.
- **Storage.** Local keeps files in Postgres (`NEXT_PUBLIC_UPLOAD_TRANSPORT="database"`). Dev and prod use S3 on MinIO.
- **Signing certificate.** Local uses the example certificate. Dev and prod mount their own.
- **Email delivery.** Inbucket shows what the app sends, not how SendGrid or a mail client treats it.
- **doc-composer.** Nothing local sends envelopes through the API unless you create an API token and call it yourself.

## After your change works

Follow "Publishing images" in `BRITE_CHANGES.md`, then bump the image digest in the Brite
monorepo under `tools/documenso/`. A change to fork behavior must be added to
`BRITE_CHANGES.md` in the same PR.
