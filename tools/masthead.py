"""The StayOs masthead, in one place: folio strip, ₹0 and Today's edition boxes, the wordmark and the
tagline. Styles are in assets/broadsheet.css (.sb-*). It sits between <!-- masthead --> markers on each
page, so edit BLOCK and rerun:  python3 tools/masthead.py

build_areas.py imports BLOCK for the rent pages. assets/views.js and dashboard.html carry their own
copies because they build or pack it differently. The home page keeps its StayOs text masthead.
"""
import re

RULE = ('<svg width="120" height="14" viewBox="0 0 120 14" aria-hidden="true"{flip}>'
        '<line x1="0" y1="7" x2="92" y2="7" stroke="#16130F" stroke-width=".8"></line>'
        '<circle cx="96" cy="7" r="1.2" fill="#16130F"></circle>'
        '<path d="M100 7 L106 1 L112 7 L106 13 Z" fill="none" stroke="#16130F" stroke-width="1"></path>'
        '<circle cx="106" cy="7" r="1.8" fill="#A3201C"></circle>'
        '<circle cx="117" cy="7" r="1.2" fill="#16130F"></circle></svg>')

BLOCK = f'''<!-- masthead -->
<div class="sb-top">
<div class="sb-folio"><span>Vol. I · The Bengaluru Edition</span><span data-today id="today"></span><span>Live in Bengaluru · more cities soon</span></div>
<div class="sb-row">
<div class="sb-ear"><b>₹0</b><div>StayOs fees, for renters and listers. Always.</div></div>
<a href="/" class="bs-mast sb-word" aria-label="StayOs home">StayOs</a>
<div class="sb-ear"><small>Today’s edition</small><div>Rooms, whole flats and move-out leases — on one map.</div></div>
</div>
<div class="sb-tag">{RULE.format(flip="")}<span>“All the homes. One map. No fees from us.” — The Bengaluru Rental Register</span>{RULE.format(flip=' style="transform: scaleX(-1)"')}</div>
</div>
<!-- /masthead -->'''

FILES = ['404.html', 'about.html', 'blog/index.html', 'blog/post.html', 'consent.html', 'contact.html',
         'home.html', 'legal.html', 'login.html', 'resources.html', 'signup.html']

if __name__ == '__main__':
    for f in FILES:
        s = open(f, encoding='utf-8').read()
        n, c = re.subn(r'<!-- masthead -->.*?<!-- /masthead -->', lambda m: BLOCK, s, flags=re.S)
        if c != 1:
            raise SystemExit(f'{f}: expected one masthead block, found {c}')
        if n != s:
            open(f, 'w', encoding='utf-8').write(n)
    print('Masthead synced on', len(FILES), 'pages')
