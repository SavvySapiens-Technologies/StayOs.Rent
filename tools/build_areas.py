"""Builds the neighbourhood landing pages (rent/<slug>.html) from one template.

Each page is real HTML that search engines and AI crawlers can read without running
JavaScript: a factual introduction to the area, its pincodes, a short FAQ and links to
nearby areas, with structured data. The homes themselves load live from StayOs.
Run from the repo root:  python3 tools/build_areas.py
"""
import html, json, os

SITE = 'https://stayos-rent.netlify.app'
V = '71'

# Plain facts about each area: where it is, its pincodes and what it's known for.
AREAS = [
    dict(slug='koramangala', name='Koramangala', zone='South-east Bengaluru', pins=['560034', '560095'], img='koramangala',
         about='Koramangala is a residential and commercial neighbourhood in south-east Bengaluru, laid out in numbered blocks. It is known for its startup offices, cafés and restaurants, and sits close to HSR Layout, BTM Layout and the Sony World junction.',
         near=['hsr-layout', 'btm-layout', 'indiranagar', 'bellandur']),
    dict(slug='indiranagar', name='Indiranagar', zone='East Bengaluru', pins=['560038'], img='indiranagar',
         about='Indiranagar is an established neighbourhood in east Bengaluru, centred on 100 Feet Road and 12th Main. It has a station on the Purple Line of Namma Metro and a dense mix of homes, shops and restaurants.',
         near=['koramangala', 'mg-road', 'marathahalli', 'whitefield']),
    dict(slug='hsr-layout', name='HSR Layout', zone='South-east Bengaluru', pins=['560102'], img='hsr-layout',
         about='HSR Layout is a planned residential layout in south-east Bengaluru, divided into seven sectors. It lies between Koramangala and the Outer Ring Road, close to Silk Board junction and the tech parks along Sarjapur Road and Bellandur.',
         near=['koramangala', 'btm-layout', 'bellandur', 'sarjapura-road']),
    dict(slug='whitefield', name='Whitefield', zone='East Bengaluru', pins=['560066'], img='whitefield',
         about='Whitefield is a large IT and residential hub on Bengaluru’s eastern edge, home to the ITPL tech park and many gated communities. The Purple Line of Namma Metro runs to Whitefield (Kadugodi).',
         near=['marathahalli', 'indiranagar', 'bellandur']),
    dict(slug='bellandur', name='Bellandur', zone='South-east Bengaluru', pins=['560103'], img='bellandur',
         about='Bellandur lies along the Outer Ring Road in south-east Bengaluru, next to some of the city’s largest tech parks. It is popular with people working on the ORR corridor and connects quickly to Sarjapur Road, Marathahalli and HSR Layout.',
         near=['sarjapura-road', 'marathahalli', 'hsr-layout', 'whitefield']),
    dict(slug='sarjapura-road', name='Sarjapura Road', zone='South-east Bengaluru', pins=['560035'], img='sarjapura-road',
         about='Sarjapura Road (Sarjapur Road) is a fast-growing corridor in south-east Bengaluru running from the Outer Ring Road towards Sarjapura, lined with tech campuses, gated communities and new apartment projects.',
         near=['bellandur', 'hsr-layout', 'koramangala']),
    dict(slug='mg-road', name='MG Road', zone='Central Bengaluru', pins=['560001'], img='mg-road',
         about='MG Road is the centre of Bengaluru’s central business district, next to Brigade Road and Church Street, with a station on the Purple Line of Namma Metro. Homes nearby are mostly apartments in Richmond Town, Ulsoor and Shanthala Nagar.',
         near=['indiranagar', 'koramangala', 'jayanagar', 'hebbal']),
    dict(slug='btm-layout', name='BTM Layout', zone='South Bengaluru', pins=['560076', '560029'], img=None,
         about='BTM Layout is a large residential area in south Bengaluru, split into 1st and 2nd Stage, between Jayanagar, Koramangala and Silk Board junction. Its many paying-guest homes and shared flats make it a common first stop for people new to the city.',
         near=['hsr-layout', 'koramangala', 'jayanagar', 'electronic-city']),
    dict(slug='electronic-city', name='Electronic City', zone='South Bengaluru', pins=['560100'], img=None,
         about='Electronic City is one of India’s best-known IT hubs, on Hosur Road in south Bengaluru, with large tech campuses in Phase 1 and Phase 2. The Electronic City elevated expressway connects it to Silk Board.',
         near=['btm-layout', 'hsr-layout']),
    dict(slug='jayanagar', name='Jayanagar', zone='South Bengaluru', pins=['560041', '560011', '560069'], img=None,
         about='Jayanagar is one of Bengaluru’s oldest planned neighbourhoods, in the south of the city, known for its tree-lined blocks, the 4th Block shopping complex and its parks. It is mostly residential and family-oriented.',
         near=['btm-layout', 'koramangala', 'mg-road']),
    dict(slug='marathahalli', name='Marathahalli', zone='East Bengaluru', pins=['560037'], img=None,
         about='Marathahalli sits on the Outer Ring Road in east Bengaluru, at the junction with Old Airport Road, between Whitefield, Bellandur and Indiranagar. It is a busy residential and shopping area close to many tech parks.',
         near=['whitefield', 'bellandur', 'indiranagar']),
    dict(slug='hebbal', name='Hebbal', zone='North Bengaluru', pins=['560024'], img=None,
         about='Hebbal is in north Bengaluru around the Hebbal flyover and Hebbal Lake, on the main road to the airport. Manyata Tech Park is nearby, making it a common choice for people working in the north of the city.',
         near=['mg-road', 'indiranagar']),
]
BY = {a['slug']: a for a in AREAS}
esc = lambda s: html.escape(s, quote=True)


