# Drawarium

Draw a fish on paper, scan it, and watch it swim in a 3D aquarium on the TV.

Drawarium is a family aquarium filled with the fish you make. Draw one on screen or photograph a paper drawing, and it joins a live tank that every connected screen shares.

**Status:** personal project, nearly finished.

## What it does

- **Scan:** finds the fish in a photo and removes the paper around it. White details inside the outline, such as eyes, stay.
- **Draw:** create a fish in the browser. An app for iPhone, iPad and Android is in progress in `apps/mobile`.
- **Swim:** a 3D tank in Three.js. Fish cruise, idle, turn and chase food.
- **Introduce:** a new fish drops in from the surface and swims up to the glass, while the TV shows its name and who drew it.
- **Play:** the phone is a remote for the TV. Tap the water to drop food in the same place, or tap a fish: shy ones dart away, brave ones swim up to the glass.
- **Listen:** quiet water, bubbles, and a splash when you feed the fish. The app makes the sounds itself, so there is nothing to download, and each theme can have its own.
- **Wind down:** in evening mode the light fades to sunset and the fish slow down, so the aquarium can stay on the TV.
- **Invite:** let guests in, and the TV shows a code. Whoever scans it can feed the fish and draw one, without an account. Turning guests off ends the code.
- **Try:** the home page is a living aquarium. A visitor can draw a fish and see it swim before creating an account, and the fish moves into their first aquarium.
- **Share:** pair a TV with a QR code. The owner can pause or revoke each display.

## How it is built

| Part                       | Technology                                       |
| -------------------------- | ------------------------------------------------ |
| `apps/web`                 | React, Vite, Three.js                            |
| `apps/admin`               | The owner's admin, a site of its own             |
| `apps/api`                 | Fastify, Socket.IO, Better Auth                  |
| `apps/mobile`              | Expo, React Native: the site plus phone features |
| `packages/database`        | PostgreSQL, Prisma                               |
| `packages/aquarium-engine` | How fish move, separate from how they are drawn  |
| `packages/drawing`         | Shared drawing tools                             |
| `packages/types`           | Shared types                                     |

### Decisions worth knowing

- **The scan fills inward from the edges** of the photo and stops at the drawn outline. Removing everything white would be simpler, but it would erase the eyes.
- **A bad scan fails with advice.** If there is no clear outline, the app explains how to retake the photo.
- **A TV has its own session.** It never holds the owner's login.

## Run it locally

You need Node.js 24, pnpm 10 and Docker.

```bash
pnpm install
docker compose up -d
```

Create `packages/database/.env` and `apps/api/.env` with the local database address:

```
DATABASE_URL=postgresql://aquarium:aquarium_dev@localhost:5434/aquarium
```

Then prepare the database and start everything:

```bash
pnpm --filter @aquarium/database db:generate
pnpm --filter @aquarium/database db:deploy
pnpm dev
```

The API listens on port 3001, the website on 5173 and the admin on 5174.

To open the site from a TV or phone on your home network, add your computer's address to `apps/api/.env`:

```
WEB_URL=http://localhost:5173,http://YOUR-COMPUTER-IP:5173
```

## Production

`apps/web/server` serves the built site and forwards API requests to `API_PROXY_TARGET`. Set the same long random `PROXY_SECRET` on the web and API services. The web server uses it to tell the API each visitor's address, so that rate limits count visitors separately. Without it, everyone using the website shares one limit.

The admin is a service of its own: build it with `pnpm --filter @aquarium/admin build`, start it with `cd apps/admin && exec node server/start.ts`, and set `API_PROXY_TARGET` and `PROXY_SECRET` as for the website. Add its address to `WEB_URL` of the API, or signing in is refused. It has to be rebuilt when `apps/web` or `packages` change too.

