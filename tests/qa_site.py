"""Static QA over the built site: links, anchors, metadata, indexing, and leftover references to retired services."""
import glob, os, re, sys, html, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP = ('_src', 'assets', 'tests', '.git', 'node_modules')
pages = []
for d, dirs, files in os.walk(ROOT):
    dirs[:] = [x for x in dirs if x not in SKIP and not x.startswith('.')]
    for f in files:
        if f.endswith('.html'):
            pages.append(os.path.join(d, f))

problems = collections.Counter()
def bad(kind, msg):
    problems[kind] += 1
    print(f'  [{kind}] {msg}')

def url_of(p):
    rel = os.path.relpath(p, ROOT)
    return '/' + ('' if rel == 'index.html' else rel[:-len('index.html')] if rel.endswith('/index.html') else rel)

ids = {}
for p in pages:
    s = open(p).read()
    ids[url_of(p)] = set(re.findall(r'\bid="([^"]+)"', s)) | set(re.findall(r"\bname=\"([^\"]+)\"", s))

print('== internal links')
for p in sorted(pages):
    s = open(p).read()
    here = url_of(p)
    for href in set(re.findall(r'href="([^"]+)"', s)):
        h = html.unescape(href)
        if h.startswith(('http', 'mailto:', 'tel:', 'data:', '//')):
            continue
        path, _, frag = h.partition('#')
        path = path.split('?')[0]
        if not path:
            if frag and frag not in ids[here]:
                bad('anchor', f'{here} -> #{frag} (not on this page)')
            continue
        target = path if path.startswith('/') else os.path.normpath(os.path.join(os.path.dirname(here), path))
        if not target.startswith('/'):
            target = '/' + target
        fs = os.path.join(ROOT, target.strip('/'))
        if os.path.isdir(fs) or target.endswith('/'):
            fs = os.path.join(ROOT, target.strip('/'), 'index.html')
        if not os.path.exists(fs):
            bad('link', f'{here} -> {h} (no {os.path.relpath(fs, ROOT)})')
            continue
        if frag:
            tgt_ids = ids.get(target if target.endswith('/') else target + '/')
            if tgt_ids is None:
                tgt_ids = set(re.findall(r'\bid="([^"]+)"', open(fs).read()))
            if frag not in tgt_ids:
                bad('anchor', f'{here} -> {h} (no #{frag} there)')

print('== metadata')
PUBLIC = {'/', '/how-it-works/', '/expert/', '/academy/', '/ai/', '/pricing/', '/coaches/', '/about/', '/resources/', '/book/',
          '/privacy/', '/terms/', '/refunds/', '/cookies/'}
# every guide has its own page, listed once in _src/guides_data.py
sys.path.insert(0, os.path.join(ROOT, '_src'))
from guides_data import PAGES as GUIDE_PAGES
PUBLIC |= {f'/resources/{v[0]}/' for v in GUIDE_PAGES.values()}
sitemap = set(re.findall(r'<loc>https?://[^/]+(/[^<]*)</loc>', open(os.path.join(ROOT, 'sitemap.xml')).read()))
for p in sorted(pages):
    u, s = url_of(p), open(p).read()
    noindex = 'name="robots" content="noindex"' in s
    if u in PUBLIC:
        if noindex: bad('index', f'{u} is public but noindex')
        if u not in sitemap: bad('sitemap', f'{u} is public but not in the sitemap')
        for tag, pat in (('title', r'<title>(.+?)</title>'), ('desc', r'<meta name="description" content="(.+?)">'),
                         ('canonical', r'<link rel="canonical" href="(.+?)">'), ('og', r'<meta property="og:title"')):
            if not re.search(pat, s, re.S): bad('meta', f'{u} has no {tag}')
        d = re.search(r'<meta name="description" content="(.+?)">', s, re.S)
        if d and len(html.unescape(d.group(1))) > 160: bad('meta', f'{u} description {len(html.unescape(d.group(1)))} chars')
        t = re.search(r'<title>(.+?)</title>', s, re.S)
        if t and len(html.unescape(t.group(1))) > 62: bad('meta', f'{u} title {len(html.unescape(t.group(1)))} chars')
    elif u != '/404.html' and not noindex and u not in ('/services/', '/cv-review/'):
        bad('index', f'{u} is not public and not noindex')
    if u in sitemap and u not in PUBLIC: bad('sitemap', f'{u} in sitemap but not public')
for u in sitemap - {url_of(p) for p in pages}:
    bad('sitemap', f'{u} in sitemap but no page built')