def faq(a):
    return [
        (f'Is there brokerage on homes in {a["name"]} on StayOs?',
         f'No. Every room, flat and move-out in {a["name"]} on StayOs is listed by the owner or by the tenant moving out, and you talk to them directly. StayOs charges no brokerage to renters or owners.'),
        (f'Which pincodes does {a["name"]} cover?',
         f'{a["name"]} homes on StayOs are in pincode{"s" if len(a["pins"]) > 1 else ""} {", ".join(a["pins"])}. Each listing is pinned on the building itself, so you see exactly where it is.'),
        (f'Can I see how far hospitals and grocery stores are from a home in {a["name"]}?',
         'Yes. Open any home on the map and StayOs shows the road distance to the nearest hospital, medical store, grocery store, food, mall, police station and fire station within 5 km.'),
        (f'How do I visit a home in {a["name"]}?',
         'Pick a slot from the owner’s visiting hours on the listing. Once they confirm, their phone number unlocks and you can meet at the home.'),
    ]


def page(a):
    url = f'{SITE}/rent/{a["slug"]}.html'
    title = f'Rooms, flats and move-outs for rent in {a["name"]}, Bengaluru — StayOs'
    desc = f'Find rooms, flats and lease takeovers in {a["name"]} ({", ".join(a["pins"])}) direct from owners and tenants moving out. See the monthly total, house rules and nearest hospital. Zero brokerage.'
    qa = faq(a)
    ld = [
        {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'StayOs', 'item': SITE + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': 'Bengaluru', 'item': SITE + '/rent/'},
            {'@type': 'ListItem', 'position': 3, 'name': a['name'], 'item': url}]},
        {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
            {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': ans}} for q, ans in qa]},
        {'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': f'Homes for rent in {a["name"]}, Bengaluru', 'url': url, 'description': desc,
         'about': {'@type': 'Place', 'name': f'{a["name"]}, Bengaluru', 'address': {'@type': 'PostalAddress', 'addressLocality': a['name'], 'addressRegion': 'Karnataka', 'addressCountry': 'IN', 'postalCode': a['pins'][0]}}},
    ]
    img = f'{SITE}/assets/hoods/{a["img"]}.webp' if a['img'] else f'{SITE}/assets/og.png'
    near = ''.join(f'<a class="chip" href="{n}.html">{esc(BY[n]["name"])}</a>' for n in a['near'] if n in BY)
    art = f'<img class="ar-art" src="../assets/hoods/{a["img"]}.webp" alt="Illustration of {esc(a["name"])}" width="560" height="785">' if a['img'] else ''
    faq_html = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(ans)}</p></details>' for q, ans in qa)
    return f'''<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#F6F5EF">
<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">
<link rel="manifest" href="../site.webmanifest">
<meta property="og:site_name" content="StayOs">
<meta property="og:type" content="website">
<meta property="og:locale" content="en_IN">
<meta property="og:title" content="{esc(f'Homes for rent in {a["name"]}, Bengaluru · zero brokerage')}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{img}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../assets/common.css?v={V}">
<link rel="stylesheet" href="../assets/area.css?v={V}">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
<div class="ar">
  <header class="ar-top">
    <a href="../index.html" class="logo-capsule wordmark pk" aria-label="StayOs home">Stay<i>Os</i></a>
    <a class="btn btn-primary" href="../dashboard.html?q={esc(a['name'])}&amp;city=Bengaluru" data-icon="map">Open the map</a>
  </header>
  <nav class="ar-crumbs" aria-label="Breadcrumb"><a href="../index.html">StayOs</a> / <a href="index.html">Bengaluru</a> / <span>{esc(a['name'])}</span></nav>
  <main>
    <section class="ar-hero">
      <div>
        <span class="tag butter">{esc(a['zone'])} · {esc(', '.join(a['pins']))}</span>
        <h1 class="mh mh-left"><span class="a">Homes for rent in</span><span class="b">{esc(a['name'])}</span></h1>
        <p class="lead">{esc(a['about'])}</p>
        <p class="lead">On StayOs every room, flat and move-out in {esc(a['name'])} comes straight from the owner or the tenant moving out: no brokers, no brokerage. You see the full monthly cost, the house rules and the road distance to the nearest hospital before you visit.</p>
        <div class="ar-stats" id="arStats" aria-live="polite"></div>
        <div class="ar-ctas">
          <a class="btn btn-primary btn-lg" href="../dashboard.html?q={esc(a['name'])}&amp;city=Bengaluru" data-icon="map">See {esc(a['name'])} on the map</a>
          <a class="btn btn-pink btn-lg" href="../dashboard.html?mode=list&amp;new=1">List a home here</a>
        </div>
      </div>
      {art}
    </section>

    <section class="ar-sec">
      <h2 class="ar-h">Homes in <em>{esc(a['name'])}</em> right now</h2>
      <div class="ar-list" id="arList"><p class="ar-empty">Loading homes…</p></div>
    </section>

    <section class="ar-sec">
      <h2 class="ar-h">What you can check <em>before you visit</em></h2>
      <ul class="ar-points">
        <li><b>The real monthly cost.</b> Rent plus maintenance and every other charge the owner fills in, added up for you.</li>
        <li><b>The neighbourhood, measured.</b> Road distance to the nearest hospital, medical store, grocery, food, mall, police and fire station within 5 km.</li>
        <li><b>Who can stay.</b> Family, bachelors, women only, pets, food and smoking rules, shown upfront.</li>
        <li><b>Visiting hours.</b> Book a slot the owner has opened; their number unlocks once they confirm.</li>
        <li><b>Reviews and warnings.</b> Only people whose visit happened can rate a home or flag it as fake.</li>
      </ul>
    </section>

    <section class="ar-sec">
      <h2 class="ar-h">Questions about renting in <em>{esc(a['name'])}</em></h2>
      <div class="faq">{faq_html}</div>
    </section>

    <section class="ar-sec">
      <h2 class="ar-h">Nearby <em>neighbourhoods</em></h2>
      <div class="chips-row">{near}<a class="chip" href="index.html">All of Bengaluru</a></div>
    </section>
  </main>
  <footer class="ar-foot"><a href="../index.html">StayOs</a> · Rooms, flats and move-outs across Bengaluru, zero brokerage · <a href="../legal.html">Privacy and terms</a></footer>
</div>

<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js"></script>
<script src="../assets/config.js?v={V}"></script>
<script src="../assets/analytics.js?v={V}"></script>
<script src="../assets/auth.js?v={V}"></script>
<script src="../assets/shared.js?v={V}"></script>
<script src="../assets/data.js?v={V}"></script>
<script>window.AREA = {json.dumps({'name': a['name'], 'pins': a['pins']})};</script>
<script src="../assets/area.js?v={V}"></script>
</body>
</html>
'''


