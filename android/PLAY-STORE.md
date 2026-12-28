# MyClub on Google Play

MyClub is the fans' app. On first open a fan picks their team. The app then puts that team's crest and name on the home screen (in place of the MyClub icon) and opens the team's site full screen, as a Trusted Web Activity, so every change to a team's site reaches the app without a new upload. Teams packed in the app now: Mathaithi United.

Package name: `com.tukosoko.myclub`. Google Play never lets this change.

On iPhone this home-screen switch does not exist; there, fans install each team's site from Safari (Share, then Add to Home Screen), which gives the team's own name and crest.

## Adding a team

1. Put the team's crest (a square PNG, 512 x 512 or bigger, see-through background) in `android/teams/`, for example `android/teams/kirogo.png`.
2. Add the team to `android/teams/teams.json`: `id` (lower-case letters and digits, never changed later), `name` as fans see it, `site` (the team's web address, like `https://kirogo.tukosoko.com`) and `crest` (the file name).
3. Merge it. GitHub builds a new version with the team's icon, then sign and upload it as in step 1 below.
4. The team's site must serve `/.well-known/assetlinks.json` with MyClub's fingerprints. Team sites on the club server get it automatically from `ANDROID_SHA256` in `.env`.

Fans already on that team's site can use it in MyClub straight away after the update; the team's own home-screen icon comes with that update.

## 1. Build and sign

GitHub builds the app every time `android/` changes on `main` and attaches the unsigned files to the `android-build` pre-release. Sign it on the club server:

```
cd /var/www/mathaithi && git pull --ff-only origin main && bash tools/android-sign.sh
```

The first run makes the upload key in `~/myclub-android-key` (outside the website folder), signs the app bundle, adds the key's fingerprint to `https://mathaithi.tukosoko.com/.well-known/assetlinks.json`, and prints a download link for the signed `.aab`. If Java is missing, it prints the one install line to run first.

Keep a copy of `~/myclub-android-key` (both files) somewhere safe, such as a password manager or a private drive. Google Play keeps the app's real signing key. If the upload key is lost, the Play Console can reset it (App integrity > App signing > Request upload key reset), so a lost key does not lock the club out of the app.

Every upload needs a higher version number; GitHub numbers each build, so a new build is enough.

## 2. After the first upload

Google Play signs the app with its own key. Copy that key's SHA-256 fingerprint (Play Console > Test and release > App integrity > App signing) and add it to the site:

```
cd /var/www/mathaithi && bash tools/android-sign.sh add-play-key
```

Without this, the installed app shows a browser address bar at the top.

## 3. Store listing (copy and paste)

- **App name:** MyClub
- **Short description (80 characters at most):** Your football club in your pocket: games, tickets, shirts and your fan card.
- **Full description:**

  MyClub puts your football club on your phone. Pick your team once, and MyClub takes on its crest, name and colours, right on your home screen.

  - Next game and results: fixtures, scores, match reports and the player of the match.
  - Tickets: reserve your ticket for the next game and earn attendance points every time you back the team.
  - Your fan card: join free with your phone number or Google account. Your name goes on the club jersey, and it becomes your fan profile.
  - Game texts: if you want them, a text before every game with the kick-off and a ticket link. Stop them any time on your fan card.
  - The team: meet the players, coaches, officials and partners behind your club.
  - Football academy: register your child, come and train with the team, or ask to join as a player.
  - Club shop: put your name on the shirt and wear it to every game. Every shirt and ticket backs your club.

  Teams on MyClub now: Mathaithi United, Pride of the Community. More clubs are joining.

- **App category:** Sports
- **Tags:** Football, Sports news
- **Contact email:** your email for MyClub (shown publicly on the listing)
- **Website:** https://mathaithi.tukosoko.com (change it to a MyClub page once there is one)
- **Privacy policy URL:** https://mathaithi.tukosoko.com/privacy (one page for the whole app; swap in a MyClub-wide page once MyClub has its own site)

### Graphics

- **App icon (512 x 512):** `android/store/app-icon-512.png` (the MyClub shield)
- **Feature graphic (1024 x 500):** `android/store/feature-graphic.png`
- **Phone screenshots (at least 2, best 4 to 8, portrait):** Home page with the next game, Matches with tickets, Team, Football academy, a fan card with the jersey, Club shop. Start with the MyClub team picker, then Mathaithi United's pages. Take them once the real fixtures, squad and prices are on the site, so the store shows a real club.

## 4. App content answers

- **Privacy policy:** https://mathaithi.tukosoko.com/privacy
- **Ads:** No, the app has no ads.
- **App access:** "All or some functionality is restricted". Instructions for the reviewer: "Open the app and pick Mathaithi United. News, fixtures, team, academy and shop are open without signing in. The fan card needs a sign-in: tap Log in, then Continue with Google." (This needs Continue with Google switched on with the club's Google client ID. Without it, the reviewer cannot get a Kenyan text code, so give them a test number in the instructions if the club sets one up.)
- **Content rating:** choose the category for apps that are not games and are not social or communication apps (for example "Reference, News, or Educational"). Answer No to violence, sexual content, bad language, controlled substances, gambling and simulated gambling. Users cannot chat with or send content to other users. The app does not share the user's location. The app sells physical goods (tickets and shirts), not digital goods. Expected rating: Everyone / PEGI 3.
- **Target audience:** 13 to 15, 16 to 17 and 18 and over. Do not include under 13 (parents register children for the academy themselves). Choosing under 13 brings in Google's Families rules.
- **News app:** No.
- **Government app, financial features, health features:** No.
- **Data safety:**
  - Does the app collect or share user data? Yes, it collects data. It does not share data with third parties (Twilio, Talk Sasa, Africa's Talking and Google only handle it for the club).
  - Is all data encrypted in transit? Yes.
  - Can users ask for their data to be deleted? Yes. Account deletion URL: https://mathaithi.tukosoko.com/privacy#delete (and in the app: Log in, tap your initial, Delete my fan card).
  - Data types collected:
    - Personal info > Name: collected, optional, for app functionality and account management.
    - Personal info > Email address: collected, optional (Continue with Google only), for account management.
    - Personal info > Phone number: collected, optional, for app functionality, account management and developer communications (game texts, only when the fan ticks the box).
    - Financial info > Purchase history: collected, optional, for app functionality (orders of tickets and shirts).
    - Messages > Other in-app messages: collected, optional, for app functionality (academy, join, sponsor and support forms sent to the club).
  - None of it is used for advertising, analytics or personalisation, and none is sold.

## 5. Testing, then going public

A new personal developer account must run a closed test with at least 12 testers for 14 days in a row before it can apply for production.

1. Play Console > Test and release > Testing > Closed testing > Create track.
2. Testers: add an email list with at least 12 Google accounts of Mathaithi United members and fans who use Android.
3. Create a release, upload the signed `.aab` from step 1, and roll it out.
4. Share the opt-in link with the testers. Each tester opens it, accepts, installs the app from Google Play, and keeps it installed for the 14 days.
5. After 14 days, apply for production access from the Dashboard and answer Google's questions about the test.
6. Once MyClub is public, turn on the Google Play button on `/download` (see the README, Download page).
