# GharList: Home Grocery

A shared grocery list for your home, installable on Android and iPhone as a PWA.
Everyone in a Home sees the same lists in real time, ticks items off as they shop,
and can check Amazon and Flipkart prices before buying.

Built with React + Vite + TypeScript and Tailwind CSS. Firebase provides Auth, Firestore
and Cloud Functions; the web app is hosted on Vercel.

## What works today

- **Google sign-in** (Firebase Auth). Phone OTP can be added later.
- **Homes**: create a Home, switch between several from the top bar, invite family
  with a 6-character code (single use, valid 48 hours) shared via WhatsApp, join by code,
  leave a Home. Roles: owner, admin, member, viewer.
- **Lists**: several lists per Home (Weekly, Monthly, Party) with progress bars;
  rename, delete, share as text.
- **Items**: quick-add that understands `2 kg onion`, `milk 1 l`, `6 eggs`; Indian units
  (kg, g, l, ml, packet, dozen, bunch); auto category with aisle-order grouping; brand note;
  who added and who bought; tick syncs to everyone instantly; shopping mode.
- **Offline**: Firestore offline persistence plus a service worker, so the list works
  in a basement supermarket and syncs later.
- **Install**: install prompt on Android, Share > Add to Home Screen guide on iPhone.
- **Auto-close**: a list marks itself completed once every item is bought, moves to a
  Completed section, and reopens if an item is unticked or added. "Shop again" unticks all.
- **Match a bill to a list**: inside a list, tap 🧾 and upload the bill (photo or PDF).
  Gemini reads it, items found on it are ticked as bought with the price paid, and anything
  not found is shown so you can pick the bill line or tick it by hand.
- **Price check**: per item, opens Amazon.in and Flipkart search.
- **Prices near you**: when a bill is saved, its prices are shared with other homes in the
  same pincode. Adding an item shows what nearby homes paid, shop by shop. Homes without
  a pincode neither share nor see these prices.

## Coming next

1. Invoice upload for SPAR, DMart and local shops, with OCR and a review screen.
2. Purchase history and a household price book.
3. Compare screen with Amazon, Flipkart and last price paid offline side by side.
4. Live Amazon and Flipkart prices once affiliate API access is approved.

## Project layout

```
src/
  lib/          Firebase setup, types, quick-add parser, price links
  context/      Auth and active-Home state
  services/     Firestore reads and writes (homes, lists, items)
  components/   Layout, bottom sheets, install banner
  pages/        Sign in, onboarding, lists, list detail, prices, Home settings
functions/      Cloud Functions (joinHome), region asia-south1
firestore.rules Security rules: data is readable only by members of its Home
firebase.json   Firestore, Functions and emulator config
vercel.json     Vercel hosting: SPA routing and service worker caching headers
```

### Data model

```
users/{uid}
homes/{homeId}                 name, city, pincode, ownerUid, memberUids[], members{uid: {role, displayName}}
homes/{homeId}/lists/{listId}  name, createdBy, createdAt, closed, closedBy, closedAt
  items/{itemId}               name, quantity, unit, category, note, checked, addedBy, checkedBy
invites/{code}                 homeId, createdBy, expiresAt, usedBy
communityPrices/{pincode}/items/{homeId}_{item}_{shop}
                               name, unitPrice, unit, storeName, date, homeId, uid, purchaseId
admins/{uid}                   email, name (who can open /admin; created by hand, never by the app)
```

Clients can never add themselves to a Home. Joining goes through the `joinHome`
callable function, which checks the invite code.

## Setup

