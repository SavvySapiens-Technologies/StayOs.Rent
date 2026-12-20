"""Adds the search and share tags to every page: keywords, Twitter/X cards, image size and
alt text, locale and the Bengaluru geo tags. Each page keeps its own title, description,
canonical and Open Graph tags; this script only fills in the rest, inside a marked block
(<!-- seo --> … <!-- /seo -->), so it can be run again at any time without duplicating anything.

The keywords follow the phrases Bengaluru renters search for: "1 BHK for rent in <area>",
"rooms for rent", "PG", "coliving", "flatmates", "replacement flatmate", both spellings of the city.
They describe what StayOs is. No promise that a home has no brokerage or is let by its owner:
StayOs charges no fee of its own, and any brokerage is between the renter and the lister.

Run from the repo root after editing a page or rebuilding the area pages:
    python3 tools/seo.py
(tools/build_areas.py runs it for you.)
"""
import glob, html, json, re

SITE = 'https://stayos.rent'
OG = f'{SITE}/assets/og.png?v=2'
OG_ALT = 'StayOs: your next home is someone’s move-out. Bengaluru, free to use.'
CENTRE = (12.9716, 77.5946)  # Bengaluru

# Phrases every public page shares
CORE = [
    'rent in Bangalore', 'rent in Bengaluru', 'flats for rent in Bangalore', 'house for rent in Bangalore',
    'rooms for rent in Bangalore', 'free rental listings Bangalore', 'rental map Bengaluru',
    '1 BHK for rent in Bangalore', '2 BHK for rent in Bangalore',
    'single room for rent Bangalore', 'flatmates Bangalore', 'replacement flatmate Bangalore',
    'lease takeover Bangalore', 'move-out listings', 'StayOs',
]

# Extra phrases per page (path relative to the repo root)
PAGES = {
    'index.html': ['rental map Bangalore', '1 RK for rent Bangalore', 'studio apartment for rent Bangalore',
                   '3 BHK for rent Bangalore', 'fully furnished flat for rent Bangalore', 'semi furnished flat Bangalore',
                   'PG alternative Bangalore', 'coliving Bangalore', 'shared room Bangalore', 'house for rent near me',
                   'list property for rent free', 'find tenant Bangalore', 'rental cost calculator Bangalore'],
    'dashboard.html': ['map of flats for rent Bangalore', 'houses for rent near me Bangalore', 'flats near metro Bangalore',
                       'rent near tech park Bangalore', 'rent near Outer Ring Road', '1 RK for rent Bangalore',
                       'fully furnished flat for rent Bangalore', 'bachelor friendly flats Bangalore',
                       'family flats for rent Bangalore', 'women only PG Bangalore', 'pet friendly flats Bangalore',
                       'post free rental ad Bangalore', 'list my flat for rent'],
    'home.html': ['property for rent in Bangalore', 'flat for rent Bengaluru', 'room for rent Bengaluru',
                  'monthly rent and deposit', 'house rules', 'book a house visit'],
    'about.html': ['about StayOs', 'free rental platform Bengaluru', 'no StayOs fees',
                   'rental site Bangalore', 'how StayOs works'],
    'legal.html': ['StayOs privacy policy', 'StayOs terms of use', 'rental platform terms India'],
    'login.html': ['StayOs login', 'sign in StayOs', 'manage rental listing Bangalore'],
    'signup.html': ['StayOs sign up', 'list property for rent free Bangalore', 'post rental ad free Bangalore',
                    'find tenant Bangalore', 'find replacement tenant Bangalore'],
    'tenant.html': ['renter dashboard', 'saved homes', 'rental alerts Bangalore', 'house visits'],
    'landlord.html': ['landlord dashboard', 'list my flat for rent Bangalore', 'find tenant Bangalore',
                      'manage rental listing', 'tenant visit requests'],
    'consent.html': ['landlord consent move-out', 'replacement tenant approval'],
    'admin.html': ['StayOs admin'],
    '404.html': ['StayOs'],
    'blog/index.html': ['renting guide Bangalore', 'rental agreement Bangalore', 'security deposit Bangalore',
                        'tenant tips Bengaluru', 'landlord tips India', 'neighbourhood guide Bangalore',
                        'best areas to rent in Bangalore', 'moving to Bangalore', 'rent vs PG Bangalore',
                        'cost of living Bangalore'],
    'blog/post.html': ['renting guide Bangalore', 'tenant tips Bengaluru', 'rental agreement Bangalore'],
    'rent/all.html': ['all homes for rent in Bangalore', 'rooms for rent in Bangalore by locality', 'flats for rent in Bangalore list'],
    'rent/index.html': ['areas to rent in Bangalore', 'best areas to live in Bangalore', 'flats for rent by area Bangalore',
                        'Koramangala rent', 'Indiranagar rent', 'HSR Layout rent', 'Whitefield rent', 'Bellandur rent',
                        'Sarjapur Road rent', 'BTM Layout rent', 'Electronic City rent', 'Marathahalli rent',
                        'Jayanagar rent', 'Hebbal rent', 'MG Road rent'],
}

# Descriptions for the pages that didn't have one (private pages keep noindex)
DESCRIPTIONS = {
    'tenant.html': 'Your renting overview on StayOs: visits, homes matching your alerts, saved homes and messages.',
    'landlord.html': 'Your listing overview on StayOs: visit requests, each home’s status, renewals, move-out approvals and messages.',
    'consent.html': 'A private link for a landlord to approve or decline a tenant’s move-out listing on StayOs.',
    'admin.html': 'The StayOs moderation console.',
    '404.html': 'This page isn’t on StayOs. Find rooms, flats and move-outs for rent in Bengaluru on the map.',
}