print('== duplicate titles and descriptions')
for what, pat in (('title', r'<title>(.+?)</title>'), ('description', r'<meta name="description" content="(.+?)">')):
    seen = collections.defaultdict(list)
    for p in pages:
        u = url_of(p)
        if u not in PUBLIC: continue
        m = re.search(pat, open(p).read(), re.S)
        if m: seen[m.group(1)].append(u)
    for v, us in seen.items():
        if len(us) > 1: bad('duplicate', f'same {what} on {", ".join(us)}: {v[:60]}')

print('== guides')
for gid, (slug, _, related) in GUIDE_PAGES.items():
    f = os.path.join(ROOT, 'resources', slug, 'index.html')
    if not os.path.exists(f): bad('guide', f'no page for {gid}'); continue
    if open(f).read().count('<h1>') != 1: bad('guide', f'{slug} should have one h1')
    if f'id="{gid}"' not in open(os.path.join(ROOT, 'resources', 'index.html')).read(): bad('guide', f'old link #{gid} no longer lands on the index')
    if gid in related: bad('guide', f'{slug} recommends itself')

print('== retired services still named')
RETIRED = ['CV &amp; LinkedIn', 'CV & LinkedIn', 'Offer Evaluation', 'Mock Interview + Feedback',
           'Progress Session', 'cv-linkedin', 'offer-negotiation']
for p in sorted(pages):
    s, u = open(p).read(), url_of(p)
    for r in RETIRED:
        if r in s: bad('retired', f'{u} still says "{r}"')

print('== prices')
for p in sorted(pages):
    s, u = open(p).read(), url_of(p)
    if '$750' in s: bad('price', f'{u} still shows $750 for the Full Journey')
    # plans replaced by the Prep Pass are no longer offered (the legal pages may still name subscriptions bought earlier)
    for old in ('Practice Pass', '$100/mo', '$150 a month', '$20/month', '$400/month', 'All Access'):
        if u in PUBLIC and u not in ('/privacy/', '/terms/', '/refunds/') and old in s: bad('price', f'{u} still says "{old}"')

print('== pricing structure')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_src'))
import pricing as PR
for p in sorted(pages):
    s, u = open(p).read(), url_of(p)
    SHOWN = {'/pricing/': list(PR.BUNDLES + PR.SOLO), '/ai/': list(PR.BUNDLES), '/academy/': ['academy90', 'essential90', 'pro90']}
    SOLD = {k: [i for i in v if PR.on_sale(PR.PASSES[i])] for k, v in SHOWN.items()}
    if u in SOLD:
        for pl in (PR.PASSES[k] for k in SOLD[u]):
            if f'>${pl["price"]}<' not in s: bad('pricing', f'{u} does not show ${pl["price"]} for {pl["name"]}')
            # One button on its card. A product page says the price once more at its foot, so at most one more there.
            n = s.count(f'data-plan-cta="{pl["id"]}"')
            if not 1 <= n <= (1 if u == '/pricing/' else 2): bad('pricing', f'{u} has {n} buy buttons for {pl["name"]}')
            if s.count(f'data-plan="{pl["id"]}"') != 1: bad('pricing', f'{u} should show {pl["name"]} once')
        for x in set(re.findall(r'data-plan-cta="([^"]+)"', s)) - set(SOLD[u]): bad('pricing', f'{u} has a buy button for {x}, which is not sold there')
        for needle in ('Build your foundations and put them into practice.', 'Master your interview performance through intensive practice and advanced analytics.', {'/pricing/': 'Try Mada for free', '/ai/': 'Try a Free Interview', '/academy/': 'Try for Free'}[u]):
            if needle not in s: bad('pricing', f'{u} is missing "{needle}"')
        if 'Unlimited' in s or 'Prep Pass Plus' in s: bad('pricing', f'{u} still names a retired plan')
        # Mada AI Interviews has no price of its own, and a pass that is coming soon has no buy button.
        if '$79' in s: bad('pricing', f'{u} still shows the $79 price')
        for pl in PR.PASSES.values():
            if not PR.on_sale(pl) and f'plan={pl["id"]}' in s: bad('pricing', f'{u} links to buying {pl["name"]}, which is not on sale')
        # Planned for Pro and not built: must not be described as available.
        for soon in ('timestamp', 'Missed opportunity', 'Significant mistake', 'readiness analytics', 'targeted mistake', 'mistake classification'):
            if soon.lower() in s.lower(): bad('pricing', f'{u} advertises "{soon}", which is not built')
    if u == '/pricing/':
        order = [s.find(f'id="{x}"') for x in ('bundles', 'academy', 'experts', 'faq')]
        if -1 in order or order != sorted(order): bad('structure', f'/pricing/ sections out of order: {order}')
    if u in PUBLIC and u not in ('/terms/', '/refunds/', '/pricing/', '/faq/') and re.search(r'Prep Pass|(30|90)-Day Pass', re.sub(r'<summary>I bought a 30-Day or 90-Day Prep Pass.*?</details>', '', s, flags=re.S)): bad('pricing', f'{u} still names the Prep Pass')
    if re.search(r'<nav.*?</nav>', s, re.S) and '>Coaching</a>' in s: bad('naming', f'{u} still links to "Coaching"')
    nav = re.search(r'<ul class="nav-links">(.*?)</ul>', s, re.S)
    if nav and re.findall(r'>([^<>]+)</a>', nav.group(1)) != ['Home', 'Academy', 'AI Interviews', 'Experts', 'Pricing', 'Coaches', 'Resources', 'About']: bad('naming', f'{u} navigation is not the three products')
    if u in PUBLIC and re.search(r'Mada AI(?! Interviews)', re.sub(r'<!--.*?-->|<script.*?</script>', '', s, flags=re.S)): bad('naming', f'{u} says "Mada AI" without "Interviews"')
    if re.search(r'Academy Pass|Pro Pass \+ Expert', s): bad('naming', f'{u} names a pass that is not sold')
    if u == '/ai/':
        order = [s.find(x) for x in ('id="pricing"', 'id="tools"', 'id="compare"', 'id="trust"', 'id="faq"')]
        if -1 in order or order != sorted(order): bad('structure', f'/ai/ sections out of order: {order}')
        if s.count('id="pricing"') != 1: bad('structure', '/ai/ must have a single pricing section')