Requires Node 22+ (Node 24 recommended; the Firebase SDK's engines field asks for it).

```bash
npm install
npm --prefix functions install
```

### 1. Create the Firebase project (one time)

1. In the [Firebase console](https://console.firebase.google.com/), create a project.
2. **Build > Authentication**: enable the **Google** provider.
3. **Build > Firestore Database**: create a database in **asia-south1 (Mumbai)**.
4. **Project settings > General > Your apps**: add a **Web app** and copy its config.
5. Cloud Functions need the **Blaze (pay as you go)** plan. At family scale the cost is
   close to zero; set a budget alert under Billing.

### 2. Local config (never committed)

```bash
cp .env.example .env.local        # fill in the web app config values
cp .firebaserc.example .firebaserc # set your project id
```

`.env.local` and `.firebaserc` are git-ignored.

### 3. Run locally

Against the local Firebase emulators (no real project needed, includes a test sign-in):

```bash
# terminal 1
npm --prefix functions run build
npx firebase-tools emulators:start --only auth,firestore,functions --project demo-home-grocery

# terminal 2: with VITE_USE_EMULATORS=true and VITE_FIREBASE_PROJECT_ID=demo-home-grocery in .env.local
npm run dev
```

Against your real Firebase project: set `VITE_USE_EMULATORS=false` and run `npm run dev`.

To try it on your phone on the same Wi-Fi: `npm run dev -- --host`, then open the shown
network address. (Install as an app needs HTTPS, so use the deployed site for that.)

### 4. Deploy

**Web app on Vercel.**

1. In [Vercel](https://vercel.com/new), import the `home-grocery` GitHub repo. Vercel detects
   Vite and uses `vercel.json` (build `npm run build`, output `dist`).
2. Under **Settings > Environment Variables**, add every `VITE_FIREBASE_*` value from
   `.env.local` (leave out `VITE_USE_EMULATORS`, or set it to `false`).
3. Deploy. Every push to `main` deploys to production, and every PR gets a preview URL.
4. In Firebase, **Authentication > Settings > Authorized domains**: add your Vercel domain
   (for example `home-grocery.vercel.app`). Preview URLs change per PR, so add one there
   only if you want to sign in on a preview.

Firebase web config values are not secrets (security rules protect the data), but keeping
them in environment variables keeps them out of the repo.

**Backend on Firebase** (rules and functions; the Vercel app talks to these):

```bash
npx firebase-tools deploy --only firestore,functions
```

Then open your Vercel URL on your phone and add it to the home screen.

## Admin reports (`/admin`)

`https://<your-site>/admin` is a separate, read-only reports area: homes, users, lists
(active, completed, empty), popular items, categories, bills by month, top stores, and
community price data across homes. It uses its own email/password session, separate from
the household Google sign-in.

To add an admin:

1. **Firebase console > Authentication > Sign-in method**: enable **Email/Password**.
2. **Authentication > Users > Add user**: enter the admin's email and password. Copy the
   new user's **User UID**.
3. **Firestore Database > Start collection** `admins`. Set the **Document ID** to that
   UID (it must be the UID, not the email) and add a field such as `email` (string).
4. Deploy the rules so admins can read across homes: `firebase deploy --only firestore:rules`.

To remove an admin, delete their `admins/{uid}` document. Clients can never write to
`admins`, so nobody can make themselves an admin from the app.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type check and production build (with service worker) |
| `npm run preview` | Serve the production build |
| `npm run lint` | oxlint |

## Bill scanning (free Gemini)

Bill scanning calls Gemini through Firebase AI Logic with the **Gemini Developer API**
backend, which is free on the Spark plan (rate-limited, no card needed). Firebase
requires App Check for it, so set up the free reCAPTCHA v3 provider once:

1. Create a **reCAPTCHA v3** key at https://www.google.com/recaptcha/admin/create.
   Add your Vercel domain(s) and `localhost` as domains.
2. Firebase console > **Security > App Check > Apps** > your web app > **reCAPTCHA**:
   paste the **secret key** and save.
3. In Vercel > Project > Settings > Environment Variables, add
   `VITE_RECAPTCHA_SITE_KEY` = the **site key**, then redeploy.
4. Local dev: run once, copy the debug token App Check prints in the browser console
   (or make one in **Manage debug tokens**), and put it in `.env.local` as
   `VITE_APPCHECK_DEBUG_TOKEN`.
