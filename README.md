# Mathaithi United FC

Club site for mathaithi.tukosoko.com. `server.js` (Node, no dependencies) serves the site and its API on 127.0.0.1 (`PORT`, default 3010) behind the web server's proxy. Data lives in `data/db.json`, uploaded photos in `uploads/`. On the server it runs as the pm2 app `mathaithi-api` in `/var/www/mathaithi`.

## Content

Everything on the public site comes from the admin console at `/admin`: fixtures and results, news, gallery photos and (from the super console) shop items. A fresh install starts empty. The **Team** tab in /admin holds the profiles shown on the site's Team page: leadership (Patron, chairperson, officials), coaches and staff, players by squad with shirt numbers, and sponsors with logos. **Club info** holds the WhatsApp group link, club phone, about text and the football academy's ages, days and venue. Sections with nothing in them stay hidden or say "coming soon".

The site takes no payments. Orders, and the Join, Train, Support and Sponsor forms, are saved for the club: orders under **Orders**, the forms (including academy sign-ups) under **Requests**. The club calls each person back.

## Sample content from the demo build

The **On the site** tab in /admin (Patron, admins, and the developer when managing a club) lists everything the club has on its site, with the demo build's sample items in their own box at the top. Untick an item to hide it from the public site and the app; tick it to bring it back. Nothing is deleted. "Hide all sample" does the whole box at once. Shop items are shared by every club, so a club hides them on its own site only. Hidden fixtures get no game texts. The sample items are recognised by exact match (`lib/sample.js`), so anything the club edits counts as its own.

To delete the sample items for good instead, `tools/remove-sample-content.js` removes the demo posts, results, fixtures, orders, sample teams and sample logins from `data/db.json` and keeps everything real. Stop the site first, or the running server writes the old data back:

```
pm2 stop mathaithi-api
node tools/remove-sample-content.js           # shows what it would remove
node tools/remove-sample-content.js --apply   # backs up data/db.json, then removes it
pm2 start mathaithi-api
```

Add `--remove-products` to also remove the six demo shop items, and `--remove-photos` to remove the four demo gallery entries.

## Sample logins

At start-up the server switches off any account still on its demo password (`super`, `coach`, `rovers`, `stars`). They stay off.

## Developer (super admin)

The developer has the top login, over the whole platform: the super console with every club, shop items, orders, payouts, new clubs and the SMS settings, and can open any club to manage it (its admins included). Each Patron and admin only ever sees their own club. The Patron cannot change or remove it. On start-up the server makes it if it isn't there: user name `0736667402`, password `admin`, and the first sign-in at `/admin` must set a new password (6+ characters, not `admin`). `SUPER_PHONE` in `.env` can name another number, and `SUPER_PASSWORD` (8+ characters) sets its password straight away; changing `SUPER_PASSWORD` and restarting resets it, which is the way back in if the password is forgotten.

## Patron and admins

The Patron runs the Mathaithi site. On start-up the server makes the Patron account if there isn't one: user name `0720706440`, password `admin` (set `PATRON_PHONE` / `PATRON_TEAM` to change). The Patron signs in at `/admin` and gets an **Admins** tab:

- Add an admin with a name and phone number (up to 5 admins). The account is made at once: user name = their phone, password = `admin`.
- Each new admin gets a sign-up link, `https://mathaithi.tukosoko.com/admin?invite=<code>`, valid 7 days. Copy it or send it by WhatsApp from the tab. The admin opens it, confirms their name and sets their own password.
- First sign-in: the Patron and every admin must choose their own password (6+ characters, not `admin`) before they can do anything else, whether they come in through the link or sign in with `admin`.
- Reset password puts it back to `admin` and makes a new link. Remove deletes the admin and signs them out.

Phone user names work in any format (0720..., +254720..., 720...).

## Fan sign-in by text

Fans join with their phone number. To open an existing fan card on a new phone, the site texts a 6-digit code (valid 10 minutes, 5 tries, 3 codes per number per 15 minutes). Without the code the server never shows or changes someone's card.

