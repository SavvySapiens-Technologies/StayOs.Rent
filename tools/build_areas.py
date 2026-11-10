"""Builds the neighbourhood landing pages (rent/<slug>.html) from one template.

Each page is real HTML that search engines and AI crawlers can read without running
JavaScript: a factual introduction to the area, its pincodes, a short FAQ and links to
nearby areas, with structured data. The homes themselves load live from StayOs.
Run from the repo root:  python3 tools/build_areas.py
"""
import html, json, os, re
from masthead import BLOCK

SITE = 'https://stayos.rent'
V = '112'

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
    # Added 10 Nov 2026 from where homes are actually listed; facts kept to location, roads, metro and well-known landmarks
    dict(slug='kadubeesanahalli', name='Kadubeesanahalli', zone='South-east Bengaluru', pins=['560103'], img=None,
         about='Kadubeesanahalli is on the Outer Ring Road in south-east Bengaluru, between Marathahalli and Bellandur. Large tech parks, including Prestige Tech Park and RMZ Ecospace, sit along this stretch of the road.',
         near=['bellandur', 'marathahalli', 'doddanekkundi', 'sarjapura-road']),
    dict(slug='kasavanahalli', name='Kasavanahalli', zone='South-east Bengaluru', pins=['560035'], img=None,
         about='Kasavanahalli is a residential area in south-east Bengaluru between Sarjapur Road and Haralur Road, made up largely of gated apartment communities within reach of the Outer Ring Road tech parks.',
         near=['haralur', 'sarjapura-road', 'hsr-layout', 'bellandur']),
    dict(slug='haralur', name='Haralur', zone='South-east Bengaluru', pins=['560102'], img=None,
         about='Haralur is a residential area along Haralur Road in south-east Bengaluru, which links HSR Layout with Sarjapur Road. The road is lined with gated apartment communities.',
         near=['hsr-layout', 'kasavanahalli', 'sarjapura-road', 'bellandur']),
    dict(slug='varthur', name='Varthur', zone='East Bengaluru', pins=['560087'], img=None,
         about='Varthur is in east Bengaluru beside Varthur Lake, on the road between Whitefield and Sarjapur. Many newer apartment projects have come up around it.',
         near=['whitefield', 'kadugodi', 'marathahalli', 'kadubeesanahalli']),
    dict(slug='mahadevapura', name='Mahadevapura', zone='East Bengaluru', pins=['560048'], img=None,
         about='Mahadevapura is in east Bengaluru near KR Puram, on Whitefield Main Road and the Outer Ring Road. It is home to Phoenix Marketcity mall and is close to ITPL and the Whitefield tech parks.',
         near=['hoodi', 'whitefield', 'doddanekkundi', 'marathahalli']),
    dict(slug='doddanekkundi', name='Doddanekkundi', zone='East Bengaluru', pins=['560037'], img=None,
         about='Doddanekkundi is on the Outer Ring Road in east Bengaluru, between Marathahalli and Mahadevapura, with several tech parks close by.',
         near=['marathahalli', 'mahadevapura', 'kadubeesanahalli', 'indiranagar']),
    dict(slug='hoodi', name='Hoodi', zone='East Bengaluru', pins=['560048'], img=None,
         about='Hoodi is in east Bengaluru between KR Puram and Whitefield, close to ITPL, with a station on the Purple Line of Namma Metro.',
         near=['mahadevapura', 'whitefield', 'kadugodi']),
    dict(slug='kadugodi', name='Kadugodi', zone='East Bengaluru', pins=['560067'], img=None,
         about='Kadugodi is on the eastern edge of Bengaluru, beyond Whitefield, at the end of the Purple Line of Namma Metro, whose last station is Whitefield (Kadugodi).',
         near=['whitefield', 'hoodi', 'varthur']),
    dict(slug='bannerghatta-road', name='Bannerghatta Road', zone='South Bengaluru', pins=['560076', '560083'], img=None,
         about='Bannerghatta Road runs south from Dairy Circle towards Bannerghatta, through residential areas such as Arekere and Hulimavu. IIM Bangalore is along the road.',
         near=['jp-nagar', 'btm-layout', 'jayanagar']),
    dict(slug='jp-nagar', name='JP Nagar', zone='South Bengaluru', pins=['560078'], img=None,
         about='JP Nagar is a large residential area in south Bengaluru, laid out in numbered phases next to Jayanagar and Bannerghatta Road, with a station on the Green Line of Namma Metro.',
         near=['jayanagar', 'bannerghatta-road', 'btm-layout']),
]
# One-line standfirst under each headline, drawn from the facts above
DEK = {
    'koramangala': 'Numbered blocks, startup offices, cafés and restaurants — with HSR Layout, BTM Layout and the Sony World junction next door.',
    'indiranagar': '100 Feet Road, 12th Main and a Purple Line metro station, in a dense mix of homes, shops and restaurants.',
    'hsr-layout': 'Seven planned sectors between Koramangala and the Outer Ring Road, a short hop from Silk Board junction.',
    'whitefield': 'The ITPL tech park, gated communities and the Purple Line out to Kadugodi, on the city’s eastern edge.',
    'bellandur': 'On the Outer Ring Road, beside some of the city’s largest tech parks, minutes from Sarjapur Road and HSR Layout.',
    'sarjapura-road': 'Tech campuses, gated communities and new apartment projects, running out from the Outer Ring Road towards Sarjapura.',
    'mg-road': 'The central business district, beside Brigade Road and Church Street, with a station on the Purple Line.',
    'btm-layout': '1st and 2nd Stage, paying-guest homes and shared flats, between Jayanagar, Koramangala and Silk Board junction.',
    'electronic-city': 'Phase 1 and Phase 2 tech campuses on Hosur Road, linked to Silk Board by the elevated expressway.',
    'jayanagar': 'Tree-lined blocks, the 4th Block shopping complex and its parks — mostly residential and family-oriented.',
    'marathahalli': 'Where the Outer Ring Road meets Old Airport Road, between Whitefield, Bellandur and Indiranagar.',
    'hebbal': 'The flyover, the lake and the main road to the airport, with Manyata Tech Park nearby.',
    'kadubeesanahalli': 'On the Outer Ring Road between Marathahalli and Bellandur, beside some of the city’s biggest tech parks.',
    'kasavanahalli': 'Gated apartment communities between Sarjapur Road and Haralur Road, a short drive from the Outer Ring Road.',
    'haralur': 'One long road of apartment communities, linking HSR Layout with Sarjapur Road.',
    'varthur': 'Beside Varthur Lake, between Whitefield and Sarjapur, with many newer apartment projects.',
    'mahadevapura': 'Near KR Puram on the Outer Ring Road, with Phoenix Marketcity and the Whitefield tech parks close by.',
    'doddanekkundi': 'On the Outer Ring Road between Marathahalli and Mahadevapura, close to several tech parks.',
    'hoodi': 'Between KR Puram and Whitefield, close to ITPL, with a Purple Line metro station.',
    'kadugodi': 'Beyond Whitefield at the end of the Purple Line, on the city’s eastern edge.',
    'bannerghatta-road': 'South from Dairy Circle through Arekere and Hulimavu, past IIM Bangalore.',
    'jp-nagar': 'Numbered phases next to Jayanagar and Bannerghatta Road, with a Green Line metro station.',
}
BY = {a['slug']: a for a in AREAS}
esc = lambda s: html.escape(s, quote=True)