def index_page():
    url = f'{SITE}/rent/'
    zones = {}
    for a in AREAS:
        zones.setdefault(a['zone'], []).append(a)
    groups = ''.join(f'<section class="ar-sec"><h2 class="ar-h">{esc(z)}</h2><div class="ar-areas">' + ''.join(
        f'<a class="ar-area" href="{a["slug"]}.html"><b>{esc(a["name"])}</b><span>{esc(", ".join(a["pins"]))}</span></a>' for a in items) + '</div></section>'
        for z, items in zones.items())
    ld = {'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': 'Homes for rent across Bengaluru', 'url': url,
          'hasPart': [{'@type': 'WebPage', 'name': f'Homes for rent in {a["name"]}', 'url': f'{SITE}/rent/{a["slug"]}.html'} for a in AREAS]}
    return f'''<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rooms and flats for rent in Bengaluru by neighbourhood — StayOs</title>
<meta name="description" content="Browse rooms, flats and move-outs for rent across Bengaluru by neighbourhood: Koramangala, Indiranagar, HSR Layout, Whitefield, Bellandur and more. Direct from owners, zero brokerage.">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#F6F5EF">
<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="../site.webmanifest">
<meta property="og:site_name" content="StayOs">
<meta property="og:title" content="Homes for rent in Bengaluru, by neighbourhood · StayOs">
<meta property="og:description" content="Rooms, flats and move-outs across Bengaluru, direct from owners and tenants moving out. Zero brokerage.">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../assets/common.css?v={V}">
<link rel="stylesheet" href="../assets/area.css?v={V}">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
<div class="ar">
  <header class="ar-top">
    <a href="../index.html" class="logo-capsule wordmark pk" aria-label="StayOs home">Stay<i>Os</i></a>
    <a class="btn btn-primary" href="../dashboard.html">Open the map</a>
  </header>
  <main>
    <h1 class="mh mh-left"><span class="a">Homes for rent in Bengaluru,</span><span class="b">by neighbourhood</span></h1>
    <p class="lead ar-intro">Rooms, flats and lease takeovers across Bengaluru, listed by owners and by tenants moving out. Pick a neighbourhood to see what’s available, the pincodes it covers and what to check before you visit.</p>
    {groups}
  </main>
  <footer class="ar-foot"><a href="../index.html">StayOs</a> · Zero brokerage · <a href="../legal.html">Privacy and terms</a></footer>
</div>
</body>
</html>
'''


if __name__ == '__main__':
    os.makedirs('rent', exist_ok=True)
    for a in AREAS:
        open(f'rent/{a["slug"]}.html', 'w').write(page(a))
    open('rent/index.html', 'w').write(index_page())
    listing = [{'slug': a['slug'], 'name': a['name'], 'zone': a['zone'], 'pins': a['pins']} for a in AREAS]
    json.dump(listing, open('rent/areas.json', 'w'), ensure_ascii=False, indent=1)
    # The sitemap function reads the same list
    open('netlify/lib/areas.mjs', 'w').write('// Generated by tools/build_areas.py: the neighbourhood pages, for the sitemap.\nexport default ' + json.dumps(listing, ensure_ascii=False) + ';\n')
    print(f'{len(AREAS)} area pages + index')