Set the SMS provider in a `.env` file next to `server.js` (it is kept out of git), then `pm2 restart mathaithi-api`:

```
# Africa's Talking (works well in Kenya)
SMS_PROVIDER=africastalking
AT_USERNAME=your_app_username
AT_API_KEY=your_api_key
AT_SENDER_ID=MATHAITHI      # optional: a sender name registered with Africa's Talking

# or Twilio (TWILIO_VERIFY_SERVICE_SID uses Twilio Verify, like NikoSoko; otherwise a messaging service or number)
# SMS_PROVIDER=twilio
# TWILIO_ACCOUNT_SID=...
# TWILIO_AUTH_TOKEN=...
# TWILIO_VERIFY_SERVICE_SID=VA...
# TWILIO_MESSAGING_SERVICE_SID=...   (or TWILIO_FROM=+1...)

# or, for testing only: codes are printed in `pm2 logs mathaithi-api` instead of texted
# SMS_PROVIDER=log
```

To reuse NikoSoko's Twilio account on the same server, `node tools/use-nikosoko-twilio.js /home/sysadmin/htdocs/nikosoko.com` copies its Twilio settings into `.env` without printing them and checks the account is active.

With no provider set, new numbers can still join, but nobody can sign back in to an existing card until a provider is set.

## Becoming a fan, game texts and ticket points

"Become a fan" (a small card on every page for visitors, and the Fan card page) lets people design a jersey with their name and number, confirm their phone with a code, and keep the jersey as their fan profile. In the installed app (MyClub, or the site added to the home screen) a new user is asked straight away to join with their name and phone number, confirmed by a code; if they skip, they are asked again after 3 days, at most 3 times.