def faq(a):
    return [
        (f'Is there brokerage on homes in {a["name"]} on StayOs?',
         f'StayOs itself is free: it doesn’t charge renters or owners anything. Some homes may involve a brokerage between the two parties, so ask about it before you visit or pay.'),
        (f'Which pincodes does {a["name"]} cover?',
         f'{a["name"]} homes on StayOs are in pincode{"s" if len(a["pins"]) > 1 else ""} {", ".join(a["pins"])}. Each listing is pinned by its lister and shown on the map to within about 100 m; the exact pin is shared once the lister confirms your visit.'),
        (f'Can I see how far hospitals and grocery stores are from a home in {a["name"]}?',
         'Yes. Open any home on the map and StayOs shows the road distance to the nearest hospital, medical store, grocery store, food, mall, police station and fire station within 5 km.'),
        (f'How do I visit a home in {a["name"]}?',
         'Pick a slot from the lister’s visiting hours on the listing. Once they confirm, their phone number unlocks and you can meet at the home.'),
    ]


# ---- Broadsheet chrome shared by the area pages and the directory ----
FONTS = 'https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;0,6..72,700;1,6..72,400;1,6..72,500&family=Libre+Franklin:wght@400;500;600;700;800;900&family=Playfair+Display:ital,wght@0,700;0,900;1,700;1,900&family=UnifrakturMaguntia&display=swap'