print('== product pages: hero, then prices, then the page, then the price once more')
SELLING = {'/academy/': 'id="pricing"', '/ai/': 'id="pricing"', '/expert/': 'id="services"'}
for p in sorted(pages):
    s, u = open(p).read(), url_of(p)
    if u in SELLING:
        hero = re.search(r'<header class="subhero.*?</header>', s, re.S).group(0)
        if '$' in hero: bad('hero', f'{u} shows a price in the hero')
        if hero.count('class="btn ') != 2 or 'data-hero-cta' not in hero: bad('hero', f'{u} hero should have one way to buy and one free way in')
        if f'href="#{SELLING[u][4:-1]}"' not in hero: bad('hero', f'{u} hero button does not lead to the prices')
        after = s[s.index('</header>', s.index('<header class="subhero')) + 9:].lstrip()
        if SELLING[u] not in after[:after.index('>') + 1]: bad('structure', f'{u}: the prices are not straight after the hero')
        for need in ('class="cta-band recap"', 'data-buy-bar'):
            if s.count(need) != 1: bad('structure', f'{u} should have one {need}')
        if 'No automatic renewal' not in s and u != '/expert/': bad('pricing', f'{u} does not say that nothing renews')
    # The 1% booking fee is said in the terms and on the booking page, never beside the prices (Hani, 31 Dec 2026). The mentorship is always by the month.
    if u == '/terms/' and '1% booking fee' not in s: bad('fee', 'the terms no longer mention the booking fee')
    if u != '/terms/' and re.search(r'booking fee|1% fee', s): bad('fee', f'{u} shows the booking fee')
    if u in ('/', '/expert/') and 'id="meet-the-coaches"' not in s: bad('coaches', f'{u} does not show the coaches')
    if re.search(r'\$50(?!/month|<small>/month| a month|\d|,)', re.sub(r'<script.*?</script>', '', s, flags=re.S)): bad('price', f'{u} shows $50 without "a month"')
    if 'Free, with an account' in s: bad('naming', f'{u} says the readiness check needs an account')
print('== scripts call the server functions beside the database')
for p in sorted(glob.glob(os.path.join(ROOT, 'assets/js/*.js'))):
    s = open(p).read()
    if '/functions/v1/' in s and 'forceFunctionRegion=eu-central-1' not in s: bad('slow', f'{p} calls a server function without near()')
    if re.search(r"fetch\([^;\n]*\+ (path\b|'/functions/v1/)", s): bad('slow', f'{p} has a call that does not go through near()')
print()
print('PROBLEMS:', dict(problems) or 'none')
sys.exit(1 if problems else 0)