**Game texts.** Fans who tick the box themselves (it starts unticked, as Kenya's data protection rules require, and they can stop it on their fan card) get one text before every game: the kick-off, home or away, and a link to get a ticket and earn attendance points. Each fixture is texted once, 48 hours before kick-off, between 8:00 and 20:00 Nairobi time; a game added later still gets its text if kick-off is more than an hour away. A text is about 150 characters, so it costs one SMS (the links are short: `/t` opens tickets, `/stop` opens the fan card).

Sign-in codes keep going through `SMS_PROVIDER` (Twilio Verify now). Game texts can use a cheaper Kenyan bulk SMS provider through `GAME_SMS_PROVIDER`.

With Talk Sasa (the Mathaithi account), the developer sets it up in the browser: sign in at `/admin` with the developer login, open the **SMS** tab, pick Talk Sasa, paste the API token and the approved sender ID, set Game texts to On and press Save. The token is kept on the server in `data/sms.json` (readable by the server only, not in `db.json` or its backups) and the page only ever shows its last 4 characters. **Send a test text** on the same tab sends one text to any number, to check the account before game day. The same tab takes Africa's Talking keys. Settings saved there win over `.env`, and they take effect without a restart.

The same thing from the server, if the browser is not handy (the token stays hidden while you type):

```
cd /var/www/mathaithi && read -s -p "Talk Sasa API token: " K && echo && read -p "Talk Sasa sender ID: " S && sed -i '/^\(GAME_TEXTS\|GAME_SMS_PROVIDER\|TALKSASA_API_TOKEN\|TALKSASA_SENDER_ID\)=/d' .env && printf 'GAME_TEXTS=on\nGAME_SMS_PROVIDER=talksasa\nTALKSASA_API_TOKEN=%s\nTALKSASA_SENDER_ID=%s\n' "$K" "$S" >> .env && chmod 600 .env && pm2 restart mathaithi-api && pm2 logs mathaithi-api --lines 8 --nostream
```

The log then says `Game texts are on (talksasa), from <sender ID>`, and `node tools/sms-test.js 07XXXXXXXX` sends a test text. Talk Sasa sends to `2547…` numbers and takes up to 160 characters, which the game text keeps under. If the Talk Sasa dashboard shows a different send address, add `TALKSASA_URL=` with it. `SMS_PROVIDER=talksasa` would send sign-in codes through Talk Sasa too, but Twilio Verify stays the default for codes.

With Africa's Talking:

1. Make an account at africastalking.com, create a live (not sandbox) app, note its username and make an API key under Settings.
2. Top up the account. Its price list shows KES 0.80 per SMS to Safaricom and Airtel at the smallest volume (Twilio is about $0.31, near KES 40, per text to Kenya).
3. Apply for a sender ID such as MATHAITHI (needs the club's or business's registration documents). The price list shows KES 8,700 for Safaricom only or KES 14,100 for Safaricom and Airtel together. The networks approve it, which takes days to a couple of weeks.
4. Run this on the server. It asks for the three details (the key is not shown as you type), saves them in `.env` and restarts:

```
cd /var/www/mathaithi && read -p "Africa's Talking username: " U && read -s -p "API key: " K && echo && read -p "Sender ID (leave empty until it is approved): " S && sed -i '/^\(GAME_TEXTS\|GAME_SMS_PROVIDER\|AT_USERNAME\|AT_API_KEY\|AT_SENDER_ID\)=/d' .env && printf 'GAME_TEXTS=on\nGAME_SMS_PROVIDER=africastalking\nAT_USERNAME=%s\nAT_API_KEY=%s\nAT_SENDER_ID=%s\n' "$U" "$K" "$S" >> .env && chmod 600 .env && pm2 restart mathaithi-api && pm2 logs mathaithi-api --lines 8 --nostream
```

The log then says `Game texts are on (africastalking)`. Until the sender ID is approved, texts go from Africa's Talking's shared sender name, and some networks may not deliver those; run the line again with the sender ID once it is approved. Other settings, all optional: `GAME_TEXT_HOURS` (default 48), `GAME_MAX` (most fans one game's text goes to, default 300). With Twilio instead: `GAME_SMS_PROVIDER=twilio` and `GAME_FROM` set to a sender name registered for Kenya. The older `FRIDAY_TEXTS`, `FRIDAY_FROM` and `FRIDAY_MAX` names still work. The Fans tab in /admin shows how many fans said yes, when the next text goes out and its exact words.

**Ticket points.** Tickets are paid when the club calls the buyer, so attendance points are given when an admin marks the order **paid** in the Orders tab: 20 points per ticket, once per order.

## Continue with Google

Fans can also sign in or join with their Google account. The button shows in the Log in sheet and in the Become a fan window, under the phone number box, once the server has a Google client ID. Without one, the site works as before with phone codes only.

The club makes its own client ID (it is free):

1. Open https://console.cloud.google.com, create a project called Mathaithi United.
2. Open Google Auth Platform and press Get started. App name: Mathaithi United. Pick a support email. Audience: External. Add a contact email, agree, and create.
3. Under Audience, press Publish app, so any Google account can sign in (with only the name and email, Google does not need to review it).
4. Under Clients, create a client. Type: Web application. Authorised JavaScript origins: `https://mathaithi.tukosoko.com`. Leave Authorised redirect URIs empty; the button works in a pop-up and does not use one.
5. Copy the Client ID (it ends in `.apps.googleusercontent.com`). There is no secret to copy.

Then on the server, this line asks for the ID, saves it in `.env` as `GOOGLE_CLIENT_ID` and restarts the site:

```
cd /var/www/mathaithi && read -p "Paste the Google client ID: " G && sed -i '/^GOOGLE_CLIENT_ID=/d' .env && echo "GOOGLE_CLIENT_ID=$G" >> .env && pm2 restart mathaithi-api && pm2 logs mathaithi-api --lines 8 --nostream
```

The log shows `Google sign-in: on`. The server checks every Google sign-in with Google (oauth2.googleapis.com) before it opens a card, and only for this client ID.

A fan who joins with Google has no phone number yet, so their card shows Add my number: confirming a number by text code adds it to the same card and lets them turn on game texts and collect ticket points (tickets are matched by phone number). If that number already had a card, the Google sign-in moves onto that card. A fan who is signed in with their phone and then uses Google gets Google added to the same card. The admin Fans list shows the email and "Google" for these fans.

## MyClub, the fans' Android app

`android/` holds MyClub (package `com.tukosoko.myclub`), the fans' app for Google Play. A fan picks their team on first open; the app then shows that team's crest and name on the home screen and opens the team's site full screen (a Trusted Web Activity). Teams are listed in `android/teams/teams.json` with their crests in `android/teams/`; `android/teams.py` turns that list into the app's icons and home-screen entries (GitHub runs it before every build). GitHub builds the app on every change and, on `main`, attaches the unsigned files to the `android-build` pre-release. `tools/android-sign.sh` signs it on the server with the upload key in `~/myclub-android-key`, never in this repository. The site serves `/.well-known/assetlinks.json` from `ANDROID_SHA256` in `.env` so MyClub opens it with no address bar, and `/privacy` (privacy policy and how to delete a fan card). Inside MyClub the menu has Change team. Fans can delete their own card under My account. Store listing, graphics, Play Console answers and how to add a team are in `android/PLAY-STORE.md`.

## Download page

`/download` (also `/app`) is a page to share with fans. On Android it offers the MyClub app straight from this server (below), with the steps for installing an app from outside Google Play; the web app stays as the second choice, and iPhones get Share then Add to Home Screen. It uses the team's name and crest from the site, so every team site gets its own. The site footer links to it, and the menu has "Share the app", which sends the page's link through WhatsApp or any other app on the phone.

When MyClub is public on Google Play, turn on the Play button with:

```
cd /var/www/mathaithi && sed -i '/^PLAY_LISTED=/d' .env && echo "PLAY_LISTED=on" >> .env && pm2 restart mathaithi-api
```

### MyClub APK from this server

Fans download `MyClub.apk` from `/download` (the file itself is at `/download/myclub.apk`). They pick their team, sign in with their phone number, and the app takes the team's name and crest on the home screen. The first time, install the APK signing tool on the server:

```
sudo apt-get update && sudo apt-get install -y apksigner zipalign
```

Then, after each new app build (GitHub makes one whenever `android/` changes on `main`), put the newest version on the site:

```
cd /var/www/mathaithi && git pull --ff-only origin main && bash tools/android-sign.sh apk
```

It signs the APK with the same upload key as before (`~/myclub-android-key`), so the site's link file already trusts it and it opens full screen. The file lives in `apk/` (not in git). Things to know:

- Phones ask first: Chrome may ask whether to keep the file, Android asks to allow installing from Chrome ("install unknown apps"), and Google Play Protect may warn that it doesn't know the app ("Install anyway").
- No automatic updates. The site tells MyClub users when a newer version is on the server, and they download and install it over the old one.
- The team icon switch only works for teams packed into the APK (`android/teams/teams.json`). A new team needs a new build, then this line again.
- If MyClub later goes on Google Play, Google signs it with its own key, so a copy installed from this server has to be uninstalled before the Play version can be installed. While an APK is on the server the download page shows it, not the Play button.

## Install as an app

The site is a Progressive Web App called **Mathaithi United**. `manifest.webmanifest` and the icons in `img/` (made from `img/crest.png`) let phones add it to the home screen; `sw.js` keeps it opening on a weak connection with the last news and fixtures. Visitors see a small "Get the app" card about a second after their first page loads. Install opens the phone's own install prompt where the browser offers one (Chrome and Edge on Android), and otherwise shows the steps (iPhone: Share, then Add to Home Screen). Closing it hides it for a day, and the jersey card waits until it is gone, and the menu has "Get the app". After changing `sw.js`, bump its `VERSION` so phones pick up the new files.
