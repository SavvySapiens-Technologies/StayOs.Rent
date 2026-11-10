"""Builds llms-full.txt: the long guide for AI systems, from the site's own text.

FAQ answers come from / and neighbourhood descriptions from tools/build_areas.py,
so the guide says exactly what visitors read. Run from the repo root after editing either:
    python3 tools/build_llms_full.py
"""
import html, json, re, sys

sys.path.insert(0, 'tools')
from build_areas import AREAS, SITE, faq  # noqa: E402

text = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s))).strip()
index = open('index.html').read()
faqs = [(q['name'], text(q['acceptedAnswer']['text'])) for blk in re.findall(r'<script type="application/ld\+json">(.*?)</script>', index, re.S) for node in (lambda d: d if isinstance(d, list) else [d])(json.loads(blk)) if node.get('@type') == 'FAQPage' for q in node['mainEntity']]

out = [f'''# StayOs — full guide

> StayOs is a map of rooms, flats and lease takeovers for rent in Bengaluru, on one map. Free to use.

This is the long version of {SITE}/llms.txt. It explains what StayOs is, how renting and listing work, what each listing shows, who can see what, and the neighbourhoods it covers. Everything here describes how the site works today.

## What StayOs is

- A website for finding a room, a flat or a lease takeover ("move-out") in Bengaluru, India.
- Not property-management, PG, hostel or hotel software, and not related to other products called StayOS (for example stayos.in, mystayos.com or the StayOS PG tool by Autobot360).
- Listings cover rooms and flats to let, and leases from tenants who are leaving early and want someone to take over.
- Every listing is pinned on the map by its lister. The public map shows it to within about 100 m; the exact pin is shared with a renter once the lister confirms their visit.
- StayOs charges no fee to anyone. If any brokerage applies to a home, it is between the renter and the lister. StayOs is not a party to any rental agreement.
- Live in Bengaluru only (pincodes beginning 560). Other cities are planned but not live.
- Website: {SITE}/

## How renting works on StayOs

1. Search by area, society, landmark or pincode, or start from your office or college to see homes sorted by distance with the commute drawn on the map.
2. Filter by budget, move-in date, furnishing, home type (room, flat, move-out) and who listed it; open any home for its full details.
3. Compare up to three homes side by side: rent, monthly total, deposit, rules, ratings and distance to the nearest hospital.
4. Save homes, or set an alert (for example "1 BHK under ₹25,000 in HSR Layout") to be told when a matching home goes live.
5. Book a visit from the lister's visiting hours. When the lister accepts, their phone number is shown to you.
6. After the visit you can review the home and the lister, or flag the listing if something was wrong.

## How listing works

1. Sign in with Google and choose "Rent mine out" (owner) or "Move out" (tenant leaving early).
2. Drop a pin on your building, pick the home type (from a 1 RK to a penthouse, or a room in a shared flat), and add photos sorted by room.
3. Set the rent, deposit, maintenance and other charges, notice period, lock-in, who can stay and the house rules.
4. Open visiting hours; renters request a slot and you accept or decline. Clashing requests are declined automatically.
5. Your phone number stays masked until you accept a visit.
6. Pause a listing, mark it rented, or renew it. Listings that are not updated for 30 days expire and leave search.

## Move-out handovers

- A tenant moving out lists the home as a move-out and enters their landlord's name and phone or email.
- StayOs gives the tenant a private link to send the landlord. The landlord approves or declines on that page without signing up, and can add a note.
- Approved move-outs show a "Landlord approved" badge. Declined move-outs are hidden from search.
- The new tenant still agrees terms with the landlord directly.

## What every listing shows

- Rent, deposit, and every charge the lister fills in (maintenance, cook and cleaning share, parking, club and amenities, electricity, water, gas, Wi-Fi, power backup, move-in fee, painting on move-out), with monthly charges added into a monthly total.
- Home type and size, furnishing, bathroom, balcony, building type (standalone or gated, with the society name).
- Who can stay: family, bachelors, women only, men only; whether non-veg food, smoking and pets are allowed.
- Available-from date, notice period and lock-in.
- Photos grouped by room: property, bedroom, kitchen, bathroom, balcony.
- Road distance to the nearest hospital, medical store, grocery store, food, mall, police station and fire station within 5 km, with the route drawn on the map (OpenStreetMap data).
- Ratings from visitors, and warnings if visitors flagged the listing.

## Trust and privacy rules

- Signing in uses Google; StayOs receives your name, email and photo and never stores a password.
- Data is stored with Supabase in its Singapore region.
- Listings, reviews and flags are public, shown with first names only. Email addresses are never shown to other people.
- An owner's phone number is visible only to renters whose visit the owner accepted.
- Messages are visible only to the two people in the conversation.
- Only renters whose visit actually happened can review a home; only renters whose visit time has passed can flag one as fake or suspicious.
- Moderators review flagged listings, remove fake ones and can mark owners as verified ("Verified owner" badge).
- People can download all their data and delete their account from Your account.
- Listings marked "Sample" are examples that show how StayOs works and are not for rent.

## Frequently asked questions
''']
for q, a in faqs:
    out.append(f'\n### {q}\n\n{a}\n')

out.append('\n## Neighbourhoods\n')
for a in AREAS:
    out.append(f'\n### {a["name"]} ({a["zone"]}; pincodes {", ".join(a["pins"])})\n\n{a["about"]}\n\nPage: {SITE}/rent/{a["slug"]}\n')
    for q, ans in faq(a)[:1]:
        out.append(f'\n- {q} {ans}\n')

out.append(f'''
## Pages

- Home: {SITE}/
- Map of every home: {SITE}/dashboard
- Neighbourhoods: {SITE}/rent/
- One home: {SITE}/home?id=<listing id> (linked from the map and neighbourhood pages)
- Blog (guides for renting in Bengaluru): {SITE}/blog/ (feed: {SITE}/blog/rss.xml)
- About: {SITE}/about
- Resources: {SITE}/resources
- Contact: {SITE}/contact
- Privacy and terms: {SITE}/legal
- Sitemap: {SITE}/sitemap.xml
''')
open('llms-full.txt', 'w').write(''.join(out))
print('llms-full.txt', sum(1 for _ in open('llms-full.txt')), 'lines,', len(faqs), 'FAQs')
