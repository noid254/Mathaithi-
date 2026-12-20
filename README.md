# Mathaithi United FC

Static club site (index.html + img/). Deploy to mathaithi.tukosoko.com via Cloudflare Pages or Netlify (no build step, publish directory = root).

## Patron and admins

The Patron runs the Mathaithi site. On start-up the server makes the Patron account if there isn't one: user name `0720706440`, password `admin` (set `PATRON_PHONE` / `PATRON_TEAM` to change). The Patron signs in at `/admin` and gets an **Admins** tab:

- Add an admin with a name and phone number (up to 5 admins). The account is made at once: user name = their phone, password = `admin`.
- Each new admin gets a sign-up link, `https://mathaithi.tukosoko.com/admin?invite=<code>`, valid 7 days. Copy it or send it by WhatsApp from the tab. The admin opens it, confirms their name and keeps `admin` or sets their own password.
- Reset password puts it back to `admin` and makes a new link. Remove deletes the admin and signs them out.

Phone user names work in any format (0720..., +254720..., 720...).
