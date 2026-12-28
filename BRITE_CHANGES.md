# Brite changes to Documenso

This fork (`hd-brite/documenso`) carries a small set of Brite-specific changes on top of
upstream [documenso/documenso](https://github.com/documenso/documenso). This file is the
authoritative list of every divergence. **Any PR that changes fork behavior away from
upstream MUST update this file in the same PR.**

Deployment lives in the Brite monorepo under `tools/documenso/` (Kustomize + ArgoCD,
digest-pinned images). See that README for infrastructure details.

## Upstream base

- Current base: upstream release `v2.22.0` (`d32d04916`), merged 2026-11-30 (SS-214). The earlier base was upstream `main` at `562d78e2d` (pre-v2.14.0 line).
- v2.18.0 and later contain the fix for GHSA-3494-9j87-fj64 (admin data loaders answered without a login). Never publish an image from a base older than that.
- Local work needs Node 24 and npm 11.17 or later (upstream `engines`, since v2.18.0).
- To take a new upstream version: merge the upstream tag/branch into `main` via PR (prefer merge over rebase since `main` is shared), re-verify each change below survived, then publish a new image.

## Running the fork locally

- See [`BRITE_LOCAL_DEV.md`](./BRITE_LOCAL_DEV.md) (SS-222). It is a Brite-only file with no upstream counterpart, so an upstream merge cannot conflict with it. It documents upstream's own dev tooling and changes no behavior.

## Publishing images

- CI: `.github/workflows/publish_brite_documenso.yml`
- Trigger: push a tag matching `v*-brite.*` (e.g. `v2.14.0-brite.3`) or run the workflow manually with the tag to stamp.
- Images push to both Brite ACRs with immutable tags (`<tag>` and `<tag>-<shortsha>`). The monorepo `tools/documenso/` deployment pins the image by digest- bump it there after publishing.

## Changes from out-of-the-box Documenso

### 1. Brite ACR publish workflow (RDIS-310 / RLN-64, PR #1)

- `.github/workflows/publish_brite_documenso.yml` (new file, no upstream code touched).
- Builds the fork image and pushes it to the Brite dev and prod ACRs with immutable tags so deployments can pin digests.

### 2. Brite branding (RDIS-325 / RLN-20, PR #2, shipped as `v2.14.0-brite.2`)

- Replaced Documenso logos, favicons and touch icons with Brite assets:
  `packages/assets/` (logo.png, logo_icon.png, favicons, static/logo.png),
  `apps/remix/public/` (favicons, android-chrome + apple-touch icons, static/logo.png),
  `packages/email/static/logo.png`.
- `apps/remix/public/site.webmanifest`: Brite app name.
- `apps/remix/app/components/general/branding-logo.tsx` and `branding-logo-icon.tsx`: render the Brite PNG assets instead of the inline Documenso SVGs.
- `apps/remix/app/components/general/app-nav-mobile.tsx` and `apps/remix/app/routes/_profile+/_layout.tsx`: logo sizing/usage adjustments for the Brite logo.
- `packages/email/template-components/template-branding-logo.tsx` and `packages/email/templates/admin-user-created.tsx`: Brite logo in emails.

### 3. Remove "Go Back Home" on signing pages (RLN-68, PR #3)

- `apps/remix/app/routes/_recipient+/sign.$token+/complete.tsx`: removed the "Go Back Home" button from the post-signing completion page (upstream shows it to any visitor with a logged-in Documenso session) plus the now-dead `returnToHomePath` plumbing.
- `apps/remix/app/routes/_recipient+/sign.$token+/_index.tsx`: removed the logged-in "Go Back Home" link from both document-cancelled states. The unauthenticated fallback text is unchanged.
- Rationale: signers should never be offered navigation into the Documenso app shell.

### 4. Configurable reminder stop-after window (RLN-92, PR #4)

- `packages/lib/constants/envelope-reminder.ts`: the previously hard-coded `MAX_REMINDER_WINDOW_DAYS = 30` cutoff (how long automated signing reminders may keep being sent) is now overridable per organisation/team/document via a new optional `stopAfter` field on `ZEnvelopeReminderSettings`, reusing the same amount+unit shape as the existing `sendAfter`/`repeatEvery` fields. Absent `stopAfter` (all settings saved before this change) falls back to the unchanged 30-day default, so existing behavior is unaffected. Added `MAX_REMINDER_PERIOD_DAYS` (10 years) as an absolute ceiling on any `sendAfter`/`repeatEvery`/`stopAfter` period, since an unbounded `amount` could otherwise overflow `Date` arithmetic and silently defeat the cap. Added `isStopAfterAtLeastSendAfter` (shared by the schema's `superRefine` and the picker's inline warning) enforcing `stopAfter >= sendAfter`.
- `packages/ui/components/document/reminder-settings-picker.tsx`: added a third "Stop sending reminders after" control mirroring the existing two, always required (no unlimited/disabled option). No changes needed to the org/team defaults form, the per-document override dialog, or any tRPC router - all three already treat `reminderSettings` as an opaque whole object.
- `packages/app-tests/e2e/envelope-editor-v2/envelope-settings.spec.ts`: extended to set/verify the new field.
- Rationale: the reminder cap existed to prevent nagging a recipient forever, but was rigid; this makes the cutoff configurable at the same level as the existing reminder timing settings, per Brite product direction.

### 5. E2E runner switched to `ubuntu-latest` (RLN-95, PR #5)

> **v2.22.0 merge (SS-214):** upstream split E2E into a build job and seven shard jobs, still on WarpBuild runners. Both jobs run on `ubuntu-24.04` here, with timeouts raised to 30 minutes (build) and 60 minutes (each shard) for the smaller runners.

- `.github/workflows/e2e-tests.yml`: `runs-on` changed from `warp-ubuntu-2204-x64-8x` to `ubuntu-latest`.
- Rationale: `warp-ubuntu-2204-x64-8x` is a third-party WarpBuild custom runner label inherited unchanged from upstream. Every E2E run on this repo sat `queued` indefinitely and was never actually executed (confirmed via run history back to 2026-07-01) - no WarpBuild runner with that label is reachable from this fork. Note `.github/workflows/publish.yml` (upstream's original Docker publish workflow, distinct from Brite's own `publish_brite_documenso.yml`) also references WarpBuild runners (`warp-ubuntu-latest-x64-4x`/`arm64-4x`), but that workflow has never run in this fork either - it only triggers on push to a `release` branch, which doesn't exist here (only `main` and feature branches). So this isn't "Brite has a working WarpBuild integration elsewhere" - it's a second, differently-masked instance of the same inherited-but-never-verified dependency. Switching E2E to `ubuntu-latest`, the runner every workflow that has actually executed in this fork uses, lets the suite run; confirmed passing end-to-end in ~55 minutes.
- `packages/app-tests/visual-regression/field-meta-pdf-1.png`: this is the first time E2E has ever completed on this repo, and it surfaced a genuinely stale reference image - the "Signature Tests" page baseline still showed upstream Documenso's original black-outline logo mark used as this fixture's demo signature image (`packages/assets/logo_icon.png`), even though that file was replaced with Brite's orange icon back in the branding change (#2) - the baseline was simply never regenerated since E2E never ran to catch it. Verified the new baseline renders byte-identical (zero differing pixels) across 5 separate runs before committing it. Not a rendering/environment bug - traced to the actual source asset and confirmed via an independent third-party PDF renderer (poppler). The other two comparisons that showed large diffs in the first run (`alignment-pdf-3`, `field-meta-7`) are the certificate page, which this test intentionally compares against a blank placeholder and expects a large diff (`> 20000`) - both already passed correctly and needed no change.

### 6. Brite orange primary color (SS-34)

- Replaced upstream Documenso's lime green primary (`#A2E771`) with the orange from the Brite logo (`#F37021`, sampled from `packages/assets/logo.png`). Only token values changed - no class names - to keep upstream merges small.
- `packages/ui/styles/theme.css`: `--primary`, `--primary-foreground`, `--ring`, `--field-card`, `--field-card-border`, `--card-border-tint` and the `--new-primary-*` scale in light mode; `--primary`, `--primary-foreground`, `--secondary-foreground`, `--accent-foreground`, `--ring` and `--card-border-tint` in dark mode. `--primary-foreground` stays a near-black of the same hue (5.8:1 on the orange, WCAG AA); white text on this orange is only 2.9:1.
- `packages/tailwind-config/index.cjs`: the `documenso` color scale (`text-documenso-700` links, `bg-documenso` accents, `bg-documenso-200` filled fields, loaders, dropzone hover) is now an orange scale built around `#F37021` at 500. `documenso-700` (`#B4470A`) is 5.5:1 on white, up from 2.2:1 for the old green.
- `packages/lib/constants/theme.ts`: `DEFAULT_BRAND_COLORS` hex mirror updated to match (`primary`, `primaryForeground`, `ring`, `fieldCard`, `fieldCardBorder`). This also recolors email templates, which read these defaults, and the branding color-picker defaults.
- `packages/email/preview/app/components/playground.tsx`: email preview defaults updated to match (dev tool only).
- Not changed: recipient identity colors (`--recipient-green` etc.), semantic success/warning/error colors, and the `apps/docs` site.
- Rationale: match the Brite branding shipped in change 2.

### 7. Per-envelope sender name in recipient emails (BL-3903)

- New nullable column `DocumentMeta.senderName` (`packages/prisma/schema.prisma`, migration `20261109140858_add_document_meta_sender_name`, additive `ADD COLUMN ... TEXT`, no backfill). Accepted on envelope create/update as `meta.senderName` (`ZDocumentMetaCreateSchema`, trimmed, max 100) and stored by `extractDerivedDocumentMeta`. An older image strips the unknown key, so callers can send it before this image is deployed.
- **Team allowlist (security):** the name is only used for teams listed in the new env `NEXT_PRIVATE_BRITE_SENDER_NAME_TEAM_IDS` (comma-separated team ids, `packages/tsconfig/process-env.d.ts`). Unset means no team. Every SSO user gets a personal team, so without the allowlist anyone could choose the From name of mail sent from our domain.
- `packages/lib/utils/envelope-sender.ts` (new): `isSenderNameAllowedForTeam`, `getEnvelopeSenderName` (drops format characters such as bidi overrides and zero-width spaces but keeps the zero-width joiner and non-joiner some names need, collapses control characters and whitespace, blank means unset), `withEnvelopeSenderName` (swaps only the display name) and `getSenderInviteText` (subject + default message).
- `packages/lib/server-only/email/get-email-context.ts`: for `RECIPIENT` emails of an allowed team, the From display name becomes the envelope sender name. This covers every `RECIPIENT`-type email of that envelope (invite, resend, reminder, completed, cancelled, rejected, expired, including the copies to the owner). The From address is unchanged (instance SMTP or organisation email), so SPF/DKIM/DMARC keep passing. Replies go to `meta.emailReplyTo`, which callers set to the sender's real address.
- `packages/email/templates/document-invite.tsx` and `template-components/template-document-invite.tsx`: new optional `senderName` prop. When set (and the recipient is not the self-signer) the heading, preview and default body say "<senderName> has invited you to sign "<document>"" instead of "<API token owner> on behalf of "<team>"", and the PERSONAL-organisation "<owner> (<owner email>)" line is hidden.
- `send-signing-email.handler.ts`, `resend-document.ts` and `process-signing-reminder.handler.ts`: when the envelope has an allowed sender name, the subject is "<senderName> has invited you to sign <document>" (resends and reminders prefix "Reminder: ") and the default message names the sender. A custom `meta.subject` / `meta.message` still wins.
- Same rules in every invite email (`getInviteSenderName`): the first invite, the resend and the reminder skip the sender name for a self-signer and for a document from a direct template link. A document made from a direct template never copies the template's `senderName` (`withoutEnvelopeSenderName` in `create-document-from-direct-template.ts`); regular template use already copies only listed fields, and `senderName` is not one of them.
- Audit log: a changed `senderName` is recorded as a `SENDER_NAME` entry of `DOCUMENT_META_UPDATED`, like `EMAIL_REPLY_TO`.
- `packages/lib/vitest.config.ts`: adds the Babel macros plugin (now a `packages/lib` devDependency) and the automatic JSX runtime so tests can render email templates (Lingui macros). Needs Node 22 like the rest of the repo. Tests: `utils/envelope-sender.test.ts`, `utils/envelope-sender-email.test.tsx`, `types/document-meta.test.ts`, `server-only/email/get-email-context.test.ts` (wiring, with a mocked Prisma).
- **From name is "No Reply - <name>" (BL-3923):** `withEnvelopeSenderName` prefixes the From display name with `BRITE_NO_REPLY_SENDER_PREFIX` (`No Reply - `) on every email of an allowlisted envelope that uses the envelope sender: the recipient emails (invite, resend, reminder, completed, cancelled, rejected, 2FA, deleted) and the owner copies of the completed and recipient-expired emails. A name that already starts with "No Reply", "No-Reply" or "Noreply" (any case) is not prefixed twice. The invite heading, subject and message keep the plain name ("Shaun Ross has invited you to sign ..."), and replies still go to `meta.emailReplyTo`. The From address is unchanged.
- Rationale: RLN signing emails must look like they come from the consultant who sent them, not from the Documenso user that owns the API token ("Scott Johnson on behalf of 'RLN Documents'"). Envelopes without `senderName`, and teams not in the allowlist (Brite Sales, personal teams), keep upstream behavior. New strings have no translations yet, so non-English emails fall back to English for these lines.

### 8. CI runners pinned to `ubuntu-24.04` (BL-3903)

> **v2.22.0 merge (SS-214):** the pin is kept. Upstream now ships Playwright 1.64.1, so the pin may no longer be needed; unpin in its own PR after a green run on `ubuntu-latest`.

- `.github/workflows/ci.yml`, `e2e-tests.yml` and `codeql-analysis.yml`: `runs-on: ubuntu-24.04` instead of `ubuntu-latest`.
- Rationale: GitHub moved `ubuntu-latest` to Ubuntu 26.04 after the last green run (2026-09-30). Playwright 1.56.1 (pinned in `package.json`) refuses to install Chromium there ("Playwright does not support chromium on ubuntu26.04-x64"), so `npm ci` failed in Build App, E2E Tests and CodeQL on every PR. `publish_brite_documenso.yml` builds inside Docker and is unaffected, so it stays on `ubuntu-latest`. Unpin when Playwright is upgraded to a version that supports 26.04.

### 9. Dev/E2E MinIO image moved off Docker Hub (PR #7)

> **Dropped in the v2.22.0 merge (SS-214).** Upstream removed MinIO from `docker/development/compose.yml` (documenso/documenso#3441), so the fork carries no change there any more. The text below is history.

- `docker/development/compose.yml`: the `minio` service image changed from upstream's unpinned `minio/minio` to `cgr.dev/chainguard/minio:latest-dev@sha256:8d5a0265f0e18fb3b29f95598147f1cc2a86b782181668bad176b0e90cce9569` (MinIO `RELEASE.2026-09-22T19-25-18Z`). The `entrypoint`/`command` (create the `documenso` bucket directory, then `minio server`) is unchanged.
- Rationale: `minio/minio` (and `minio/mc`) no longer exist on Docker Hub, so `npm run dx:up` failed with "pull access denied for minio/minio" and the "Playwright Tests" workflow failed before any test ran (run 36721868859, 2026-09-30). `quay.io/minio/minio` and `ghcr.io/minio/minio` also refuse anonymous pulls. Chainguard's image is the same MinIO server binary, rebuilt continuously and pullable anonymously. `latest-dev` is used instead of `latest` because `latest` ships without a shell and the compose `command` runs `sh -c`. Verified locally: the server starts, lists the `documenso` bucket, and accepts S3 put/get with the `.env.example` credentials.
- E2E itself does not use S3 (`.env.example` sets `NEXT_PUBLIC_UPLOAD_TRANSPORT="database"`); the service only has to start for `dx:up` to succeed.
- Local dev note: the Chainguard image runs as UID 65532, not root. A `documenso-development_minio` volume created by the old root image may be unwritable; reset it with `docker volume rm documenso-development_minio`.
- To bump: `docker buildx imagetools inspect cgr.dev/chainguard/minio:latest-dev` and replace the digest. Chainguard's free tier only publishes `latest`/`latest-dev`, so there is no version tag to pin.

### 10. Strip NUL bytes from rendered emails (BL-3903)

- `packages/email/render.tsx`: `render` and `renderWithI18N` await the `@react-email/render` result and pass it through the new `stripNulBytes` helper, which removes every `\u0000`. Both the HTML and the plain text parts go through these two functions, so every email template is covered.
- `packages/lib/utils/render-email-with-i18n.tsx`: `return await renderWithI18N(...)`, so the surrounding try/catch catches a render rejection and throws "Failed to render email" with the original error as `cause`.
- Rationale: react-dom 18.3.1 writes server output in 2048 byte blocks. In `writeStringChunk`, when a multi-byte character does not fit at the end of a block, React writes the whole block and the unused tail goes out as `\0` bytes ([source](https://github.com/facebook/react/blob/v18.3.1/packages/react-server/src/ReactServerStreamConfigNode.js)). SendGrid stops reading at the first `\0`, so invite emails arrived cut off inside the preview text's run of invisible spacing characters. The sender name only shifts where the block boundary falls. `\0` is never valid in email HTML or text. Removing it gives the same output as `renderToStaticMarkup`.
- Tests: `packages/lib/utils/render-email-nul-bytes.test.tsx` renders the invite, completed, reminder and direct template emails (HTML and text) for title and sender name lengths 1 to 120 and asserts no `\0` and complete output. Without the fix the invite and reminder HTML cases fail; the completed, direct template and plain text cases did not hit a block boundary at these lengths and stay as regression guards.

### 11. Branding logos upload through the server (BL-3903)

> **Dropped in the v2.22.0 merge (SS-214).** Upstream v2.15.0 removed the presigned branding upload (documenso/documenso#3053): logos now go through a server-validated tRPC route (`packages/lib/server-only/branding/store-branding-logo.ts`), which re-encodes the image and stores it with `putFileServerSide`. `POST /api/files/upload-image`, `putImageFile`, `image-upload.ts` and their tests are removed, and `/api/files/presigned-post-url` is gone upstream. Saved `brandingLogo` values keep the same `{ type, data }` shape. The text below is history.

- `apps/remix/server/api/files/files.ts`: new `POST /api/files/upload-image` route. Same auth as `/upload-pdf` (session or embedding presign token). It accepts PNG, JPEG or WebP up to 5 MB (`packages/lib/universal/upload/image-upload.ts`, `validateImageUpload`) and stores the file with `putFileServerSide`. It returns `{ type, data }`, the same shape `putFile` returned, so saved `brandingLogo` values and the logo read routes are unchanged.
- `apps/remix/server/router.ts`: the route gets the same `fileRateLimitMiddleware` as `/upload-pdf`, plus a Hono `bodyLimit` (5 MB + 64 KB) so an oversized body is refused (413) before it is buffered.
- The route also checks the file's first bytes (`hasImageSignature`: PNG, JPEG or WebP), so a file only labelled as an image is refused (400).
- `packages/lib/universal/upload/put-file.ts`: new `putImageFile`, which posts the image to that route.
- `apps/remix/app/routes/_authenticated+/t.$teamUrl+/settings.branding.tsx` and `o.$orgUrl.settings.branding.tsx`: use `putImageFile` instead of `putFile`.
- Rationale: with `NEXT_PUBLIC_UPLOAD_TRANSPORT=s3`, upstream `putFile` asks the server for a presigned URL and then the browser PUTs straight to storage. Our storage endpoint (`NEXT_PRIVATE_UPLOAD_ENDPOINT`) is the in-cluster `http://documenso-minio:9000`, which a browser cannot reach and blocks as mixed content on the https app. Saving a team or organisation logo always failed with "We were unable to update your branding preferences" (dev, 16 Nov 2026). PDFs were never affected because they already go through `/api/files/upload-pdf`. `putFile` and `/presigned-post-url` stay as upstream has them; nothing in the app calls `putFile` any more.
- Tests: `packages/lib/universal/upload/image-upload.test.ts` (accepted types, empty, size limit) and `put-file.test.ts` (`putImageFile` posts to the server route, sends the presign token and throws on a rejected upload). E2E: `packages/app-tests/e2e/api/v2/unauthorized-api-access/api-access-file-upload.spec.ts` covers `/upload-image` without auth (401), with a bad presign token (401), with a PDF (400), with a PDF labelled `image/png` (400) and with a valid token (200, `{ type, data }`).
- Server-side keys have no `<userId>/` prefix (presigned keys do). Nothing reads that prefix.

### 12. Per-envelope email logo (RLN-410)

- New nullable column `DocumentMeta.emailLogoUrl` (`packages/prisma/schema.prisma`, migration `20261116215647_add_document_meta_email_logo_url`, additive `ADD COLUMN ... TEXT`, no backfill). Accepted on envelope create/update as `meta.emailLogoUrl` (`ZDocumentMetaEmailLogoUrlSchema`: trimmed, `https://` URL, max 2048) and stored by `extractDerivedDocumentMeta`. An older image strips the unknown key, so callers can send it before this image is deployed.
- **Two allowlists (security), both env, both unset = off:**
  - `NEXT_PRIVATE_BRITE_EMAIL_LOGO_TEAM_IDS`: comma-separated team ids whose envelopes may show their own logo. This is also the kill switch: unset it (and restart) and every email shows the team or Brite logo again. Every SSO user gets a personal team, so without it anyone could put a picture at the top of mail sent from our domain.
  - `NEXT_PRIVATE_BRITE_EMAIL_LOGO_URL_PREFIXES`: comma-separated `https://` origin + path prefixes ending in `/` (dev: `https://hdbrite.com/email-assets/rln/`). A prefix that is not of that shape is skipped, so a typo never allows a whole host.
- `packages/lib/utils/envelope-email-logo.ts` (new): `isEmailLogoAllowedForTeam`, `getEnvelopeEmailLogoUrl` (only a plain `https:` `.png` URL under an allowed prefix; refuses credentials, a non-default port, a query string, a fragment, `%`, `\`, and any URL that `new URL` would rewrite such as `/./` or `/../`, so the logo can never go through a proxy or redirect route like `/_next/image?url=` on the allowed host) and `withoutEnvelopeEmailLogo`.
- `packages/lib/server-only/email/get-email-context.ts`: for `RECIPIENT` emails of an allowed team, `branding.envelopeLogo` is set to the checked URL. Every email that passes the envelope meta picks it up: invite, resend, reminder, pending, completed (including the owner copy), cancelled, rejected, recipient removed, owner recipient-expired, 2FA, admin super-delete and deleted. `INTERNAL` emails (recipient signed, team invites, ...) never show it.
- `packages/email/providers/branding.tsx`: optional `envelopeLogo`. `packages/email/template-components/template-branding-logo.tsx`: an envelope logo wins over the team logo and the Brite `/static/logo.png`. It is never a link and is drawn with HTML `width="300" height="60"` (inline CSS `width: 300px; height: auto; max-width: 100%` keeps the aspect ratio on narrow screens), ignoring the caller's `h-6`: Outlook desktop ignores CSS image heights, and 24 px is too small for a partner logo. Callers send 600x120 PNGs (2x). Footer, colors and company details are unchanged.
- Deleted emails: `delete-document.ts` builds the deleted-email job meta by hand and the job schema dropped unknown keys, so `senderName` (BL-3903) and `emailLogoUrl` never reached them. Both are now in the payload and the schema (`send-document-deleted-emails.ts`); a payload queued before this image still parses.
- A document made from a public direct template link never copies `emailLogoUrl` (`withoutEnvelopeEmailLogo` in `create-document-from-direct-template.ts`); regular template use copies only listed fields, and `emailLogoUrl` is not one of them. `duplicate-envelope.ts` keeps the logo only when the copy stays in the source team; copying an organisation template into another team drops it (`envelopeEmailLogoForDuplicate`).
- Distribute (`distribute-envelope.ts` -> `updateDocumentMeta`) and the redirect/distribution-method updates only write the fields they list, so they never clear `emailLogoUrl`. A meta update that sets it is recorded as an `EMAIL_LOGO_URL` entry of `DOCUMENT_META_DIFF_TYPE` (`utils/document-audit-logs.ts`).
- Tests: `utils/envelope-email-logo.test.ts` (allowlists and URL rules), `utils/envelope-email-logo-email.test.tsx` (invite, completed, reminder render with an envelope logo, the team logo and the Brite logo), `server-only/email/get-email-context.test.ts` (wiring, Sales team, kill switch, internal emails), `types/document-meta.test.ts`, `utils/document-audit-logs-email-logo.test.ts`, `jobs/definitions/emails/send-document-deleted-emails.test.ts`.
- Rationale: RLN consumers signed up through a partner (The Home Depot, Costco, JCPenney, ...), so their signing emails should carry that partner's mark, not one logo for every channel. One per-envelope field keeps a single team, API token and webhook for every channel (one team per channel would need a token, secret and webhook each, and every cancel, resend and reconcile path in doc-composer would have to resolve it). Brite Sales (team 13) is never on the team allowlist and keeps the Brite logo.

### 13. Upstream v2.22.0 merge notes (SS-214)

- Merge of upstream tag `v2.22.0` into `main` (173 upstream commits). 16 files conflicted. Changes 9 and 11 were dropped because upstream now covers them; every other change above was kept.
- Invite, resend and reminder emails: upstream added the hidden-sender-details wording and the new-account warning (`newAccountWarningSenderEmail`). Both sit next to the Brite `senderName` prop; an allowlisted envelope sender name still wins for the subject and default message.
- `duplicate-envelope.ts` and `create-document-from-direct-template.ts`: upstream content-field copy logic and the Brite sender-name and email-logo rules are both kept.
- `admin-user-created.tsx` uses upstream's `getEmailAssetUrl` with the Brite alt text.
- The new-account warning and "disable the sender when a recipient reports them" are Documenso cloud only (`IS_DOCUMENSO_CLOUD`, or `NEXT_PRIVATE_SHOW_NEW_ACCOUNT_EMAIL_WARNING=true` for the warning). Leave that env unset.
- Database: upstream adds 6 migrations dated before the two Brite migrations (`20261109140858`, `20261116215647`). `prisma migrate deploy` applies them out of order without error (checked against a database migrated with `v2.14.0-brite.10`). Two of them lowercase `User.email` and `Recipient.email`; a user whose email differs only by case from another user's is left as is and must be merged by hand. Rolling back to a `v2.14.0-brite.*` image leaves the new tables and lowercased emails in place.
- `packages/app-tests/visual-regression/content-alignment-pdf-4.png`: regenerated. Upstream's new content-image test draws `packages/assets/logo.png`, which is the Brite logo here (change 2), so the upstream reference showed the Documenso logo. The new reference is the page CI rendered (identical bytes in 5 runs); placement, sizes and rotations match upstream, only the logo differs. Regenerate it again if the Brite logo asset changes.

### 14. Owner rejection notice follows `recipientSigned` (SS-216)

- `packages/lib/jobs/definitions/emails/send-rejection-emails.handler.ts`: the "Rejected by <recipient>" email to the document owner is sent only when the envelope's `recipientSigned` email setting is on. Upstream sends it whenever `recipientSigningRequest` is on and has no setting for it, so an envelope with every owner email turned off still mailed the owner.
- The confirmation email to the recipient who rejected is unchanged, and so is the `DOCUMENT_REJECTED` webhook (sent by the seal job, not by this one).
- Default behavior is the same as upstream: `recipientSigned` defaults to true. A user who turns off "email the owner when a recipient signs" in the app now also gets no rejection notice.
- Rationale: Brite envelopes are created with an API token, so the "owner" is the token's user and not the person who sent the document. doc-composer turns the owner emails off on every envelope (`recipientSigned`, `ownerDocumentCompleted`, `ownerRecipientExpired`, `ownerDocumentCreated` sent as false at distribute) and teams follow signing in Brite or in the Brite Sign app.
- Tests: `jobs/definitions/emails/send-rejection-emails.handler.test.ts` (mocked Prisma and mailers).

### 15. See-through field boxes (SS-355)

- `packages/ui/lib/recipient-colors.ts`: `DEFAULT_RECT_BACKGROUND` goes from 95% white to 20% white, so a signer can read the document text under a field box. The coloured border is unchanged. The small checkbox and radio controls stay solid.
- `packages/ui/lib/field-root-container-classes.ts`: `bg-white/90` goes to `bg-white/20`. The v2 signing page reads the box colour from this class, so it is the value signers see.
- The finished PDF is unaffected: it never drew the box.
- Test: `packages/lib/universal/field-renderer/field-rect-background.test.ts`.
- Rationale: on some contracts the signature box hid part of the terms being signed.

### 16. Signing page: field colors on load, larger zoom bar with Next Field and checkbox placeholders (SS-221)

- `apps/remix/app/components/general/envelope-signing/envelope-signer-page-renderer.tsx`: a field's outline color no longer waits for "Next Field". From page load a required field that still needs action is orange and every other field is green: optional fields and completed required fields. A required field turns green when the signer completes it and orange again when the signer clears it. Read-only fields stay grey. `isValidating` (the `data-validate` state that custom embed CSS can style) still only turns on after "Next Field", as upstream has it.
- `apps/remix/app/components/general/envelope-signing/envelope-signer-field-progress.tsx` (new): the "fields remaining" count and the "Next Field" / "Complete" control as one component. `envelope-signer-header.tsx` renders it in place of its own copy and the floating toolbar renders it too (`EnvelopeSignerToolbarFieldProgress`), so the two places cannot drift. The toolbar copy is `aria-hidden` and out of the tab order: it is a pointer shortcut and the header stays the single accessible control. A second button with the same role and name would also break every upstream E2E test that clicks "Complete" or "Next Field" by name, at each upstream merge.
- `apps/remix/app/components/general/pdf-viewer/pdf-viewer-toolbar.tsx` and `envelope-pdf-viewer.tsx`: the toolbar takes optional `children` (`toolbarContent` on the viewer) and renders them after a divider. No other toolbar markup changed.
- `apps/remix/app/components/general/document-signing/document-signing-page-view-v2.tsx`: passes the progress component as `toolbarContent` and makes the bar larger with classes on `toolbarClassName` only (more padding, 20px icons, `text-sm`). The editor toolbars are unchanged. Like upstream, the bar is hidden below the `lg` breakpoint, where the mobile widget has the same control.
- `packages/lib/server-only/pdf/helpers.ts`: `parseFieldMetaFromPlaceholder` gives a checkbox placeholder that carries any property one unchecked option (`FIELD_CHECKBOX_META_DEFAULT_VALUES.values`). A placeholder cannot list options, so `{{checkbox, r1, required=false}}` (what the Brite Sales templates use) made a field with no options: the signing page drew the field outline with no box inside and a click did nothing. `{{checkbox, r1}}` with no property was already fine because it takes the default meta. Fields created before this change keep their stored meta, so templates and documents made earlier must be created again to get the box.
- Tests: `packages/app-tests/e2e/envelopes/envelope-signer-field-states.spec.ts` (colors on load, toolbar and header in sync, checkbox from a placeholder) and `packages/lib/server-only/pdf/helpers.test.ts`.
- Rationale: signing page review by Mikel Bitson on 2026-12-01. Radio placeholders have the same gap and are not changed here.
