# Mathaithi United on Google Play

The Android app is a Trusted Web Activity: it opens https://mathaithi.tukosoko.com full screen with the club crest and name, so every change to the website reaches the app without a new upload. Package name: `com.tukosoko.mathaithi` (Google Play never lets this change).

## 1. Build and sign

GitHub builds the app every time `android/` changes on `main` and attaches the unsigned files to the `android-build` pre-release. Sign it on the club server:

```
cd /var/www/mathaithi && git pull --ff-only origin main && bash tools/android-sign.sh
```

The first run makes the club's upload key in `~/mathaithi-android-key` (outside the website folder), signs the app bundle, adds the key's fingerprint to `https://mathaithi.tukosoko.com/.well-known/assetlinks.json`, and prints a download link for the signed `.aab`. If Java is missing, it prints the one install line to run first.

Keep a copy of `~/mathaithi-android-key` (both files) somewhere safe, such as a password manager or a private drive. Google Play keeps the app's real signing key. If the upload key is lost, the Play Console can reset it (App integrity > App signing > Request upload key reset), so a lost key does not lock the club out of the app.

Every upload needs a higher version number; GitHub numbers each build, so a new build is enough.

## 2. After the first upload

Google Play signs the app with its own key. Copy that key's SHA-256 fingerprint (Play Console > Test and release > App integrity > App signing) and add it to the site:

```
cd /var/www/mathaithi && bash tools/android-sign.sh add-play-key
```

Without this, the installed app shows a browser address bar at the top.

## 3. Store listing (copy and paste)

- **App name:** Mathaithi United
- **Short description (80 characters at most):** Fixtures, tickets, your fan card and the football academy of Mathaithi United.
- **Full description:**

  Mathaithi United FC, Pride of the Community, in your pocket.

  - Next game and results: fixtures, scores, match reports and the player of the match.
  - Tickets: reserve your ticket for the next home game and earn attendance points every time you back the team.
  - Your fan card: join free with your phone number or Google account. Your name goes on a club jersey that becomes your fan profile.
  - Friday texts: if you want them, a text every Friday evening with the next game and a ticket link. Stop them any time on your fan card.
  - The team: meet the players, coaches, officials and partners behind the club.
  - Football academy: register your child, come and train with the team, or ask to join as a player.
  - Club shop: put your name on the yellow shirt and wear it to every game.
  - Club news and photos from match days and the community.

  More than a fan. Back the team, carry the badge.

- **App category:** Sports
- **Tags:** Football, Sports news
- **Contact email:** the club's email (shown publicly on the listing)
- **Website:** https://mathaithi.tukosoko.com
- **Privacy policy URL:** https://mathaithi.tukosoko.com/privacy

### Graphics

- **App icon (512 x 512):** `android/store/app-icon-512.png`
- **Feature graphic (1024 x 500):** `android/store/feature-graphic.png`
- **Phone screenshots (at least 2, best 4 to 8, portrait):** Home page with the next game, Matches with tickets, Team, Football academy, a fan card with the jersey, Club shop. Take them once the real fixtures, squad and prices are on the site, so the store shows the real club.

## 4. App content answers

- **Privacy policy:** https://mathaithi.tukosoko.com/privacy
- **Ads:** No, the app has no ads.
- **App access:** "All or some functionality is restricted". Instructions for the reviewer: "News, fixtures, team, academy and shop are open without signing in. The fan card needs a sign-in: tap Log in, then Continue with Google." (This needs Continue with Google switched on with the club's Google client ID. Without it, the reviewer cannot get a Kenyan text code, so give them a test number in the instructions if the club sets one up.)
- **Content rating:** choose the category for apps that are not games and are not social or communication apps (for example "Reference, News, or Educational"). Answer No to violence, sexual content, bad language, controlled substances, gambling and simulated gambling. Users cannot chat with or send content to other users. The app does not share the user's location. The app sells physical goods (tickets and shirts), not digital goods. Expected rating: Everyone / PEGI 3.
- **Target audience:** 13 to 15, 16 to 17 and 18 and over. Do not include under 13 (parents register children for the academy themselves). Choosing under 13 brings in Google's Families rules.
- **News app:** No.
- **Government app, financial features, health features:** No.
- **Data safety:**
  - Does the app collect or share user data? Yes, it collects data. It does not share data with third parties (Twilio and Google only handle it for the club).
  - Is all data encrypted in transit? Yes.
  - Can users ask for their data to be deleted? Yes. Account deletion URL: https://mathaithi.tukosoko.com/privacy#delete (and in the app: Log in, tap your initial, Delete my fan card).
  - Data types collected:
    - Personal info > Name: collected, optional, for app functionality and account management.
    - Personal info > Email address: collected, optional (Continue with Google only), for account management.
    - Personal info > Phone number: collected, optional, for app functionality, account management and developer communications (Friday texts, only when the fan ticks the box).
    - Financial info > Purchase history: collected, optional, for app functionality (orders of tickets and shirts).
    - Messages > Other in-app messages: collected, optional, for app functionality (academy, join, sponsor and support forms sent to the club).
  - None of it is used for advertising, analytics or personalisation, and none is sold.

## 5. Testing, then going public

A new personal developer account must run a closed test with at least 12 testers for 14 days in a row before it can apply for production.

1. Play Console > Test and release > Testing > Closed testing > Create track.
2. Testers: add an email list with at least 12 Google accounts of club members and fans who use Android.
3. Create a release, upload the signed `.aab` from step 1, and roll it out.
4. Share the opt-in link with the testers. Each tester opens it, accepts, installs the app from Google Play, and keeps it installed for the 14 days.
5. After 14 days, apply for production access from the Dashboard and answer Google's questions about the test.
