# Road to Thiès

A personal retirement notebook and transition calculator. Choose a topic, write freely, add your own topics, and use Rename beside the selected topic’s heading to change its name. There are no task checklists or completion scores.

The public app starts with blank or zero personal balances, no personal project or debt records, and no personal notes. Without signing in, entered data stays in your current browser. Cloud sync is optional: sign in to save your plan and notebook to your private Supabase account record. No personal data is committed to GitHub.

## Dictate notes

In the notebook, choose English or French, click Dictate, and allow microphone access. Use Stop to finish. Recognized text is appended and automatically saved just like typed notes. Speech recognition depends on browser support and microphone permissions (try Chrome or Edge). The browser may send audio to its recognition service; the app stores text only. If the browser feature is unavailable, click the note and use your operating system’s voice typing (Windows: Win + H).

## Run locally

Use Node.js 22 or later. Pinned npm dependencies provide the Supabase client and build bundler.

```sh
npm ci
npm test
npm run build
```

Open dist/index.html directly for offline use, or serve dist over HTTPS (localhost is also supported) to enable sign-in.

## Manual Vercel deployment

Import this repository as a new project. Use branch main and the checked-in vercel.json with framework preset Other. The build command is `node build.mjs` and output directory is `dist`. No environment variables or secret keys are necessary: the checked-in configuration contains only the public Supabase project URL and publishable key.

The hosted app starts blank for each visitor. Signed-in users can only access their own row in the dedicated road_to_thies_plans table. The app uses the existing Office Move Supabase project, with a separate RLS-protected table and no changes to Office Move tables or Auth configuration. The SQL is documented in supabase/road_to_thies_private_sync.sql (already applied to the connected database). Use a password or deployment protection if you want to restrict access to the app itself.

## Sync across devices

1. Open the app on your primary device with your existing plan. Import your private JSON backup if needed.
2. Click Sign in to sync. Use your existing Supabase email/password account or create an account. A new account may need email confirmation; the shared project’s existing Auth settings determine whether signup and confirmation mail are available.
3. Wait for Synced to cloud. On each other device, sign in with the same account. A blank device loads the cloud plan automatically.
4. Changes save locally immediately and sync automatically online. The app checks for new versions every 15 seconds and when you return to it. If both devices edit the same plan before syncing, the app asks which version to retain rather than overwriting silently; download a device backup before resolving.

Cloud copies are scoped to the authenticated account by database row-level security. Guest data and account recovery copies remain local to the browser. Sign-out returns to any pre-existing guest plan; protect your device accordingly. JSON backups are still supported.

## Transfer your existing private plan

On the existing private planner, open Plan files → Save JSON backup. In the new app, open Plan files → Load JSON backup. This imports the actual financial values and any included saved notes. If signed in, the import also syncs to your account. Verify the age-59½ month in 401(k) settings (older backups use the original model month). The backup contains personal information: do not upload it to GitHub or share it publicly. Keep a private backup when using multiple devices.

The app is a monthly estimate. Exact withdrawal eligibility, taxes, and the availability of benefits are not guaranteed.