# Page-only CSS from the design artboards (beyond assets/broadsheet.css)
EXTRA_COMMON = '''.pp header > a.bs-mast{text-shadow:0 1px 0 rgba(255,255,255,.6),0 0 .9px rgba(22,19,15,.65)}
.gl header:has(nav){position:relative!important}
header nav{flex-wrap:nowrap!important;overflow-x:auto;max-width:100%;scrollbar-width:none;-webkit-overflow-scrolling:touch}
header nav > a{white-space:nowrap;flex:none}
.sprog{display:none}
.gl header:has(nav){position:sticky;top:0;z-index:30;background:rgba(255,252,244,.58);-webkit-backdrop-filter:blur(16px) saturate(150%);backdrop-filter:blur(16px) saturate(150%);margin-left:calc(-1 * clamp(16px,3vw,40px));margin-right:calc(-1 * clamp(16px,3vw,40px));padding-left:clamp(16px,3vw,40px)!important;padding-right:clamp(16px,3vw,40px)!important;box-shadow:inset 0 -1px 0 rgba(255,255,255,.6),0 12px 28px -20px rgba(40,25,10,.55)}'''

EXTRA_AREA = EXTRA_COMMON + '''
.sheet > section:first-of-type > figure{margin-top:24px!important}
.an.fl .fl-tilts > *{top:16px!important;grid-template-columns:52px 1fr;padding:22px 18px!important;min-height:0;column-gap:14px}
.an.fl .fl-tilts > *:nth-child(2){top:30px!important}
.an.fl .fl-tilts > *:nth-child(3){top:44px!important}
.an.fl .fl-tilts > *:nth-child(4){top:58px!important}
.an.fl .fl-tilts > *:nth-child(5){top:72px!important}
.an.fl .fl-tilts > * > div:first-child{font-size:44px!important}
.an .fl-room > *,.an .fl-tilts > *{transition:transform .6s cubic-bezier(.2,.8,.2,1),box-shadow .6s cubic-bezier(.2,.8,.2,1)}
.an.fl .fl-tilts{flex-direction:column;gap:26px;padding:14px 0 30px}
.an.fl .fl-tilts > *{position:sticky;top:110px;flex:none!important;min-height:160px;padding:30px 40px!important;display:grid;grid-template-columns:90px 1fr;column-gap:24px;align-content:center}
.an.fl .fl-tilts > *:nth-child(2){top:132px}
.an.fl .fl-tilts > *:nth-child(3){top:154px}
.an.fl .fl-tilts > *:nth-child(4){top:176px}
.an.fl .fl-tilts > *:nth-child(5){top:198px}
.an.fl .fl-tilts > * > div:first-child{grid-row:span 2;font-size:64px!important}
.pp .fl-tilts > *{background-color:#FBF7EC!important;background-image:url(/assets/paper-fibre.webp),linear-gradient(180deg,rgba(255,255,255,.6),transparent 40%)!important;background-size:512px 512px,100% 100%!important}
.an .sheet > section,.an .sheet > footer,.an .fl-room > *,.an .fl-tilts > *{animation:np-rv linear both;animation-timeline:view();animation-range:entry 0% cover 26%}
.an .fl-room > *:nth-child(2){animation-range:entry 6% cover 32%}
.an .fl-room > *:nth-child(3){animation-range:entry 12% cover 38%}
.fl .fl-nb > a{border-radius:999px;padding-left:18px!important;padding-right:18px!important;margin-top:8px;border:1px solid #15102E!important}
.fl .fl-nb > a:nth-of-type(5n+1){background:#FFE98A}
.fl .fl-nb > a:nth-of-type(5n+2){background:#DAD7F4}
.fl .fl-nb > a:nth-of-type(5n+3){background:#FFE3EE}
.fl .fl-nb > a:nth-of-type(5n+4){background:#CFF0E9}
.fl .fl-nb > a:nth-of-type(5n){background:#FFE2D8}
.pp .fl-room > *:nth-child(3n+1){transform:rotate(-1.2deg)}
.pp .fl-room > *:nth-child(3n+2){transform:rotate(.9deg) translateY(6px)}
.pp .fl-room > *:nth-child(3n){transform:rotate(-.5deg) translateY(-2px)}
.dropcap::first-letter{float:left;font-family:'Playfair Display',serif;font-weight:900;font-size:80px;line-height:.8;padding:6px 10px 0 0}'''

