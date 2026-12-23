#!/usr/bin/env python3
"""MyClub team list -> Android app files.

Edit teams/teams.json (id, name, site, crest file in teams/), then run:  python3 android/teams.py
It writes each team's launcher icon, splash crest, the team list the picker shows, the app's list of trusted
sites, and one launcher entry per team in AndroidManifest.xml. GitHub runs it before every build.
"""
import json, os, re, sys
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(HERE, 'app/src/main/res')
MAN = os.path.join(HERE, 'app/src/main/AndroidManifest.xml')
DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
DARK = (11, 11, 15, 255)
GREEN = (16, 94, 62, 255)

teams = json.load(open(os.path.join(HERE, 'teams/teams.json')))
seen = set()
for t in teams:
    if not re.fullmatch(r'[a-z][a-z0-9]{1,30}', t['id']): sys.exit('Team id must be lower-case letters and digits: %r' % t['id'])
    if t['id'] in seen: sys.exit('Team id used twice: ' + t['id'])
    seen.add(t['id'])
    if not re.fullmatch(r'https://[a-z0-9.\-]+', t['site']): sys.exit('Team site must look like https://name.example.com with nothing after it: %r' % t['site'])
    t['host'] = t['site'][8:]

def esc(s): return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace("'", "\\'").replace('"', '\\"')

def myclub_mark(size):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0)); d = ImageDraw.Draw(im); k = size / 1024; cx = size / 2
    d.polygon([(cx - 300 * k, 190 * k), (cx + 300 * k, 190 * k), (cx + 300 * k, 470 * k), (cx + 210 * k, 690 * k), (cx, 850 * k), (cx - 210 * k, 690 * k), (cx - 300 * k, 470 * k)], fill=(255, 255, 255, 255))
    r = 140 * k; d.ellipse([cx - r, 430 * k - r, cx + r, 430 * k + r], fill=GREEN)
    d.regular_polygon((cx, 430 * k, 58 * k), 5, fill=(255, 255, 255, 255))
    return im