def area_keywords(name, pins):
    k = [f'flats for rent in {name}', f'rooms for rent in {name}', f'house for rent in {name}',
         f'1 BHK for rent in {name}', f'2 BHK for rent in {name}', f'1 RK for rent in {name}',
         f'single room for rent in {name}', f'PG in {name}', f'shared room in {name}', f'flatmates in {name}',
         f'replacement flatmate {name}', f'flats for rent in {name} on a map', f'fully furnished flat in {name}',
         f'{name} Bangalore rent', f'{name} Bengaluru rent']
    return k + [f'rent {p}' for p in pins]


def unique(seq):
    seen, out = set(), []
    for s in seq:
        if s.lower() not in seen:
            seen.add(s.lower()); out.append(s)
    return out


def attr(src, pattern):
    m = re.search(pattern, src)
    return html.unescape(m.group(1)) if m else ''


MANAGED = re.compile(
    r'<meta (?:name|property)="(?:keywords|author|twitter:title|twitter:description|twitter:image|'
    r'twitter:image:alt|og:image:alt|og:image:width|og:image:height|og:locale|geo\.region|geo\.placename|'
    r'geo\.position|ICBM)"[^>]*>')
BLOCK = re.compile(r'\n?<!-- seo -->.*?<!-- /seo -->', re.S)
esc = lambda s: html.escape(s, quote=True)


def process(path):
    src = open(path, encoding='utf-8').read()
    out = BLOCK.sub('', src)
    head_end = out.index('</head>')
    head, rest = out[:head_end], out[head_end:]
    # Drop the tags this script manages; a line left empty by that goes too
    lines = []
    for line in head.split('\n'):
        cut = MANAGED.sub('', line)
        if cut == line or cut.strip():
            lines.append(cut)
    head = '\n'.join(lines)

    title = attr(head, r'<title>([^<]*)</title>')
    desc = attr(head, r'<meta name="description" content="([^"]*)"')
    og_title = attr(head, r'<meta property="og:title" content="([^"]*)"') or title
    og_desc = attr(head, r'<meta property="og:description" content="([^"]*)"') or desc
    og_image = attr(head, r'<meta property="og:image" content="([^"]*)"')
    noindex = 'noindex' in attr(head, r'<meta name="robots" content="([^"]*)"')

    rel = path.replace('\\', '/')
    if rel.startswith('rent/') and rel not in ('rent/index.html', 'rent/all.html'):
        name = re.search(r'Homes for rent in ([^,]+), Bengaluru', og_title).group(1)
        pins = re.findall(r'\b560\d{3}\b', desc)
        keys = area_keywords(name, pins) + CORE
    else:
        keys = PAGES.get(rel, []) + ([] if noindex and rel not in ('login.html', 'signup.html') else CORE)

    tags = []
    if not desc and rel in DESCRIPTIONS:
        desc = og_desc = DESCRIPTIONS[rel]
        tags.append(f'<meta name="description" content="{esc(desc)}">')
    tags.append(f'<meta name="keywords" content="{esc(", ".join(unique(keys)))}">')
    tags.append('<meta name="author" content="StayOs">')
    tags.append('<meta property="og:locale" content="en_IN">')
    lat, lng = CENTRE
    tags += ['<meta name="geo.region" content="IN-KA">', '<meta name="geo.placename" content="Bengaluru">',
             f'<meta name="geo.position" content="{lat};{lng}">', f'<meta name="ICBM" content="{lat}, {lng}">']
    if og_image or not noindex:
        img = og_image or OG
        if not og_image:
            tags.append(f'<meta property="og:image" content="{img}">')
        if img == OG:
            tags.append('<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">')
            alt = OG_ALT
        elif '/assets/hoods/' in img:
            tags.append('<meta property="og:image:width" content="560"><meta property="og:image:height" content="785">')
            alt = f'Sketch of {og_title.split(" in ")[-1].split(" ·")[0]}'
        else:
            alt = og_title
        tags.append(f'<meta property="og:image:alt" content="{esc(alt)}">')
        if 'twitter:card' not in head:
            tags.append('<meta name="twitter:card" content="summary_large_image">')
        tags += [f'<meta name="twitter:title" content="{esc(og_title)}">',
                 f'<meta name="twitter:description" content="{esc(og_desc)}">',
                 f'<meta name="twitter:image" content="{esc(img)}">',
                 f'<meta name="twitter:image:alt" content="{esc(alt)}">']

    block = '<!-- seo -->\n' + '\n'.join(tags) + '\n<!-- /seo -->'
    # Right after the share tags if the page has them, otherwise at the end of <head>
    anchor = re.search(r'<meta name="twitter:card"[^>]*>', head)
    if anchor:
        head = head[:anchor.end()] + '\n' + block + head[anchor.end():]
    else:
        head = head.rstrip('\n') + '\n' + block + '\n'
    out = head + rest
    if out != src:
        open(path, 'w', encoding='utf-8').write(out)
    return out != src


def main():
    files = sorted(glob.glob('*.html') + glob.glob('blog/*.html') + glob.glob('rent/*.html'))
    changed = [f for f in files if process(f)]
    print(f'SEO tags checked on {len(files)} pages, {len(changed)} updated')


if __name__ == '__main__':
    main()