EXTRA_INDEX = EXTRA_COMMON + '''
section[aria-label="Neighbourhood directory"] > div{padding-left:0!important;padding-right:0!important}
section[aria-label="Neighbourhood directory"] a > span:first-child{font-size:24px!important}
.gl .fl-arch-col > a{-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.gl figure svg.fl-compass{box-shadow:inset 0 0 0 10px rgba(255,255,255,.35),0 18px 40px -20px rgba(40,25,10,.5)}
.an .fl-arch-col > a{transition:transform .5s cubic-bezier(.2,.8,.2,1)}
.an .fl-arch-col > a:hover{transform:translateX(6px)!important}
.an .sheet > section,.an .sheet > footer,.an .fl-arch-col > a{animation:np-rv linear both;animation-timeline:view();animation-range:entry 0% cover 24%}
.fl .fl-arch-col > a{border-radius:999px;padding-left:18px!important;padding-right:18px!important;margin-top:8px;border:1px solid #15102E!important;transition:transform 200ms cubic-bezier(0,0,.2,1)}
.fl .fl-arch-col > a:hover{transform:translateY(-3px)}
.fl .fl-arch-col > a:nth-of-type(4n+1){background:#FFE98A}
.fl .fl-arch-col > a:nth-of-type(4n+2){background:#DAD7F4}
.fl .fl-arch-col > a:nth-of-type(4n+3){background:#FFE3EE}
.fl .fl-arch-col > a:nth-of-type(4n){background:#CFF0E9}
.fl .fl-compass{background:#FFE98A;border-radius:50%}'''

# Fills the folio date and ends the page-turn intro, as the design does
CHROME_JS = '''<script>(function(){try{var t=new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'});document.querySelectorAll('[data-today]').forEach(function(e){e.textContent=t})}catch(e){}setTimeout(function(){var r=document.querySelector('.bs-root');if(r)r.classList.add('leafdone')},1800)})();</script>'''


def head_links(extra_css):
    return f'''<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="{FONTS}" rel="stylesheet">
<link rel="stylesheet" href="/assets/common.css?v={V}">
<link rel="stylesheet" href="/assets/area.css?v={V}">
<link rel="stylesheet" href="/assets/broadsheet.css?v={V}">
<style>
{extra_css}
</style>'''


def masthead(folio, current=''):
    """Folio line, blackletter masthead with the main nav, and the double rule under it."""
    cur = lambda k: ' aria-current="page"' if k == current else ''
    return f'''<div class="bs-root bs np fl pp gl an">
<div class="leaf" aria-hidden="true"><div class="leaf-ghost">StayOs</div></div>
<div class="leaf-curl" aria-hidden="true"></div>
<div class="sheet">
<div class="sprog" aria-hidden="true"></div>
{BLOCK}
<header class="bs-head sb-navrow">
<nav aria-label="Main" class="bs-nav">
<a href="/dashboard?mode=search"{cur('map')}>Open the map</a>
<a href="/rent/"{cur('rent')}>Neighbourhoods</a>
<a href="/login" data-nav-login>Log in</a>
<a href="/signup" class="pk" data-nav-signup>Sign up</a>
</nav>
</header>
<div class="bs-rule2"><div></div></div>'''


def colophon(left, right):
    return f'''<footer class="bs-colophon"><div><img class="bs-foot-logo" src="/assets/logo.svg?v=90" alt="StayOs" width="30" height="42">{left}{right}</div></footer>
</div>
</div>'''


TILTS = [
    ('I', 'Monthly cost', 'Rent plus maintenance and any other charges the lister enters, added up for you.'),
    ('II', 'Distances', 'By road, within 5 km: hospital, medical store, grocery, food, mall, police and fire station.'),
    ('III', 'House rules', 'Family, bachelors, women only, pets, food and smoking — shown upfront, not at the door.'),
    ('IV', 'Visiting', 'Book a slot the lister has opened. Their phone number unlocks once they confirm.'),
    ('V', 'Reviews', 'Only people whose visit took place can rate a home — or flag it as fake.'),
]


