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