## Sign in with Google

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` for the API. Without them, the button is not shown. In the Google Cloud console, the client is a web application with one redirect address: `BETTER_AUTH_URL` followed by `/api/auth/callback/google`.

## Sign in with Apple

Set these for the API. Without them, the button is not shown.

- `APPLE_SERVICES_ID`: the id of the website at Apple. Its return address is `BETTER_AUTH_URL` followed by `/api/auth/callback/apple`.
- `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY`: a key made for Sign in with Apple, and everything in its `.p8` file.

The iPhone app is known by its bundle id, which must have Sign in with Apple turned on at Apple. When somebody deletes their account, the API also ends the sign-in at Apple.

## Error alerts

The website, the TV page and the API report unexpected errors to the API at `/api/error-reports`. It removes emails, ids and typed text, groups equal errors, and writes them to the log.

To get them by email, set `ERROR_ALERT_EMAIL` for the API. It uses the same mail settings as the sign-up emails. The same problem is emailed at most once a day.

## Feedback

Anyone can write to the site's owner at `/feedback`. The message is emailed to `OWNER_EMAIL`, or to `ERROR_ALERT_EMAIL` if that is not set, and is not stored. At most 30 are sent a day, so that spam cannot use up the emails that sign-ups need.

## Visitor numbers

The website counts visits, new fish and new accounts by where the visit began, for example a shared fish or a coloring page. The database keeps one total per day and nothing about the visitor: no cookie, address or device.

The site's owner sees them in the admin. The owner is the account with the confirmed address in `OWNER_EMAIL`, or in `ERROR_ALERT_EMAIL` if that is not set.

## Admin

`apps/admin` is where the site's owner looks after the site: families, shared fish, payments, packs and visitor numbers. It is a site of its own, and the website has no admin pages. It uses the components, pictures and server of `apps/web`.

- **Only the owner gets in**, with the email and password of their Drawarium account. An owner who signs in with Google or Apple gets a password at `/forgot-password` on the website. The API answers 404 to everyone else under `/api/admin`.
- **The sign-ins are separate.** The website's server does not pass on requests under `/api/admin`, and the admin's server refuses requests from pages of other sites, the website included.

- **Families:** find an account, block it or delete it. Blocking deletes nothing except the TV pairings: it signs the family out, stops new sign-ins, and pauses their shared links and guest codes. Deleting asks for the owner's password.
- **Drawings are private.** A family's fish are loaded only when the owner presses a button, and the Privacy page says when that may happen. Fish that a family shares with a link are listed on their own page.
- **Payments:** see every payment for a pack and refund it within 14 days.

## Packs and payments

Some themes, animals and decorations are in packs. Only the site's owner sees them; for everyone else everything is free.

The owner makes packs in the admin: the name, the price, what is inside and whether it is in the shop (`/shop`). What is in a pack that is not in the shop is held back from people who see packs. What is in no pack is free.

A pack is put together from themes, animals and decorations that are in the code. A new one of those needs a deploy first, and is free until it is in a pack.

Packs are paid for on Stripe's page, in test mode only: the API ignores a key that is not a test key. To set it up, use a Stripe sandbox:

1. Turn on Managed Payments, which makes Stripe the seller. To test without it, set `STRIPE_MANAGED_PAYMENTS=off` for the API.
2. Add a webhook endpoint with the website's address followed by `/api/stripe/webhook` and the events `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `charge.refunded`.
3. Set `STRIPE_SECRET_KEY` (`sk_test_…`) and `STRIPE_WEBHOOK_SECRET` (`whsec_…`) for the API.

Without both keys, the owner gets packs for nothing. `WEB_APP_URL` is where people return to after paying.

## Drawings storage

The API keeps every drawing twice: in `STORAGE_DIR` on its disk and in an S3-compatible bucket. If the disk loses a drawing, it is read from the bucket. Drawings the bucket lacks are copied to it when the API starts, and then daily.

The bucket is optional. To use one, set `DRAWINGS_BUCKET_ENDPOINT`, `DRAWINGS_BUCKET_NAME`, `DRAWINGS_BUCKET_ACCESS_KEY_ID` and `DRAWINGS_BUCKET_SECRET_ACCESS_KEY` for the API. `DRAWINGS_BUCKET_REGION` defaults to `auto`. Set `DRAWINGS_BUCKET_URL_STYLE=path` if the server does not support bucket names in the host.

## Checks

```bash
pnpm test
pnpm typecheck
pnpm build
```

GitHub Actions checks formatting, types, unit tests and the builds of the website and the admin on every pull request.

## The phone and tablet app

`apps/mobile` shows the site in its own window and adds what a phone does better: tabs, the camera, sharing, printing, and Google sign-in through the phone's browser. The site and the app talk through `apps/web/src/lib/phone-app.ts` and `apps/mobile/src/bridge.ts`.

```bash
cd apps/mobile
EXPO_PUBLIC_SITE_URL=http://localhost:5173 pnpm ios
```

Without `EXPO_PUBLIC_SITE_URL` the app opens drawarium.app. Expo makes the `ios` and `android` folders from `app.json`, so they are not in the repository.
