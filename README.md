# Mathaithi United FC

Club site for mathaithi.tukosoko.com. `server.js` (Node, no dependencies) serves the site and its API on 127.0.0.1 (`PORT`, default 3010) behind the web server's proxy. Data lives in `data/db.json`, uploaded photos in `uploads/`. On the server it runs as the pm2 app `mathaithi-api` in `/var/www/mathaithi`.

## Content

Everything on the public site comes from the admin console at `/admin`: fixtures and results, news, gallery photos and (from the super console) shop items. A fresh install starts empty. The **Team** tab in /admin holds the profiles shown on the site's Team page: leadership (Patron, chairperson, officials), coaches and staff, players by squad with shirt numbers, and sponsors with logos. **Club info** holds the WhatsApp group link, club phone, about text and the football academy's ages, days and venue. Sections with nothing in them stay hidden or say "coming soon".

The site takes no payments. Orders, and the Join, Train, Support and Sponsor forms, are saved for the club: orders under **Orders**, the forms (including academy sign-ups) under **Requests**. The club calls each person back.

## Sample content from the demo build

`tools/remove-sample-content.js` removes the demo posts, results, fixtures, orders, sample teams and sample logins from `data/db.json` and keeps everything real. Stop the site first, or the running server writes the old data back:

```
pm2 stop mathaithi-api
node tools/remove-sample-content.js           # shows what it would remove
node tools/remove-sample-content.js --apply   # backs up data/db.json, then removes it
pm2 start mathaithi-api
```

Add `--remove-products` to also remove the six demo shop items, and `--remove-photos` to remove the four demo gallery entries.

## Sample logins

At start-up the server switches off any account still on its demo password (`super`, `coach`, `rovers`, `stars`). To use the super console again, start the server once with `SUPER_PASSWORD` set to a new password of 8+ characters.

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

## Becoming a fan, Friday texts and ticket points

"Become a fan" (a small card on every page for visitors, and the Fan card page) lets people design a jersey with their name and number, confirm their phone with a code, and keep the jersey as their fan profile.

**Friday texts.** Fans who tick the box themselves (it starts unticked, and they can stop it on their fan card) get one text every Friday evening about the next game, with a ticket link. They are off until you set, in `.env`:

```
FRIDAY_TEXTS=on
FRIDAY_FROM=MATHAITHI          # Twilio: a sender name registered for Kenya (or FRIDAY_MESSAGING_SERVICE_SID)
# FRIDAY_HOUR=18               # Nairobi time, default 18:00
# FRIDAY_MAX=300               # most texts in one week, default 300
```

Kenyan networks don't accept Twilio texts from phone numbers, so a registered sender name is needed. The Fans tab in /admin shows how many fans said yes and the exact text that would go out this week.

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

A fan who joins with Google has no phone number yet, so their card shows Add my number: confirming a number by text code adds it to the same card and lets them turn on Friday texts and collect ticket points (tickets are matched by phone number). If that number already had a card, the Google sign-in moves onto that card. A fan who is signed in with their phone and then uses Google gets Google added to the same card. The admin Fans list shows the email and "Google" for these fans.

## MyClub, the fans' Android app

`android/` holds MyClub (package `com.tukosoko.myclub`), the fans' app for Google Play. A fan picks their team on first open; the app then shows that team's crest and name on the home screen and opens the team's site full screen (a Trusted Web Activity). Teams are listed in `android/teams/teams.json` with their crests in `android/teams/`; `android/teams.py` turns that list into the app's icons and home-screen entries (GitHub runs it before every build). GitHub builds the app on every change and, on `main`, attaches the unsigned files to the `android-build` pre-release. `tools/android-sign.sh` signs it on the server with the upload key in `~/myclub-android-key`, never in this repository. The site serves `/.well-known/assetlinks.json` from `ANDROID_SHA256` in `.env` so MyClub opens it with no address bar, and `/privacy` (privacy policy and how to delete a fan card). Inside MyClub the menu has Change team. Fans can delete their own card under My account. Store listing, graphics, Play Console answers and how to add a team are in `android/PLAY-STORE.md`.

## Download page

`/download` (also `/app`) is a page to share with fans: it installs the site as the club's app (one tap on Android Chrome, Share then Add to Home Screen on iPhone), and shows a Google Play button on Android once MyClub is live there. It uses the team's name and crest from the site, so every team site gets its own. The site footer links to it, and the menu has "Share the app", which sends the page's link through WhatsApp or any other app on the phone.

When MyClub is public on Google Play, turn on the Play button with:

```
cd /var/www/mathaithi && sed -i '/^PLAY_LISTED=/d' .env && echo "PLAY_LISTED=on" >> .env && pm2 restart mathaithi-api
```

A direct APK download is not offered. The signed build is an `.aab`, which only Google Play can install. An APK for direct download would need Android's `apksigner` on the server (part of Google's Android build tools), fans would have to allow "install unknown apps", and they would get no automatic updates. A copy installed that way also cannot later update from Google Play, so Google Play stays the Android route.

## Install as an app

The site is a Progressive Web App called **Mathaithi United**. `manifest.webmanifest` and the icons in `img/` (made from `img/crest.png`) let phones add it to the home screen; `sw.js` keeps it opening on a weak connection with the last news and fixtures. Visitors see a small "Get the app" card about a second after their first page loads. Install opens the phone's own install prompt where the browser offers one (Chrome and Edge on Android), and otherwise shows the steps (iPhone: Share, then Add to Home Screen). Closing it hides it for a day, and the jersey card waits until it is gone, and the menu has "Get the app". After changing `sw.js`, bump its `VERSION` so phones pick up the new files.
