# Road to Thiès

A personal retirement notebook and transition calculator. Choose a topic, write freely, and add your own topics. There are no task checklists or completion scores.

The public app starts with blank or zero personal balances, no personal project or debt records, and no personal notes. All entered data is stored locally in your current browser. No backend, account connection, tracking or cross-device synchronization.

## Dictate notes

In the notebook, choose English or French, click Dictate, and allow microphone access. Use Stop to finish. Recognized text is appended and automatically saved just like typed notes. Speech recognition depends on browser support and microphone permissions (try Chrome or Edge). The browser may send audio to its recognition service; the app stores text only. If the browser feature is unavailable, click the note and use your operating system’s voice typing (Windows: Win + H).

## Run locally

Use Node.js 22 or later. No external packages are required.

```sh
npm test
npm run build
```

Open dist/index.html directly in your browser.

## Manual Vercel deployment

Import this repository as a new project. Use branch main and the checked-in vercel.json with framework preset Other. The build command is `node build.mjs` and output directory is `dist`. No environment variables or secrets are necessary.

The hosted app starts blank for each visitor; their data remains in their browser. Use a password or deployment protection if you want to restrict access to the app itself.

## Transfer your existing private plan

On the existing private planner, open Plan files → Save JSON backup. In the new app, open Plan files → Load JSON backup. This imports the actual financial values and saved notes locally. Verify the age-59½ month in 401(k) settings (older backups use the original model month). The backup contains personal information: do not upload it to GitHub or share it publicly. Keep a private backup when using multiple devices.

The app is a monthly estimate. Exact withdrawal eligibility, taxes, and the availability of benefits are not guaranteed.