def write_icon(name, art, bg, legacy_scale, fg_scale):
    for dn, m in DENS.items():
        os.makedirs(os.path.join(RES, 'mipmap-' + dn), exist_ok=True)
        s = int(48 * m); im = Image.new('RGBA', (s, s), bg); cs = int(s * legacy_scale)
        im.alpha_composite(art.resize((cs, cs), Image.LANCZOS), ((s - cs) // 2, (s - cs) // 2)); im.save(os.path.join(RES, 'mipmap-%s/%s.png' % (dn, name)), optimize=True)
        f = int(108 * m); fg = Image.new('RGBA', (f, f), (0, 0, 0, 0)); cs = int(f * fg_scale)
        fg.alpha_composite(art.resize((cs, cs), Image.LANCZOS), ((f - cs) // 2, (f - cs) // 2)); fg.save(os.path.join(RES, 'mipmap-%s/%s_foreground.png' % (dn, name)), optimize=True)
    os.makedirs(os.path.join(RES, 'mipmap-anydpi-v26'), exist_ok=True)
    color = '@color/myclub' if bg == GREEN else '@color/dark'
    open(os.path.join(RES, 'mipmap-anydpi-v26/%s.xml' % name), 'w').write(
        '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="%s" />\n    <foreground android:drawable="@mipmap/%s_foreground" />\n</adaptive-icon>\n' % (color, name))

# MyClub's own icon
write_icon('ic_launcher', myclub_mark(1024), GREEN, 1.0, 0.66)

# Each team: launcher icon, crest for the picker and splash screen
os.makedirs(os.path.join(RES, 'drawable-nodpi'), exist_ok=True)
for f in os.listdir(os.path.join(RES, 'drawable-nodpi')):
    if f.startswith('crest_'): os.remove(os.path.join(RES, 'drawable-nodpi', f))
for dn in DENS:
    d = os.path.join(RES, 'mipmap-' + dn)
    for f in os.listdir(d) if os.path.isdir(d) else []:
        if f.startswith('ic_team_'): os.remove(os.path.join(d, f))
d = os.path.join(RES, 'mipmap-anydpi-v26')
for f in os.listdir(d):
    if f.startswith('ic_team_'): os.remove(os.path.join(d, f))
for t in teams:
    crest = Image.open(os.path.join(HERE, 'teams', t['crest'])).convert('RGBA')
    write_icon('ic_team_' + t['id'], crest, DARK, 0.84, 0.58)
    c = crest.copy(); c.thumbnail((288, 288), Image.LANCZOS); c.save(os.path.join(RES, 'drawable-nodpi/crest_%s.png' % t['id']), optimize=True)

# Team list for the picker, and the sites the app trusts
stm = [{"relation": ["delegate_permission/common.handle_all_urls"], "target": {"namespace": "web", "site": t['site']}} for t in teams]
x = ['<?xml version="1.0" encoding="utf-8"?>', '<!-- Written by android/teams.py from teams/teams.json. Do not edit by hand. -->', '<resources>']
x.append('    <string-array name="team_ids" translatable="false">' + ''.join('<item>%s</item>' % t['id'] for t in teams) + '</string-array>')
x.append('    <string-array name="team_names" translatable="false">' + ''.join('<item>%s</item>' % esc(t['name']) for t in teams) + '</string-array>')
x.append('    <string-array name="team_sites" translatable="false">' + ''.join('<item>%s</item>' % t['site'] for t in teams) + '</string-array>')
x.append('    <array name="team_crests">' + ''.join('<item>@drawable/crest_%s</item>' % t['id'] for t in teams) + '</array>')
for t in teams: x.append('    <string name="team_name_%s" translatable="false">%s</string>' % (t['id'], esc(t['name'])))
x.append('    <string name="asset_statements" translatable="false">%s</string>' % esc(json.dumps(stm)))
x.append('</resources>')
open(os.path.join(RES, 'values/teams.xml'), 'w').write('\n'.join(x) + '\n')

# One launcher entry per team (off until a fan picks that team), and app links for every team's site
TWA = '''            <meta-data android:name="android.support.customtabs.trusted.STATUS_BAR_COLOR" android:resource="@color/dark" />
            <meta-data android:name="android.support.customtabs.trusted.NAVIGATION_BAR_COLOR" android:resource="@color/dark" />
            <meta-data android:name="android.support.customtabs.trusted.SPLASH_SCREEN_BACKGROUND_COLOR" android:resource="@color/dark" />
            <meta-data android:name="android.support.customtabs.trusted.SPLASH_SCREEN_FADE_OUT_DURATION" android:value="300" />
            <meta-data android:name="android.support.customtabs.trusted.FILE_PROVIDER_AUTHORITY" android:value="com.tukosoko.myclub.fileprovider" />
            <meta-data android:name="android.support.customtabs.trusted.SCREEN_ORIENTATION" android:value="portrait" />
            <meta-data android:name="android.support.customtabs.trusted.FALLBACK_STRATEGY" android:value="customtabs" />'''
out = []
for t in teams:
    out.append('''        <activity-alias
            android:name=".Team_%(id)s"
            android:targetActivity=".TeamActivity"
            android:enabled="false"
            android:exported="true"
            android:icon="@mipmap/ic_team_%(id)s"
            android:roundIcon="@mipmap/ic_team_%(id)s"
            android:label="@string/team_name_%(id)s">
            <meta-data android:name="myclub.team" android:value="%(id)s" />
            <meta-data android:name="android.support.customtabs.trusted.DEFAULT_URL" android:value="%(site)s/?source=myclub" />
            <meta-data android:name="android.support.customtabs.trusted.SPLASH_IMAGE_DRAWABLE" android:resource="@drawable/crest_%(id)s" />
%(twa)s
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>''' % dict(t, twa=TWA))
links = '\n'.join('                <data android:scheme="https" android:host="%s" />' % t['host'] for t in teams)
man = open(MAN).read()
man, n1 = re.subn(r'(<!-- TEAMS START -->).*?(\n[ \t]*<!-- TEAMS END -->)', lambda m: m.group(1) + '\n' + '\n'.join(out) + m.group(2), man, flags=re.S)
man, n2 = re.subn(r'(<!-- LINKS START -->).*?(\n[ \t]*<!-- LINKS END -->)', lambda m: m.group(1) + '\n' + links + m.group(2), man, flags=re.S)
if n1 != 1 or n2 != 1: sys.exit('AndroidManifest.xml lost its TEAMS or LINKS markers')
open(MAN, 'w').write(man)
print('MyClub teams: ' + ', '.join(t['name'] for t in teams))
