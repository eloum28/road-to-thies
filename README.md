# TM Home

[Open TM Home](https://tm.gestionimo.com/) for shortcuts, the daily agenda and workspace search. Direct links to [Notebook](https://tm.gestionimo.com/#roadmap), [Calendar](https://tm.gestionimo.com/#calendar), [My Budget](https://tm.gestionimo.com/#budget) and [My apps](https://tm.gestionimo.com/#apps) still work. Use **Web** for a separate Google search. Workspace queries stay in the app. Voice transcription depends on the chosen mode.

Select either city name on Home to change that clock and weather panel. Quick choices include Shrewsbury, Thiès, New York and Casablanca. Search by name for other cities and check the region and country before choosing. The date at the top follows your device. The right clock shows the time difference from the left, and each clock shows its local date when different from your device. Select a temperature for the five-day forecast, wind, humidity and daylight hours. The droplet shows the highest hourly chance of precipitation that day.

City choices sync independently in the same PIN-protected Home settings as shortcuts. Reload older tabs before changing shortcuts so they preserve the new settings. The hosted app uses [Open-Meteo](https://open-meteo.com/) for city searches (GeoNames) and checks forecasts every 15 minutes while Home is visible. Only the city search term goes to the geocoder. The forecast uses city-centre coordinates and time zones. If the server returns a provider error, the browser retries the forecast directly with Open-Meteo without cookies or a referrer. No device location permission is needed. The desktop copy supports the offline quick choices and clocks.

Sign in with the same account on the new domain. Each domain has its own session and guest storage. The old domain provides a link to the corresponding section so you can sync or back up local edits before moving. The link never carries login parameters.

Use **Customize** to choose shortcuts, add public HTTPS destinations and edit your own links. Select **Add several** to paste a list with one name and address per line. For banks, use the official public site and check the displayed domain before signing in. The eye beside **Up next** toggles calendar titles. No bank balances appear on Home.

Signed-in links and visibility preferences use the separate `home-links` row of the existing account-scoped workspace table. Older app clients keep their original `workspace` row. Legacy guest shortcuts stay in the current browser. They are separate from the plan and its JSON export.

Open **My apps** at `#apps` to pin shortcuts and customize HTTPS addresses. Legacy guest preferences stay in this browser and are separate from signed-in preferences. For cloud setup, apply `supabase/workspace.sql`. The workspace uses its own account-scoped record and reconciles pending fields against newer revisions. Linked apps still manage their own records. Road to Thiès remains available in the sidebar.

## Voice search

On the hosted workspace, tap the microphone beside **Search**. **Auto · EN / FR** detects one language per search. Allow the initial download (about 66 MB) and microphone access. If setup takes more than eight seconds, tap **Speak** once the model is ready. Wait for **Listening**, speak a short phrase, then pause. Select a match or edit the transcript. The language setting is independent of notebook dictation. Transcription does not translate notes.

Auto downloads pinned, integrity-checked [Transformers.js 3.8.1](https://www.npmjs.com/package/@huggingface/transformers/v/3.8.1) runtime files from jsDelivr and [multilingual Whisper Tiny](https://huggingface.co/onnx-community/whisper-tiny) weights from Hugging Face. The browser caches these public assets when possible. Clearing site data or storage eviction may require downloading them again. Audio is processed locally in a worker. Search recordings and queries are never added to the plan. The regular English and French modes use browser speech recognition and may send audio to a speech service after consent. Those modes and typing remain available if Auto is unsupported.

## Road to Thiès

A personal retirement notebook and transition calculator. Choose a topic, write freely, add your own topics, and use Rename beside the selected topic’s heading to change its name. The notebook stays free-form. Use Calendar for dated events and readiness progress.

The hosted app requires an existing TM Home account. A signed-out browser shows sign-in before loading the workspace. Offline desktop copies continue to use local storage. No personal data is committed to GitHub.

Choose a topic, then select **Color & emoji** beside **Rename**. Pick a color, choose an emoji or paste your own, and select **Save**. Choose **Default** to clear the color, **Remove emoji** to clear the symbol or **Reset** to clear both. The preview changes immediately. Only Save changes the topic. The title, notes and linked calendar entries stay the same.

To remove a topic, select it and choose **Delete** beside **Rename**. Check the topic name, then confirm with **Delete topic**. This permanently removes its document, attachments and Freeform page. Linked events stay on the calendar. Refresh older tabs before editing on another device.

Choose **Focus** next to a topic title to fill the window with that note. You can type directly in the document. Use **−** and **+** to adjust text from 80% to 200%, or select the percentage to return to 100%. Zoom only changes the view. Open **Tools** for formatting, dictation, attachments or Freeform. Select **Exit focus** or press **Esc** to return to the topic list.

## Notebook tables

In **Document**, select a cell and choose **Edit table** above the note. You can also type directly in a cell. In Focus, **Tools** opens the toolbar.

Choose **Full screen** beside **Edit table** or inside the table editor to fill the browser window. The formula bar, column letters and row numbers stay visible as you scroll. Use **Tab** to move across and **Enter** to move down. Hold **Shift** to reverse direction. **Esc** or **Exit full screen** returns to the smaller editor with your draft intact. Choose **Save table** or **Insert table** to update the note.

- **Make table** opens a blank grid. To convert selected lines into cells, select the lines first and set **Cells per row**.
- **Math table** starts with quantity times unit price and a total. Any table supports formulas. Select a cell and type `=B2*C2` or `=SUM(D2:D5)`. **Calculate** offers sums, averages, minimums, maximums and counts. Formulas use cells in the same table. Error labels flag invalid references, division by zero and circular references.
- **Drag to fill** using the green square at the bottom right of a formula cell. The dashed preview shows which rows will change. One row down, `=B2*C2` becomes `=B3*C3`. Use `$C$2` to keep a reference fixed. Dragging a block repeats its rows below the selection.
- **Select a range** by dragging across cells, holding Shift while clicking the last cell, or using Shift with the arrow keys. On touchscreens, tap the first cell, **Select range**, then the last cell. Choose **Fill down** or press **Ctrl+D** to copy the top row through the selection. The editor asks before replacing existing values. **Undo fill** reverses the last fill before you make another edit.
- Add rows above or below a cell, add columns on either side, or delete a row or column. Drag the divider beside a column letter or change **Width**. To paste a block of spreadsheet cells, start in the upper left cell of a large enough grid.
- Choose **Insert table** or **Save table** to apply the draft. **Undo** reverses one applied edit. Formulas and widths stay with the note. The grid editor handles up to 38 columns and 2,000 cells within the note's existing 20,000-character limit.

## Freeform notes

In **Notebook**, open a topic and select **Freeform**. With **Text** selected, tap anywhere to type, including on a picture. Drag the picture itself to move it. Drag the arrows to move a text box or the lower corner to resize it. Use **Picture** to add an image, or paste one while the sheet is focused. In **Move**, drag pictures or text boxes to reposition them, or drag empty space to scroll. Use **Focus** for more writing space. Freeform keeps its own zoom controls for the whole sheet.

Choose **Pen** to write with a stylus or mouse. **Smoothing** starts at **Balanced**. Choose **Strong** to steady shaky lines or **Light** to keep fine details and sharp turns. Pressure changes the line width on supported pens.

Freeform remembers your pen color, width and smoothing across notes and after reopening the app. These preferences sync with your TM Home account when signed in. Guest preferences stay in the current browser. Changes apply to new pen strokes and leave existing ink, text and highlighter settings alone.

**Highlight** and **Eraser** work over text and pictures. Erasing removes a whole ink stroke. Drawing tools ignore finger touches. Undo and redo apply to the current Freeform editing session.

**Document** opens the original rich editor with formatting, tables and dictation. Freeform displays that document under the ink and text boxes. Annotations stay at the same page coordinates when you change the document, so check alignment after edits that shift text. Workspace search includes typed boxes and picture names. Handwriting stays as strokes.

Refresh older TM Home tabs on both devices. Wait for **Synced to cloud** before switching devices, then open the same topic in the same account. Avoid editing on both devices at once. Freeform content is included in notebook backups and the desktop copy. When a legacy backup lacks Freeform data, matching topics keep their current page.

## Investment plan

Choose **Road to Thiès → Investment plan** or open `#invest`. Enter the amount already invested, the number of years and the annual return. The defaults are $100,000, five years and 6%.

The calculator estimates Zakat at 2.5% of the balance after each year’s return. By default you pay it separately. Turn on **Deduct from investment** to subtract Zakat each year. The remaining balance earns the next year’s return. **Year by year** shows the change in the invested balance, the closing balance and Zakat. Reset restores the original defaults, including separate payment.

The three inputs and your payment choice sync with your private plan and are included in JSON backups and desktop copies. Earlier budget settings remain in saved plans for compatibility and have no effect on this projection.

## Readiness calendar

Open **Calendar** or use `#calendar` to go straight to Today. The calendar runs from December 24, 2026 through December 31, 2099, independently of the financial plan. Use the month and year selectors to jump directly to a period. The timeline shows the move through May 2027, then June through December 2027 and six months at a time thereafter. Dates and optional times follow the device’s local calendar.

- **Today** shows the selected week, outstanding items from earlier dates, event notes and upcoming dates. Select **Weekly review** for the next seven days, pending follow-ups and events waiting on other steps.
- **Month** lets you select a date, drag an event to a new day on desktop or use **Move**. Dragging shifts its follow-up by the same number of days.
- **Timeline** groups events by area, falling back to the linked notebook topic. Progress counts completed events. Follow-ups never add to the overall total. Select an area to see its full list.
- **Schedule event** in a notebook topic opens a linked draft. You can also select text first. An event can include English or French dictation, links, photos and up to five files. Photos are resized. Documents are limited to 1 MB each. Large plans can reach browser or cloud storage limits.
- **Follow-up & prerequisites** links steps. Follow-ups show inside the calendar while the event is open. There are no background alerts. **Undo** restores recent changes on this device until the plan is reloaded or replaced.

Events are included in private cloud sync, JSON backups and the desktop copy. Loading an older backup without a calendar preserves current events. The database guard in `supabase/keep_calendar.sql` keeps older clients from dropping calendar data when they save notebook changes. Apply `supabase/keep_later_calendar.sql` before deploying the multi-year calendar. Later dates and their linked chains are stored in `notebook.calendarLater` so older readers can still open the original dates. Refresh older tabs to see the full list. Backups use a single combined calendar.

## Dictate notes

Tap **Dictate** in Notebook or the microphone next to **Event name** or **Notes** in Calendar. On supported browsers over HTTPS, **Auto · EN / FR** detects English or French for each phrase. Allow microphone access and wait for **Listening**. Pause for about a second when switching languages. Auto stops after two minutes of silence.

Tap **Stop** and wait for the last phrase before changing topics, switching tabs or closing the editor. Leaving early cancels unprocessed speech. Notebook text autosaves. Review the calendar draft and tap **Save** to keep it.

Auto processes audio on your device. The first use may ask to download about 66 MB of speech files shared with voice search. Dictated text follows your normal sync settings. You can also choose **English** or **Français** for both editors, independently of search. These manual modes use browser recognition, which may send audio to the browser’s speech service. If unavailable, use your device’s voice typing.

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

Signed-in users can only access their own row in the dedicated road_to_thies_plans table. The app uses the existing Office Move Supabase project, with a separate RLS-protected table and no changes to Office Move tables or Auth configuration. The SQL is documented in supabase/road_to_thies_private_sync.sql (already applied to the connected database).

## Account PIN

Sign in and choose **Customize → Account PIN → Set up PIN**. Pick 4–12 digits and save the one-time recovery code outside TM Home. To change or turn off the PIN, open **Customize → Change PIN** and enter the current PIN. Use **Forgot PIN?** on the lock screen to reset it with the code. A change or reset replaces the recovery code and revokes previous unlocks.

Use the on-screen keypad or your physical keyboard. Backspace removes one digit and Delete clears the selected entry. Use Next or Enter to move between entries. Only the email sign-in screen uses a browser password field. The keypad keeps each PIN in memory and displays dots. Recovery also supports pasting the saved code.

The PIN is optional. It protects the synced workspace, including direct links, after sign-in. An internet connection is needed to check the account when opening TM Home. Use the padlock to lock immediately. Auto-lock defaults to 15 minutes. With a PIN enabled, use **Customize → Auto-lock → Edit**. Pick a preset or enter a whole number from 1 to 120 minutes. Enter your current PIN and choose **Save auto-lock**. This changes the interval across the account while each device keeps track of its own activity. Shortening the interval can lock an idle device right away. Changing it preserves the PIN and recovery code. Other open devices check for changes about every 30 seconds while active and when returning to the app. Refresh old tabs on each device to load the new version. Each browser upgrades its local synced copies after unlocking. Resolve any device storage warning before leaving. Guest data, exported files, separate sites and copies on devices still running an old version have independent access.

For a fresh database, apply `supabase/account_pin.sql` once after the plan, budget and workspace tables, before deploying this client. The API checks the authenticated user and session. Restrictive policies supplement existing owner checks for the plan, budget and the two TM Home shortcut rows. Unlocks expire on the server. Each tab needs an in-memory lease to renew. The recovery code is generated on the server. PIN and recovery verifiers are stored in a private schema. A separate random account key encrypts the four browser caches using AES-GCM. It is retained after PIN removal so that earlier pending edits remain recoverable. This local protection does not provide end-to-end encryption of the cloud database.

## Sync across devices

1. Open TM Home in the new browser and sign in with the same TM Home email and password you use on your primary device. Each browser profile keeps its own session.
2. Enter your existing PIN when prompted. While signed in, opening the page again goes straight to the PIN prompt if one is set.
3. Wait for Synced to cloud. On each other device, sign in with the same account. A blank device loads the cloud plan automatically.
4. Changes save locally immediately and sync automatically online. The app checks for new versions every 15 seconds and when you return to it. If both devices edit the same plan before syncing, the app asks which version to retain rather than overwriting silently; download a device backup before resolving.

Cloud copies are scoped to the authenticated account by database row-level security. Signing out returns to the sign-in screen. Legacy browser drafts are preserved for the existing first-sync and conflict resolution flow. JSON backups are still supported.

## Transfer your existing private plan

On the existing private planner, open Plan files → Save JSON backup. In the new app, open Plan files → Load JSON backup. This imports the actual financial values and any included saved notes. If signed in, the import also syncs to your account. Verify the age-59½ month in 401(k) settings (older backups use the original model month). The backup contains personal information: do not upload it to GitHub or share it publicly. Keep a private backup when using multiple devices.

The app is a monthly estimate. Exact withdrawal eligibility, taxes, and the availability of benefits are not guaranteed.

## Jump to a verse in Nour

On phones, the first highlighted **Last Read** shortcut resumes your latest ayah. The magnifying glass in the header opens search. Enter a name or a reference such as **3:50**. Tap **×** in the header to return to your shortcuts. For these changes in a downloaded file, use **Offline → Download Nour-Quran.html** to get version 1.16.1 or later.

On the Quran home screen, swipe **Last Read** to see your ten most recent surahs, newest first. Tap a name and reference to return to the saved ayah. **History** shows the full list. **Quick Links** opens Al-Mulk, Al-Kahf, Ayatul Kursi (2:255) or Ya-Sin. Both rows work offline and appear in standalone downloads from version 1.14.0.

Tap the surah name at the top of any chapter, Tafsir or word-by-word view. The three wheels start at the verse you are viewing. Swipe, use a mouse wheel, tap a row or type into the fields. You can search by surah name in Arabic, English or French, or by number. Each wheel supports arrow keys, Page Up, Page Down, Home and End.

Enter a full reference such as **3:50** or **٣:٥٠** in the Surah field. You can also choose the surah and set **Ayah** in the middle column. The preview distinguishes verse numbers from page numbers. For example, 3:50 is on page 56. Choosing a different page selects the first ayah that starts there. A moving wheel stops when you touch another control.

Tap the button showing your destination, for example **Go to 3:135**. The selected ayah appears just below the toolbar, which shows the same reference. This works even for the first and last ayahs. **Go to Tafsir** opens your preferred commentary without moving your reading position. Close to return or choose **Read verse** to continue from that ayah. These controls also work offline.

## Text zoom in Nour

Place two fingers on the passage. Spread them to enlarge the text or pinch them together to shrink it. Arabic, word meanings and translations resize together. The toolbar and player stay the same size. A one-finger swipe still scrolls the page.

Nour remembers a separate zoom level from 75% to 400% for **Compact** and **Regular** on this device. With very large font settings, Nour limits character sizes so individual letters fit the screen. Open **Reading settings → Text zoom** to use **−** or **+**. **Reset** returns to 100% with your chosen font sizes. For a downloaded copy, use **Offline → Download Nour-Quran.html** to get version 1.19.1 or later.

## Audio in Nour

Tap the headphones in any surah. **Start Range** initially shows the ayah in the toolbar. **End Range** defaults to the last ayah of that surah. Choose the first and last ayahs to include, even across surahs. Select a **Reciter** and tap **Play**. To change your selection, tap the title on the mini player.

Nour highlights the whole playing ayah in green when timing is available. The highlight stays while paused and clears when playback stops. **Compact** uses tighter English spacing while keeping your selected text sizes.

For separate ayah recordings, Nour prepares the next selected clip during playback. It uses saved audio first and requests missing clips only when **Stream online** is enabled. A slow connection can still cause gaps. The reciter's pauses remain intact.

If a long ayah extends below the player, the text moves with the recording. Pausing stops the movement and seeking in either direction moves the text to the corresponding part of the ayah. Within a timed ayah the position is approximate, based on elapsed audio and the height of the text. Short passages stay still. For spoken English or French, Nour follows the matching verse translation when visible.

Swipe to read ahead until the next ayah. Pause and resume to return to the recitation sooner. The separate **Auto-scroll** speed control takes priority while active. For an older standalone file, download Nour 1.18.0 or later.

- For a full-surah MP3, the reader follows available timing marks. A missing mark leaves the reader at the last known ayah. Select **Play full surah** if a partial selection has no timing marks, or use Husary for individual ayahs.
- **Repeat Ayah** controls how many times to hear each ayah before moving on. **Repeat selection** controls how many times to play the whole passage. With both set to two plays, ayahs 2–3 play in the order 2, 2, 3, 3, 2, 2, 3, 3. **None** plays once. **Forever** continues until you stop it.
- **Advanced Settings** includes playback speed and access to the Reciter Library. Full-surah playback works with imported MP3s without any timing marks. **Resume** appears for whole surahs with a saved listening position.
- For a partial MP3, use **Advanced Settings → Ayah timings**. Seek to the start of an ayah and save its time. Mark the first ayah of your selection and the one immediately after the last. Use a mark at each intervening ayah for individual repeats. The start and end of the file are automatic. Manual marks override the built-in timings on this device.
- Open **Reciter** to search your recordings, regular recitations, Muallim, Mujawwad, Murattal and spoken translations. Tap the small play button to preview without changing your selection. Check **Set as default on this device** and tap **Done** to keep a voice for future launches. Leaving it unchecked keeps the existing default.
- In **Advanced Settings**, choose **Download selection** to listen offline. Keep the reader open until saving finishes. **Stream online** allows playback of missing recordings without saving them. The picker shows what is saved for the starting surah. Removal applies only to the named voice and surah. Existing Husary downloads and personal MP3s remain in place.
- **Mishary / Walk** pairs each Arabic ayah with its English translation before repeating or advancing. A download saves both voices. Manage these clips separately under Mishary Al-Afasy and Ibrahim Walk.
- **Full surahs only** means the source has no ayah boundaries in Nour. Choose whole surahs and repeat the selection. This applies to Husary Broadcast, Abdullah Al-Asmari’s Arabic commentary, German, Indonesian with Arabic, Italian, Korean and Russian. A full surah can be a large download, even with streaming enabled. Other catalogue entries use one recording per ayah. The Bangla source does not identify its speaker.

Browsing the catalogue and changing a default work offline. Preview uses a saved sample from the starting surah when possible, otherwise it requests the opening of Al-Fatihah. Streaming, previewing and downloading can disclose the requested recording and reference to the listed provider. Requests omit credentials and referrers. Imported MP3s, downloads and the audio default stay in this browser. Individual word playback uses the separate word recordings below.

Audio sources for personal study include [EveryAyah](https://everyayah.com/data/), [MP3Quran](https://mp3quran.net/), [QuranEnc](https://quranenc.com/), [QuranicAudio](https://quranicaudio.com/quran/122) and [Mualim](https://huggingface.co/datasets/zaibihsn/Quranic-Recitation-Data/blob/main/DATA_LICENSE.md) with credits to QUL by Tarteel, QuranicAudio and Quran.com. Internet Archive hosts the [Arabic commentary](https://archive.org/details/Mukhtasar_fi_Tafsir), [Italian](https://archive.org/details/il-nobile-corano-e-la-traduzione-dei-suoi-significati-in-SOLO-lingua-italiana-audio-mp3-cd) and [Arabic with Indonesian](https://archive.org/details/terjemahan-quran-30-juz-indonesia) recordings. The repository contains source references only. Recordings remain with their providers and rights holders. Availability and supported audio formats may vary.

The built-in timings use the [MP3Quran.net Muhammad Al-Faqih r1 catalogue](https://api.mp3quran.net/v4/recitations/muhammad-faqih/r1/surahs/1/ayah-timings) and public MP3 durations. The table includes 110 complete surahs. Surahs 37, 43, 53 and 54 require manual marks for partial playback. Boundaries use the midpoint of consecutive ayah gaps, rounded to 10 ms. The opening stays with the first ayah. Nour checks the reciter name and requires a duration difference under 250 ms. Recordings with matching lengths may still differ. Listen to the transition and adjust a mark if needed.

## Reciter Library in Nour

Tap **Headphones → Advanced Settings → Reciter Library** or open **Backups → Reciter Library**. For the built-in catalogue in a standalone file, use **Offline → Download Nour-Quran.html** to get Nour 1.16.0 or later. Use the same device and browser profile to keep access to locally saved recordings.

1. **Select a reciter.** Mohamad Fahiq is the initial default. On upgrade, any unnamed collection keeps its recordings and listening positions under this name. A collection already labeled for a different reciter stays separate. The upgrade leaves the original audio and track records in place.
2. **Add reciter** creates a separate collection. Give it a name, then use **Choose MP3s** or **Choose folder**. Select one reciter at a time. Browsers with folder support scan subfolders. If the files are in cloud storage, download them first or keep the file picker online until import finishes.
3. **Import** one complete MP3 per surah, with the surah number first, such as `001 - Al-Fatihah.mp3`. Review the destination, surahs and size before importing. Keep Nour open. You can repeat the import to fill gaps. Existing numbers are skipped within this collection. Other reciters can have the same surah numbers.
4. **Switch** using the reciter list. The surah stays selected and each voice resumes at its own saved time. If that voice has no recording for the surah, playback stops. **Set as default** chooses the reciter for future launches in this browser. Switching or renaming a reciter leaves all recordings intact.
5. Select a saved surah (✓) and press Play. Close the panel to read with the mini player. Tap the track title to reopen it. **Play next surah** continues with the same reciter when the next numbered recording is available. Individual words use their separate recordings.

Drag the mini player slider to preview a time, then release to jump there. With the slider focused, use the arrow keys to move five seconds at a time. The auto-scroll controls sit beside the player or above it on smaller screens. Pausing the recitation or moving the slider leaves auto-scroll running.

Turn on **Auto-scroll** in the reading toolbar. Drag its slider to change the reading speed immediately, from 6 to 102 pixels per second. The arrow keys adjust the speed by one, and the − and + buttons adjust it by six. Nour remembers the speed on this device. Pausing auto-scroll leaves the audio playing.

Nour stores MP3 copies, reciter names, the default selection and listening positions in this browser profile on this device. Anyone with access to that profile can listen. The app never uploads these files or includes them in sync, reading backups or the downloaded HTML. Notebook and the installed reader share the same storage in a browser profile. Import separately in a standalone file and on each other device. Keep the originals and test offline before travel. Browser cleanup and storage limits can remove local copies.

## Word details in Nour

Tap an Arabic word in an ayah, continuous reading, Tafsir or word-by-word study. You can also tap a gloss. The panel shows the surah, ayah and word number, followed by the color-coded word and its meaning. Lemmas and roots appear when recorded. Choose **More details** for the grammatical breakdown and relevant Tajweed rules. Close the panel to return to the same place.

Tap the speaker to hear a recording of that word. Tap again or close the panel to stop. Nour uses saved audio first. When a recording is missing, tapping the speaker while online requests that word from the audio host. No device voice is required. **More details → Device voice (approximate)** remains available separately. Its optional system fallback may send the word to a speech service.

Use **Offline audio → Download** to save the current surah, or choose another from the list. **Download all → Confirm** saves all 114 surahs (about 1.57 GB). Keep the reader open on Wi-Fi. You can pause and resume, including after an interruption. You can also manage downloads under **Backups → Offline word audio**. Removing audio leaves the book, reading position and bookmarks intact.

Audio stays in browser storage on each device. Notebook and the installed reader share audio in the same browser profile. For a standalone file, refresh Notebook, download version 1.11.0 or later, open the new file and save audio from inside it. Moving the file, clearing site data or using a different browser can make recordings unavailable. Before travel, reopen the reader in airplane mode and test a saved word. Use **Share** on a word to share or copy its details.

[QuranHive Word-by-Word Audio Dataset](https://huggingface.co/datasets/quranhive/quran_word_by_word_audio) — © [QuranHive](https://quranhive.com), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Report recording issues to qh@quranhive.com. Nour indexes the original recordings by position and applies the publisher’s corrected clips. Online requests to Hugging Face identify the requested audio. They omit cookies and the referring page. Audio downloads are independent of account sync.

The build fetches a verified, pinned copy of the [Quranic Arabic Corpus v0.4](https://corpus.quran.com/download/) by Kais Dukes. To build without network access, set `NOUR_QAC_FILE` to the path of the original `quranic-corpus-morphology-0.4.txt` with original line endings. The build checks its SHA-256 and round-trips the exact bytes, including both notices. The reader decodes one chapter at a time. Matching uses the corpus's extended Buckwalter notation and preserves the reader's Arabic text. Source links and notices are under **Sources & editions**.

## Studying a passage with ChatGPT

Choose **Ask ChatGPT** at a surah heading or in Tafsir. In verse view, use **ChatGPT** beside the bookmark. In continuous view, tap the verse number to open its menu. Choose **Analyze**, **Question** or **Go deeper**. Check the selected passage and preview before opening the link. Whole-surah prompts use the chapter name and verse range. Tafsir prompts include the commentary displayed in the reader.

Nour prepares the prompt on the device. It is excluded from bookmarks, history, exports and sync. Opening ChatGPT with a prompt may submit it immediately and put it in browser history. For a long prompt or if the link opens a blank chat, use **Copy** and paste the preview. You can prepare and copy while offline. Opening ChatGPT requires internet.

## Offline tafsir

Open **Tafsir** on any ayah and select **Al-Mukhtaṣar**, **Ma’arif al-Qur’an** or **Ibn Kathir**. Use **Make default** to keep that edition for future visits. The same choice is in **Settings → Default tafsir**. Switching books to compare a passage keeps your default. The two additional editions are in English. Al-Mukhtaṣar supports English, French and Arabic.

The reader shows the range when a commentary covers several ayahs. For 40 opening ayahs without a reliable Ma’arif entry, it labels the gap and displays Al-Mukhtaṣar. Study prompts use the displayed commentary and its source.

In verse view, open **Settings** and use **Translation size** just below **Arabic size**. The preview shows the Arabic and the translation together. The same control on the **Translation** tab changes the English and French lines under every ayah. **Tafsir size** controls the commentary, and word meanings have their own setting. Each size goes up to 100 px. A fresh download starts with your selected sizes and remembers later adjustments in the browser.

Choose **Offline → Update offline copy** in Notebook to upgrade an existing installation. Download a new standalone file to replace an older edition. A fresh file starts with the selected book, and remembers subsequent choices in its own local storage. Preferences stay local to your browser. Only bookmarks and reading positions sync. Keep the personal-use edition private.

### Compact reading

Open **Settings → Reading layout → Compact** and tap **Done**. Compact starts with word meanings under the Arabic, keeps the surah controls and settings in one row, and uses smaller text and tighter spacing. Adjust **Arabic size**, **Translation size** or **Word by word → Word meaning size** as needed.

Use the gear on the surah toolbar and choose **Regular** to restore your original sizes, reading mode and word display. Each layout remembers those choices on this device. Script, Tajweed, translation language and tafsir stay the same across layouts.

### Arabic script

In **Settings → Arabic → Arabic script**, compare the same word from 2:3 in **Madinah** (the default) and **Amiri**. Both fonts work offline. Changing the typeface keeps the verse text, Tajweed ranges and word meanings intact. Two combining signs in 11:41 and 12:11 require Amiri Quran, so the reader uses it for the two complete words. A new download inherits your choice and an existing local preference takes priority.

The static Nour Madinah font is adapted from [DigitalKhatt Madina v1.0.0](https://github.com/DigitalKhatt/madinafont/releases/tag/v1.0.0) by Amine Anane, distributed under the [SIL Open Font License 1.1](src/nour-madinah-OFL.txt). The offline file includes the license under **Sources & editions**. The optional [font preparation script](tools/nour-madinah.py) pins the upstream version and axes, retains the character map and default shaping, rounds the outlines to a 1,000-unit grid and names the derivative. The regular site build uses the bundled WOFF2 directly.

## Nour Quran offline

For a standalone file, open **Notebook → Nour Quran → Offline → Download Nour-Quran.html** while online. The same button is in the reader’s download menu above **Reading backup**. If the browser asks, choose **Save Nour-Quran.html**. Open the resulting file in a browser with local storage enabled. Read offline immediately or pair it for sync. **Export** saves reading data only.

Each download requests the current site release at `/nour/standalone.json` without using the browser or service worker cache. The browser assembles the file from that release and the verified book source, independently of reading records and sessions. An incompatible edition requires reopening the latest reader. For a new book edition, update the source digest and check the source markers in `build-nour-file.mjs`. Standalone software lives in the portable template and stylesheet. Each build derives its revision from the current inputs.

On each personal device, open **Notebook → Nour Quran → Offline → Enable offline** while online. Wait for **Available offline**, choose **Open offline reader**, then bookmark `/nour/` or install the reader from the browser. Use that shortcut when TM Home cannot unlock. Open it once without a connection before traveling. Clearing the site's storage removes the downloaded copy and any unsynced edits.

The downloadable HTML reader can also sync. From the file, choose **Offline ready → Connect to Notebook → Open Notebook**. Unlock TM Home and enter the six digits shown in your own file. Choose **Connect file** and return to the file. Repeat once per browser and file location. When closed, the file catches up on its next online launch. To move an existing copy, export a reading backup before moving it and import it if your new browser starts with an empty history.

The file generates a separate random device key. The approval link carries only the key's digest and a ten-minute expiry in its fragment. Notebook removes the fragment and requires a matching code and an unlocked session before enrollment. Only approve requests you initiated. Use **Disconnect** in the file to stop syncing that copy, or **Manage device access** in Notebook if a copy is lost.

**Full screen** expands Nour in place. **Exit full screen** returns to the previous size. **Back to Notebook** returns to the workspace, which still needs its usual connection and sign-in.

Anyone with this browser profile can read the offline copy and change its progress without a PIN. Bookmarks and reading positions sync on reconnect or when you next open Nour. Background sync is used when supported. Reading preferences stay on the device. Use **Offline → Remove from this device** after syncing to erase a local copy. **Manage device access** disconnects all enrolled readers from sync. It cannot remotely erase a saved copy.

For deployments, apply `supabase/nour_offline.sql` after the PIN and Notebook reader migrations. Serve the built `dist/nour/` directory over HTTPS at `/nour/` without redirects. Only the verified reader shell, manifest and icons are cached by this service worker.

## TM Budget in Notebook

Open **Notebook → TM Budget**, **My apps → Quick access → TM Budget** or the [Notebook budget link](https://tm.gestionimo.com/#tm-budget). Use **Back to Notebook** to return to the open note. The separate **My Budget** page is unchanged.

An owner’s Quick access bookmark enables the shortcut. Apply `supabase/tm_budget.sql` after the workspace and PIN scripts. The application release and its journal are provisioned separately in private account storage. The host verifies the pinned release before connecting its sandbox to the journal. A missing or damaged journal cannot be replaced by an empty one on launch. Concurrent edits use revision checks and each save has a retry identifier. If another device changes a balance, review the updated figures before saving again.

## What-If Calculator in Notebook

Open **Notebook → What-If Calculator** above the topic list, **My apps → Quick access**, or the [calculator link](https://tm.gestionimo.com/#what-if). All three open the same calculator in TM Home. Use **Back to Notebook** to return to the current document or Freeform sheet.

### Save and compare scenarios

The calculator keeps your current numbers and rows as **Original** before the first change. Experiment in **Working copy**, which saves automatically. Select **Save scenario**, give it a name and repeat for each alternative. Up to 20 named scenarios can be saved. Each one keeps its own amounts, row names, sections and reset defaults. Further edits only change the working copy.

Open **Compare** to see the net balance, change from Original, available funds, planned amounts and individual rows side by side. A positive change means a larger surplus or smaller shortfall. Highlighted cells differ from Original. A dash means a row is absent in that section. Use **Columns** to select the scenarios to show or **Only differences** to hide unchanged rows. Scroll horizontally on smaller screens.

Choose **Use copy** on Original or a saved scenario to load its rows and amounts into the calculator. Save the working copy first if you want to keep it. Confirming replaces only the working copy. A saved scenario can be renamed or deleted in **Compare**. Original stays protected, including when you use Reset.

### Edit rows and defaults

Edit amounts directly or with the sliders. Amounts save automatically. Select **Edit rows** to rename items, add rows, reorder with the arrows, change sections or delete items. Select **Save changes** to apply the edits, or **Cancel** to discard them. New rows start at zero. Moving a row keeps its amount and changes how it counts.

**Planned amounts** and **Other plans** both count toward total planned. The first subtotal includes only **Planned amounts**. Available funds equal **Starting funds** plus **Variables** minus **Deductions**. The result shows the surplus or shortfall.

To set new reset amounts, enter them, open **Edit rows**, check **Use current amounts as my reset defaults** and select **Save changes**. **Reset** asks for confirmation and restores those amounts while preserving row names, sections and order.

Wait for **Synced** before switching devices. Open calculators check for changes about every six seconds, when the tab regains focus and when it reconnects. Independent amount edits merge automatically. If the same amount or the row structure changed on both devices, choose which version to keep. Offline changes retry after reconnecting. Keep the tab open if device storage is unavailable.

The hosted button follows the matching Quick access bookmark. The host verifies the private HTML from `what-if-v1` against the digest in `src/what-if.js` and runs the editable controls inside its sandbox. Keep the release and personal settings out of this repository. Version 3 of `what-if-state` stores Original, Working copy and named snapshots together. Each plan retains the 14 original positions with null for the private release amounts. The layout references those positions or stable custom IDs, with additional amounts keyed by custom ID. Version 1 and 2 records and cached edits remain readable. Opening a calculator does not rewrite it. The state uses the same owner and PIN checks with revision-checked writes. Apply the `notebook_what_if_read_only` and `notebook_what_if_state_pin` policies before provisioning an account. Calculator edits never modify the plan or notes.

## Solar planner in TM Home

Open **Notebook → Solar planner** above the topic list, or use the linked solar shortcut under **My apps → Quick access**. Both open [the planner](https://tm.gestionimo.com/#solar) in the current unlocked tab. The standalone site keeps its own sign-in. Both views use the same revision-checked account record. Use Export backup and Restore backup to bring across edits saved only on the standalone origin.

The private release lives in the account's `solar-bundle-v1` row. Apply `supabase/solar.sql` after the workspace and PIN policies. To prepare a new release, run `node pack-solar.mjs /private/planner/dist /private/solar-ui.gz` with an output outside the repository. Review the source, provision its base64 gzip in the linked owner's protected row through the admin connection, and pin the corresponding SHA-256 in `src/solar.js`. Keep the private release and documents out of Git. The planner runs in a sandbox. Only the parent handles account access and device encryption. Locking or leaving the page closes the private channel.

## My Budget in Chrome

Open `#budget` or select **My Budget** in the sidebar. Use the same Road to Thiès login on each device. Signed-out budgets remain separate. If the account has no budget, **Copy browser budget** lets you explicitly bring in a guest copy.

In Android My Budget, select **Budget → Export**. In Chrome select **Import Android backup** and choose the exported JSON. Import replaces the current budget after confirmation. Export a backup first. Browser changes sync between signed-in devices. The standalone Android app remains offline and requires a manual JSON transfer. The plan backup and desktop snapshot do not include transactions. Use the budget's own Export button.

The budget has its own per-account table and revision checks, independent of notebook topics, planner, and calendar. Apply `supabase/my_budget.sql` once to new environments. Conflicting edits pause sync until a copy is chosen. The app polls while the tab is active and syncs when back online.