def page(a):
    url = f'{SITE}/rent/{a["slug"]}'
    title = f'Rooms, flats and move-outs for rent in {a["name"]}, Bengaluru — StayOs'
    desc = f'Find rooms, flats and lease takeovers in {a["name"]} ({", ".join(a["pins"])}) on one map. See the monthly total, house rules and nearest hospital. Free to use.'
    qa = faq(a)
    ld = [
        {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'StayOs', 'item': SITE + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': 'Bengaluru', 'item': SITE + '/rent/'},
            {'@type': 'ListItem', 'position': 3, 'name': a['name'], 'item': url}]},
        {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
            {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': ans}} for q, ans in qa]},
        {'@context': 'https://schema.org', '@type': 'CollectionPage', '@id': f'{url}#page', 'name': f'Homes for rent in {a["name"]}, Bengaluru', 'url': url, 'description': desc,
         'inLanguage': 'en-IN', 'isPartOf': {'@id': f'{SITE}/#website'}, 'publisher': {'@id': f'{SITE}/#org'},
         # The live homes are added at the edge as an ItemList with this @id (netlify/edge-functions/rent-area.js)
         'mainEntity': {'@id': f'{url}#homes'},
         # The standfirst and the dated summary are the parts worth reading aloud
         'speakable': {'@type': 'SpeakableSpecification', 'cssSelector': ['.ar-dek', '.ar-summary']},
         'about': {'@type': 'Place', 'name': f'{a["name"]}, Bengaluru', 'containedInPlace': {'@type': 'City', 'name': 'Bengaluru'},
                   'address': {'@type': 'PostalAddress', 'addressLocality': f'{a["name"]}, Bengaluru', 'addressRegion': 'Karnataka', 'addressCountry': 'IN', **({'postalCode': a['pins'][0]} if len(a['pins']) == 1 else {})}}},
    ]
    n, z = esc(a['name']), esc(a['zone'])
    pins_txt = esc(', '.join(a['pins']))
    img = f'{SITE}/assets/hoods/{a["img"]}.webp' if a['img'] else f'{SITE}/assets/og.png'
    map_q = {'sarjapura-road': 'Sarjapur', 'hsr-layout': 'HSR', 'btm-layout': 'BTM'}.get(a['slug'], a['name'])
    map_href = f'/dashboard?q={esc(map_q)}&amp;city=Bengaluru'
    alert_href = '/dashboard?mode=search&amp;view=saved&amp;stab=alerts'
    near = ''.join(f'<a href="/rent/{s}">{esc(BY[s]["name"])}<span aria-hidden="true">→</span></a>' for s in a['near'] if s in BY)
    if a['img']:
        art = f'<img src="/assets/hoods/{a["img"]}.webp" alt="Sketch card of {n}, {z}" width="560" height="785">'
        cap = f'{n}, sketched. Every home is pinned on the map by its lister.'
    else:
        art = f'<img src="/assets/hoods/{a["slug"]}.svg?v=90" alt="Sketch of {n}, {z}" width="560" height="420" style="display:block;width:100%;height:auto;background:#FFE98A">'
        cap = f'{n}, sketched. Every home is pinned on the map by its lister.'
    tilts = ''.join(f'<div><div class="ar-num">{r}</div><h3>{t}</h3><p>{p}</p></div>' for r, t, p in TILTS)
    faq_html = ''.join(f'<div class="ar-qa"><h3>{esc(q)}</h3><p>{esc(ans)}</p></div>' for q, ans in qa)
    return f'''<!doctype html>
<html lang="en-IN" class="bs" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#F3EEE3">
<link rel="icon" href="/assets/favicon.svg?v=90" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png?v=90">
<link rel="manifest" href="/site.webmanifest">
<meta property="og:site_name" content="StayOs">
<meta property="og:type" content="website">
<meta property="og:locale" content="en_IN">
<meta property="og:title" content="{esc(f'Homes for rent in {a["name"]}, Bengaluru · free to use')}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{img}">
<meta name="twitter:card" content="summary_large_image">
{head_links(EXTRA_AREA)}
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
{masthead([f'The {n} Edition', '<span data-today></span>', f'{"Pincodes" if len(a["pins"]) > 1 else "Pincode"} {esc(" · ".join(a["pins"]))}'])}
{CHROME_JS}

<nav aria-label="Breadcrumb" class="ar-crumbs"><a href="/">StayOs</a><span aria-hidden="true">/</span><a href="/rent/">Bengaluru</a><span aria-hidden="true">/</span><span aria-current="page">{n}</span></nav>

<section class="ar-lead">
<article>
<span class="bs-kick">{z} · {pins_txt}</span>
<h1>Homes for rent <span class="fl-it">in {n}</span></h1>
<p class="ar-dek">{esc(DEK[a['slug']])}</p>
<div class="ar-cols">
<p class="dropcap">{esc(a['about'])}</p>
<p>Browsing, messaging and visiting homes in {n} is free: StayOs never charges renters or listers a fee. If any brokerage applies, it’s between you and the lister — agree on it before you pay. Every listing shows the full monthly cost, the house rules and the road distance to the nearest hospital.</p>
</div>
<div class="ar-stats" id="arStats" aria-live="polite"></div>
<div class="ar-ctas">
<a href="{map_href}" class="pk shimmer bs-btn ink">See {n} on the map</a>
<a href="/signup?role=landlord" data-signed-in-href="/dashboard?mode=list&amp;new=1&amp;as=landlord" class="pk-l bs-btn line">List a home here</a>
</div>
</article>
<figure>
<div class="fl-photo ar-photo">{art}</div>
<figcaption>{cap}</figcaption>
</figure>
</section>

<section aria-labelledby="now" class="bs-sec">
<div class="bs-sec-h ar-now-h">
<h2 id="now">Homes in {n} <span class="fl-it">right now</span></h2>
<a href="{map_href}" class="ar-all">All on the map →</a>
</div>
<div class="fl-room ar-room">
<article class="ar-card ar-none" id="arList"><p class="ar-empty">Loading homes…</p></article>
<div class="ar-promo"><div class="ar-alert">
<div class="bs-kick">Missed a home?</div>
<p>Get told the day a new {n} home appears.</p>
<a href="{alert_href}" class="pk bs-btn ink sm">Alert me</a>
</div></div>
<div class="ar-promo"><div class="popband ar-move">
<div class="bs-kick"><span class="np-y">Moving out of {n}?</span></div>
<p>Hand your lease over to the next tenant — your move-out shows up on this page.</p>
<a href="/signup?role=tenant" data-signed-in-href="/dashboard?mode=list&amp;new=1&amp;as=tenant" class="pk-y bd bs-btn line sm">List my move-out</a>
</div></div>
</div>
</section>

<section aria-labelledby="check" class="bs-sec">
<div class="bs-sec-h">
<span class="bs-kick">Before you leave the house</span>
<h2 id="check">What you can check <span class="fl-it">before you visit</span></h2>
</div>
<div class="fl-tilts ar-tilts">{tilts}</div>
</section>

<section class="ar-end">
<div class="ar-faq">
<div class="bs-sec-h">
<h2>Questions about renting in {n}</h2>
<div class="ar-qas">{faq_html}</div>
</div>
</div>
<nav aria-label="Nearby neighbourhoods" class="ar-near">
<div class="fl-nb bs-sec-h">
<h2><span class="fl-pill fl-butter">Nearby neighbourhoods</span></h2>
{near}<a href="/rent/" class="ar-allb">All of Bengaluru<span aria-hidden="true">→</span></a>
</div>
</nav>
</section>

{colophon('<span>StayOs · Rooms, flats and move-outs across Bengaluru, free to use</span>', '<a href="/legal">Privacy and terms</a>')}

<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js"></script>
<script src="/assets/config.js?v={V}"></script>
<script src="/assets/analytics.js?v={V}"></script>
<script src="/assets/auth.js?v={V}"></script>
<script src="/assets/shared.js?v={V}"></script>
<script>window.STAYOS_FIRST_LOAD = 0;</script>
<script src="/assets/data.js?v={V}"></script>
<script>window.AREA = {json.dumps({'name': a['name'], 'pins': a['pins']})};</script>
<script src="/assets/area.js?v={V}"></script>
</body>
</html>
'''


# Where each part of the city sits on the directory's compass: label, area-line position, spoke
COMPASS = {
    'Central Bengaluru': ('CENTRAL', 170, 174, 10, None),
    'North Bengaluru': ('NORTH', 104, 76, 11, (170, 20, 170, 126)),
    'East Bengaluru': ('EAST', 262, 160, 11, (208, 148, 300, 96)),
    'South-east Bengaluru': ('SOUTH-EAST', 226, 270, 11, (210, 186, 312, 216)),
    'South Bengaluru': ('SOUTH', 80, 226, 11, (160, 213, 128, 314)),
}
PILL = {'South-east Bengaluru': 'fl-butter', 'East Bengaluru': 'fl-lav', 'Central Bengaluru': 'fl-blush', 'South Bengaluru': 'fl-mint', 'North Bengaluru': 'fl-peach'}
COLUMNS = [['South-east Bengaluru'], ['East Bengaluru', 'Central Bengaluru'], ['South Bengaluru', 'North Bengaluru']]


def compass(zones):
    parts = ['<circle cx="170" cy="170" r="150" fill="none" stroke="#16130F" stroke-width="1.5"></circle>',
             '<circle cx="170" cy="170" r="142" fill="none" stroke="#16130F" stroke-width=".6"></circle>',
             '<circle cx="170" cy="170" r="44" fill="#F3EEE3" stroke="#16130F" stroke-width="1.2"></circle>',
             '<line x1="130" y1="150" x2="34" y2="110" stroke="#16130F" stroke-width=".8"></line>']
    for z, (label, x, y, fs, spoke) in COMPASS.items():
        items = zones.get(z, [])
        if not items:
            continue
        if spoke:
            parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="#16130F" stroke-width=".8"></line>' % spoke)
        sub = items[0]['name'] if len(items) == 1 else f'{len(items)} areas'
        fill = '#A3201C' if z == 'South-east Bengaluru' else '#16130F'
        parts.append(f'<text x="{x}" y="{y}" text-anchor="middle" font-family="Libre Franklin, sans-serif" font-size="{fs}" font-weight="700" letter-spacing="2" fill="{fill}">{label}</text>')
        parts.append(f'<text x="{x}" y="{y + fs + 2}" text-anchor="middle" font-family="Newsreader, serif" font-style="italic" font-size="{fs}" fill="#16130F">{esc(sub)}</text>')
    parts.append('<path d="M170 2 L176 16 L170 13 L164 16 Z" fill="#16130F"></path>')
    names = ', '.join(l for z, (l, *_r) in COMPASS.items() if zones.get(z)).title()
    return (f'<svg class="fl-compass" viewBox="0 0 340 340" role="img" aria-label="Compass diagram of Bengaluru divided into {names} sectors">'
            + ''.join(parts) + '</svg>')


def index_page():
    url = f'{SITE}/rent/'
    zones = {}
    for a in AREAS:
        zones.setdefault(a['zone'], []).append(a)
    cols = []
    for i, col in enumerate(COLUMNS):
        body = ''
        for j, z in enumerate(col):
            items = zones.get(z, [])
            if not items:
                continue
            body += f'<h2{" class=\"later\"" if j else ""}><span class="fl-pill {PILL[z]}">{esc(z)}</span></h2>'
            body += ''.join(f'<a href="/rent/{a["slug"]}"><span>{esc(a["name"])}</span><span>{esc(" · ".join(a["pins"]))}</span></a>' for a in items)
        cols.append(f'<div class="fl-arch-col ar-col">{body}</div>')
    ld = {'@context': 'https://schema.org', '@type': 'CollectionPage', '@id': f'{url}#page', 'name': 'Homes for rent across Bengaluru', 'url': url,
          'inLanguage': 'en-IN', 'isPartOf': {'@id': f'{SITE}/#website'}, 'publisher': {'@id': f'{SITE}/#org'},
          'hasPart': [{'@type': 'CollectionPage', '@id': f'{SITE}/rent/{a["slug"]}#page', 'name': f'Homes for rent in {a["name"]}', 'url': f'{SITE}/rent/{a["slug"]}'} for a in AREAS]
                     + [{'@type': 'CollectionPage', '@id': f'{SITE}/rent/all#page', 'name': 'Every home for rent in Bengaluru', 'url': f'{SITE}/rent/all'}]}
    alert_href = '/dashboard?mode=search&amp;view=saved&amp;stab=alerts'
    parts = len([z for z in zones if zones[z]])
    words = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six'}
    return f'''<!doctype html>
<html lang="en-IN" class="bs" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rooms and flats for rent in Bengaluru by neighbourhood — StayOs</title>
<meta name="description" content="Browse rooms, flats and move-outs for rent across Bengaluru by neighbourhood: Koramangala, Indiranagar, HSR Layout, Whitefield, Bellandur and more. Free to use.">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#F3EEE3">
<link rel="icon" href="/assets/favicon.svg?v=90" type="image/svg+xml">
<link rel="manifest" href="/site.webmanifest">
<meta property="og:site_name" content="StayOs">
<meta property="og:title" content="Homes for rent in Bengaluru, by neighbourhood · StayOs">
<meta property="og:description" content="Rooms, flats and move-outs across Bengaluru, on one map. Free to use.">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/assets/og.png">
<meta name="twitter:card" content="summary_large_image">
{head_links(EXTRA_INDEX)}
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
{masthead(['The Bengaluru Rental Register', '<span data-today></span>', 'Free to use · ₹0 StayOs fees'], current='rent')}
{CHROME_JS}

<section class="ar-intro">
<div>
<span class="bs-kick">Section H · Local Editions</span>
<h1>Homes for rent in Bengaluru, <span class="fl-it">by neighbourhood</span></h1>
<p class="ar-dek">Rooms, flats and lease takeovers across Bengaluru, all on one map and free to use. Pick a neighbourhood to see what’s available, the pincodes it covers, and what to check before you visit.</p>
<div class="ar-ctas">
<a href="/dashboard?mode=search" class="pk shimmer bs-btn ink">Open the map</a>
<a href="{alert_href}" class="pk-l bs-btn line">Alert me for an area</a>
</div>
</div>
<figure>
{compass(zones)}
<figcaption>{len(AREAS)} neighbourhoods across {words.get(parts, parts)} parts of the city.</figcaption>
</figure>
</section>

<section aria-label="Neighbourhood directory" class="ar-dir">
{''.join(cols)}
</section>

<section class="bs-sec ar-rents" id="arRents" aria-labelledby="rentsH">
<h2 id="rentsH">What homes cost, <span class="fl-it">by neighbourhood</span></h2>
<p class="ar-summary">Each neighbourhood page shows its live homes and what they cost.</p>
</section>

<section class="bs-sec ar-rents" aria-labelledby="everyH">
<h2 id="everyH">Every home, <span class="fl-it">in one list</span></h2>
<p class="ar-summary">Homes outside these neighbourhoods are listed too. <a href="/rent/all">See every home for rent in Bengaluru, by locality →</a></p>
</section>

<section class="popband ar-notlisted">
<div>
<div class="ar-nl-text">
<div class="bs-kick"><span class="np-y">Not listed yet?</span></div>
<p>If your area isn’t here yet, set an alert — StayOs tells you the day a home appears there.</p>
</div>
<a href="{alert_href}" class="pk-y bs-btn ink">Set an area alert</a>
</div>
</section>

{colophon('<span>StayOs · Free to use · <a href="/legal">Privacy and terms</a></span>', '<span class="it">Live in Bengaluru</span>')}
</body>
</html>
'''


def all_page():
    """/rent/all: every live home as a link, grouped by locality (filled in at the edge by
    netlify/edge-functions/rent-area.js). Built from the index page so the chrome matches."""
    url = f'{SITE}/rent/all'
    html = index_page()
    ld = {'@context': 'https://schema.org', '@type': 'CollectionPage', '@id': f'{url}#page', 'name': 'Every home for rent on StayOs in Bengaluru', 'url': url,
          'inLanguage': 'en-IN', 'isPartOf': {'@id': f'{SITE}/#website'}, 'publisher': {'@id': f'{SITE}/#org'}, 'mainEntity': {'@id': f'{url}#homes'}}
    swaps = [
        (r'<title>[^<]*</title>', '<title>Every home for rent in Bengaluru, by locality — StayOs</title>'),
        (r'<meta name="description" content="[^"]*">', '<meta name="description" content="Every room, flat and move-out live on StayOs in Bengaluru, grouped by locality, with the rent for each. Free to use.">'),
        (r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{url}">'),
        (r'<meta property="og:url" content="[^"]*">', f'<meta property="og:url" content="{url}">'),
        (r'<meta property="og:title" content="[^"]*">', '<meta property="og:title" content="Every home for rent in Bengaluru · StayOs">'),
        (r'<script type="application/ld\+json">.*?</script>', '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False) + '</script>'),
        (r'<h1>.*?</h1>', '<h1>Every home for rent <span class="fl-it">in Bengaluru</span></h1>'),
        (r'<p class="ar-dek">.*?</p>', '<p class="ar-dek">Every room, flat and lease takeover live on StayOs, grouped by locality. For photos and what homes cost, open a <a href="/rent/">neighbourhood page</a> or the map.</p>'),
        (r'<section aria-label="Neighbourhood directory".*?(<section class="popband ar-notlisted">)',
         '<section class="bs-sec" id="arAll" aria-labelledby="allH">\n<h2 id="allH">All homes, <span class="fl-it">by locality</span></h2>\n<p class="ar-summary">The full list is on the <a href="/dashboard?mode=search">map</a>.</p>\n</section>\n\n\\1'),
    ]
    for pat, rep in swaps:
        html, n = re.subn(pat, rep, html, count=1, flags=re.S)
        assert n == 1, pat
    return html


if __name__ == '__main__':
    os.makedirs('rent', exist_ok=True)
    for a in AREAS:
        open(f'rent/{a["slug"]}.html', 'w').write(page(a))
    open('rent/index.html', 'w').write(index_page())
    open('rent/all.html', 'w').write(all_page())
    listing = [{'slug': a['slug'], 'name': a['name'], 'zone': a['zone'], 'pins': a['pins']} for a in AREAS]
    json.dump(listing, open('rent/areas.json', 'w'), ensure_ascii=False, indent=1)
    # The sitemap function reads the same list
    open('netlify/lib/areas.mjs', 'w').write('// Generated by tools/build_areas.py: the neighbourhood pages, for the sitemap.\nexport default ' + json.dumps(listing, ensure_ascii=False) + ';\n')
    print(f'{len(AREAS)} area pages + index')
    # Keywords, Twitter/X cards and geo tags for the new pages
    import seo
    seo.main()
