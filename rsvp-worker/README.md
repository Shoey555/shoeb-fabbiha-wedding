# Shoeb & Fabbiha — private RSVP system

## Current status

The styled public RSVP page is at rsvp.html, but its Submit button is deliberately DISABLED until the private database is connected. rsvp-admin.html is an admin-only interface that also requires a deployed database and a secret token. The existing public wedding website still links to Joy.

The new system is separate from Joy and does not synchronize into Joy. It will replace Joy only after full testing and your approval.

## How the family headcount works

- One family response is stored in rsvp_households.
- Every full name entered produces one separate row in rsvp_guests.
- For Sohel Ahmed, Salima Begum, Shoeb Ahmed, Rajina Akthar and Raqib Ahmed, the count is exactly FIVE.
- A decline contributes ZERO attending people.
- Groom's side and bride's side have separate submitted, pending, and verified totals.
- Each side has a target capacity of 200. All new submissions are pending until approved.
- The same contact number and side cannot submit twice; this protects against accidental duplicate headcounts.
- The database saves a household and all named attendees transactionally.

## Cloudflare account setup

You need your own Cloudflare account for secure private storage. A public GitHub Pages repository is not a safe place for guests' personal data.

From a computer with Node.js installed:

1. Log into Cloudflare using: npx wrangler login
2. Create the database: npx wrangler d1 create shoeb-fabbiha-rsvp
3. Copy the new database UUID into rsvp-worker/wrangler.toml, replacing the placeholder.
4. Enter the rsvp-worker directory.
5. Apply schema: npx wrangler d1 execute shoeb-fabbiha-rsvp --remote --file=./schema.sql
6. Deploy the Worker: npx wrangler deploy
7. Create a private random admin secret of at least 32 characters and run: npx wrangler secret put ADMIN_TOKEN
8. Copy the Worker HTTPS URL into the empty window.WALIMA_RSVP_API_URL setting in the public rsvp-config.js file.
9. Test one five-person RSVP, a decline, and an attempted duplicate. Check private rsvp-admin.html counts and approval controls.
10. Delete the private test records and then, only when ready, change the live invitation's RSVP link to rsvp.html.

## Important security and privacy work before sharing

- Enable Cloudflare bot protection/rate limiting or server-verified Turnstile on the public RSVP submission endpoint.
- An Origin header and CORS checks are NOT bot protection.
- Keep the database UUID and public API URL in configuration only. Never publish your ADMIN_TOKEN or family/guest records.
- Use invitation codes or an approved guest list if you need hard enforcement of the 200 places per side. Submitted attendance is not the same as approved seating.
- Publish an appropriate privacy notice for guests' names, phone numbers, and optional special requirements; set a deletion date and backup/access policy.
- Secure your Cloudflare account with MFA; test the new form on iPhone Safari and Android before distributing the link.

Official Cloudflare instructions:
- https://developers.cloudflare.com/d1/get-started/
- https://developers.cloudflare.com/workers/wrangler/configuration/
- https://developers.cloudflare.com/d1/worker-api/d1-database/

## Guest-facing layout

Shoeb & Fabbiha, White Abbey Ballroom, Wednesday 31 March 2027; introductory thank-you; attendance yes/no; groom or bride side; family contact full name; exact guest count and one input per attendee; phone number; special requirements; and a final thank-you message after successful storage.
