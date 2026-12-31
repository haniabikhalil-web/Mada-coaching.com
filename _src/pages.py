"""Page content. Each function builds one page."""
import re
import json
import html as _html
from build import (Ctx, page, icon, faq, cta_band, intro_btn, book_href, waitlist_href, mailto, C)
import seo as SEO
import pricing as PR
from data import (CASES_ADVERTISED, STAGES, FULL_JOURNEY, AI_TOOLS, HANI, COACHES, TESTIMONIALS, SEGMENTS, PRINCIPLES, faq_full)


# ---------------------------------------------------------------- shared blocks
def journey_block(ctx, link=True):
    cards = []
    for s in STAGES:
        rise = ' rise' if s['phase'] == 'rise' else ''
        lis = ''.join(f'<li>{b}</li>' for b in s['bullets'])
        cards.append(f'''<a class="step{rise} reveal" href="{ctx.url('expert#' + s['id'])}" style="text-decoration:none;color:inherit">
  <div class="step-top">{icon(s['icon'])}<span class="num">{s['num']}</span></div>
  <h3>{s['name']}</h3><p>{s['line']}</p><ul>{lis}</ul></a>''' if link else
                     f'''<div class="step{rise} reveal">
  <div class="step-top">{icon(s['icon'])}<span class="num">{s['num']}</span></div>
  <h3>{s['name']}</h3><p>{s['line']}</p><ul>{lis}</ul></div>''')
    return f'''<div class="journey-labels" aria-hidden="true"><span>Get in</span><span class="rise">Rise</span></div>
<div class="journey">{''.join(cards)}</div>'''


HOME_COACHES = ['Hani Abi Khalil', 'Ana Bonilla', 'Alberto Sinibaldi', 'Samer Rayess', 'Karim Chamesddine']


def more_coaches_card(ctx, n):
    return f'''<a class="card reveal" href="{ctx.url('coaches')}" style="display:flex;flex-direction:column;justify-content:center;gap:10px;text-decoration:none;color:inherit">
  <h3>See the other coaches</h3>
  <p class="muted">Ex-MBB, Tier 2 strategy firms and Big Four strategy practices. Filter by firm or school.</p>
  <span class="link-more">Meet all our coaches</span>
</a>'''


def coach_cards(ctx, names=None):
    out = []
    pool = COACHES if names is None else [next(c for c in COACHES if c['name'] == n) for n in names]
    for c in pool:
        if c.get('photo'):
            avatar = f'<img src="{ctx.asset("img/" + c["photo"])}" alt="{c["name"]}" width="84" height="84" loading="lazy">'
        else:
            initials = ''.join(w[0] for w in c['name'].split()[:2])
            avatar = f'<span class="avatar" aria-hidden="true">{initials}</span>'
        rows = []
        if c.get('prev'):
            rows.append(f'<div class="coach-row"><span class="k">Experience</span><span>{c["prev"]}</span></div>')
        if c.get('edu'):
            rows.append(f'<div class="coach-row"><span class="k">Education</span><span>{"<br>".join(c["edu"])}</span></div>')
        foot = []
        if c.get('count'):
            foot.append(f'<span><b style="color:var(--ink)">{c["count"]}</b> candidates coached</span>')
        if c.get('linkedin'):
            foot.append(f'<a href="{c["linkedin"]}" target="_blank" rel="noopener" aria-label="{c["name"]} on LinkedIn">LinkedIn <span class="arrow" aria-hidden="true">&rarr;</span></a>')
        foot_html = f'<div class="card-foot">{"".join(foot)}</div>' if foot else ''
        role_html = f'<p class="role">{c["role"]}</p>' if c.get('role') else ''
        out.append(f'''<div class="card coach-card reveal" data-companies="{'|'.join(c['companies'])}" data-schools="{'|'.join(c['schools'])}">
  <div class="coach">{avatar}
  <div><h3>{c['name']}</h3>{role_html}</div></div>
  <div class="coach-rows">{''.join(rows)}</div>
  {foot_html}
</div>''')
    return ''.join(out)


def coach_filters():
    """Two searchable filters (assets/js/site.js builds the suggestion lists from the coach cards)."""
    def box(key, label, ph):
        return (f'<div class="cb" data-coach-filter="{key}"><label for="f-{key}">{label}</label>'
                f'<input id="f-{key}" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="f-{key}-list" '
                f'autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="{ph}">'
                f'<button type="button" class="cb-clear" aria-label="Clear {label.lower()} filter" hidden>&times;</button>'
                f'<ul class="cb-list" id="f-{key}-list" role="listbox" aria-label="{label} suggestions" hidden></ul></div>')
    return f'''<div class="coach-filters" role="group" aria-label="Filter coaches">
  {box('companies', 'Company', 'Search companies')}
  {box('schools', 'School', 'Search schools')}
  <button class="filter" type="button" id="f-reset" hidden>Clear filters</button>
  <p class="muted small" id="f-count" aria-live="polite"></p>
</div>'''


def text_link(label, href, track='', extra=''):
    """The one tertiary action style: a plain link with an arrow, never underlined, never inside a sentence."""
    t = f' data-lp="{track}"' if track else ''
    return f'<a class="link-more" href="{href}"{t}{extra}>{label}</a>'


def feedback_cards():
    """Candidate feedback in the same card as the Mada AI candidate experiences: initial, name, where from, what they said, who coached them.
    Where every piece of feedback shares the same role ("Consulting candidate"), the card shows only the country and the section says the role once.
    A long piece of feedback takes the full row so one tall card does not stretch its neighbours into empty space."""
    roles = {loc.split(' &middot; ')[0] for _q, _n, loc, _c in TESTIMONIALS}
    shared = len(roles) == 1
    out = []
    for q, n, loc, coaches in TESTIMONIALS:
        tag = loc.split(' &middot; ', 1)[1] if shared and ' &middot; ' in loc else loc
        wide = ' fb-wide' if len(plain(q)) > 420 else ''
        by = (f'<div class="fb-by"><span>Coached by</span><ul class="lp-chips">{"".join(f"<li>{c}</li>" for c in coaches)}</ul></div>'
              if coaches else '')
        out.append(f'''<figure class="lp-person fb{wide} reveal"><div class="lp-person-top"><span class="lp-av" aria-hidden="true">{n[0]}</span><div><h3>{n}</h3><span class="tag">{tag}</span></div></div>
<blockquote><p>{q}</p></blockquote>{by}</figure>''')
    return ''.join(out)


def segments_block():
    out = []
    for name, phase, line, need in SEGMENTS:
        badge = '<span class="badge get">Get in</span>' if phase == 'get' else '<span class="badge rise">Rise</span>'
        out.append(f'''<div class="card reveal"><div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:10px">
<h3 style="margin:0">{name}</h3>{badge}</div><p style="color:var(--ink);margin-bottom:6px">{line}</p><p class="small">Needs: {need}</p></div>''')
    return ''.join(out)


def principles_block():
    out = []
    for i, (ic, t, d) in enumerate(PRINCIPLES):
        dark = ' dark' if i == 0 else ''
        out.append(f'<div class="card{dark} reveal">{icon(ic)}<h3>{t}</h3><p>{d}</p></div>')
    return ''.join(out)


# ---------------------------------------------------------------- home
def hero_ai_btn(ctx):
    """Primary landing-page CTA: start the free first AI interview (funnel entry). Falls back to plain Mada AI wording when the free interview is off."""
    text = 'Test your skills with a free AI interview' if C.FREE_FIRST_LIVE else 'Practise with Mada AI'
    return f'<a class="btn btn-primary" href="{ctx.url("ai/case-practice/start")}">{text} <span class="arrow" aria-hidden="true">&rarr;</span></a>'


def callout(ic, title, text, action, cls=''):
    """A guidance card with an icon, one sentence and one action. Used wherever a page points to a next step."""
    return f'''<div class="callout reveal{' ' + cls if cls else ''}">{icon(ic)}<div class="callout-body"><h3>{title}</h3><p>{text}</p></div><div class="callout-act">{action}</div></div>'''


def learn_footer(u):
    """The two cards under a Mada AI learning tool: a coach, and the learner's account."""
    def nav(href, ic, title, text, cta):
        return (f'<a class="m-nav-card" href="{href}"><span class="m-icon">{icon(ic, wrap=False)}</span><span class="m-nav-body">'
                f'<span class="m-nav-title">{title}</span><span class="m-nav-text">{text}</span>'
                f'<span class="m-nav-cta">{cta} <span class="m-link-arrow" aria-hidden="true">&rarr;</span></span></span></a>')
    return ('<div class="m-nav-grid m-nav-pair">'
            + nav(u('expert'), 'people', 'Learn with an expert', 'Complement your learning with personalised guidance from an experienced consulting coach.', 'Work with a Mada coach')
            + nav(u('ai/account'), 'dashboard', 'Your Mada account', 'Manage your membership, access your learning tools and track your progress.', 'Go to My Mada')
            + '</div>')


def home_ai_tools():
    """Only what a candidate can actually use today, by product name."""
    tools = []
    if C.LEARN_LISTED:
        tools.append(('book', 'Mada Academy'))
    if C.AI_PRACTICE_LIVE:
        tools.append(('mic', 'Case Interviews'))
    if C.MATHS_PAID_LIVE:
        tools.append(('bolt', 'Case Math Mastery'))
    if C.READINESS_LIVE and C.READINESS_LISTED:
        tools.append(('search', 'Readiness Assessment'))
    return tools


def home():
    import home_blocks as H
    ctx = Ctx('')
    u = ctx.url
    arrow = '<span class="arrow" aria-hidden="true">&rarr;</span>'

    hero = f'''<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada AI &middot; Mada Experts</p>
  <h1 class="h1-lines"><span>Learn smarter.</span> <span>Practise better.</span> <span>Interview confidently.</span></h1>
  <p class="lede">Learn the fundamentals, practise realistic interviews and get guidance from experienced consultants, all in one place.</p>
  <div class="btn-row"><a class="btn btn-primary" href="{u('ai/learn')}" data-lp="get_started">Get started for free</a><a class="btn btn-ghost" href="#pillars">Explore Mada</a>{intro_btn(ctx, 'btn-text')}</div>
</div></header>'''

    coaches = f'''<section><div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow">The people behind it</p>
      <h2>Coaches who have been hired, and have done the hiring</h2>
      <p class="lede">Consultants from the firms you are applying to, who have sat on the interviewer&rsquo;s side of the table.</p>
    </div>
    <div class="grid g3">{coach_cards(ctx, HOME_COACHES)}{more_coaches_card(ctx, len(COACHES) - len(HOME_COACHES))}</div>
</div></section>'''

    stories = f'''<section><div class="wrap">
    <div class="section-head reveal"><p class="eyebrow">In their words</p><h2>Real people. Real progress.</h2>
      <p class="lede">Feedback from consulting candidates, and the coaches who worked with them.</p></div>
    <div class="lp-persons fb-grid">{feedback_cards()}</div>
</div></section>'''

    journey = f'''<section><div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow">Where you are in your career</p>
      <h2>From your first application to your next career move</h2>
      <p class="lede">Four stages, and the three pillars support you across all of them. The stages say where you are; the pillars say how Mada helps.</p>
    </div>
    {journey_block(ctx)}
    <p class="lp-foot reveal">Each stage links to the Mada Experts services built for it. Learning and practice run alongside all four.</p>
</div></section>'''

    close = f'''<section class="tight"><div class="wrap">
  <div class="cta-band reveal">
    <h2>Your consulting journey starts here.</h2>
    <p>Learn at your own pace, practise with confidence, and get expert guidance whenever you need it.</p>
    <div class="btn-row"><a class="btn btn-light" href="{u('ai/learn')}" data-lp="get_started_end">Get started for free {arrow}</a>{intro_btn(ctx, 'btn-ghost', 'Book a free intro call')}</div>
    <span class="sun" aria-hidden="true"></span>
  </div>
</div></section>'''

    body = (hero + H.credibility(icon) + H.pillars(u, icon, arrow) + H.cycle(u, icon, arrow) + H.example(icon)
            + journey + H.start_picker(u, arrow) + coaches + stories + close)
    page('', 'Consulting interview prep &amp; career coaching | Mada Coaching',
         'Learn case solving, practise interviews and get scored reports with Mada AI, and get one-to-one coaching from '
         'experienced consultants and official interviewers.',
         body, ctx, extra_js=('js/home.js',), ld=SEO.home())


def how_it_works():
    ctx = Ctx('how-it-works')
    u = ctx.url
    stage_detail = []
    details = {
        'position': ('Before you apply anywhere, decide where you can realistically win and make that obvious on paper.',
                     ['A target list across MBB, Tier 2 strategy firms, Big Four strategy practices and boutiques', 'The right office and entry level for your profile', 'A CV and LinkedIn that read as consulting evidence', 'A one-minute story that ties it together']),
        'connect': ('Most offers start with a conversation. Turn networking into a plan rather than a series of cold messages.',
                    ['Who to talk to at each firm and office', 'Outreach that leads with a real question', 'Where a referral matters, and how to earn one', 'An application timeline you can actually keep']),
        'land': ('Interviews reward structured thinking under pressure, which is built through practice with people who have interviewed for real.',
                 ['Case interviews in the format your target firm uses', 'Fit stories that survive the follow-up questions', 'Offer evaluation, including level, package and Gulf allowances', 'A negotiation plan, rehearsed before the call']),
        'progress': ('Getting into consulting is hard. Staying in consulting can be even harder. This is the part most coaching stops before.',
                     ['Your first 90 days: learn how the team works and own something early', 'Reviews, feedback and how performance decisions are made', 'Staffing, managers and partners', 'When and how to make the case for promotion']),
    }
    for s in STAGES:
        intro, items = details[s['id']]
        rise = s['phase'] == 'rise'
        lis = ''.join(f'<li>{x}</li>' for x in items)
        stage_detail.append(f'''<div class="split reveal" style="padding:40px 0;border-top:1px solid var(--line);align-items:start">
  <div><span class="badge {'rise' if rise else 'get'}">{'Rise' if rise else 'Get in'} &middot; Step {s['num']}</span>
    <h2 style="margin-top:16px">{s['name']}</h2><p class="lede" style="margin-top:12px">{s['line']}</p></div>
  <div><p>{intro}</p><ul class="checks">{lis}</ul>
    <p style="margin-top:20px"><a class="btn btn-ghost" href="{u('expert#' + s['id'])}">{s['name']} services and prices</a></p></div>
</div>''')

    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">How it works</p>
  <h1>One method, from first target list to first promotion</h1>
  <p class="lede">Mada breaks a consulting career move into four steps. Use one, or let us carry you through all of them.</p>
  <div class="btn-row">{intro_btn(ctx)}</div>
</div></header>

<section>
  <div class="wrap">
    {journey_block(ctx)}
  </div>
</section>

<section class="bg-mist">
  <div class="wrap">
    <div class="section-head reveal"><p class="eyebrow">Working with Mada</p><h2>What happens when you get in touch</h2></div>
    <div class="grid g4">
      <div class="card reveal"><span class="tag">1 &middot; Intro call</span><h3>Tell us where you are</h3><p>A free 20-minute call. We&rsquo;ll tell you where to start, or honestly if we&rsquo;re not the right help.</p></div>
      <div class="card reveal"><span class="tag">2 &middot; Matching</span><h3>We pick your coach</h3><p>Based on your target firms, level and what you need. Every coach is vetted by the Mada team.</p></div>
      <div class="card reveal"><span class="tag">3 &middot; Sessions</span><h3>Live 1:1 sessions</h3><p>Work with your coach at the step where you need help: a single session, a package or the Full Journey.</p></div>
      <div class="card dark reveal"><span class="tag">4 &middot; Beyond the offer</span><h3>Stay for Progress</h3><p>Your first 90 days, reviews and promotion, with someone outside the problem.</p></div>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <div class="section-head reveal"><p class="eyebrow">The four steps in detail</p><h2>What we work on at each step</h2></div>
    {''.join(stage_detail)}
  </div>
</section>

<section class="bg-navy">
  <div class="wrap">
    <div class="split">
      <div class="reveal"><p class="eyebrow">Between sessions</p>
        <h2>Practise more with Mada AI</h2></div>
      <div class="reveal"><p>Mada AI is a set of self-serve tools for learning case solving, practising case interviews and building case math speed, for when repetition matters.</p>
        <p>Mada AI brings together the Mada Academy, case and fit interviews, Case Math Mastery and the Readiness Assessment. They are available now, alongside every Mada Experts service.</p>
        <div class="btn-row" style="margin-top:24px"><a class="btn btn-light" href="{u('ai')}">Meet Mada AI</a></div></div>
    </div>
  </div>
</section>
{cta_band(ctx)}
'''
    page('how-it-works', 'How it works',
         'Mada breaks a consulting career move into four steps: Position, Connect, Land and Progress. Use one, or work through all four with a coach.',
         body, ctx)


# ---------------------------------------------------------------- services
def book_btn(key, label, text, cls='btn-light', track='book'):
    href = book_href(key, label)
    ext = ' target="_blank" rel="noopener"' if href.startswith('http') else ''
    size = '' if cls == 'btn-primary' and key == 'full-journey' else ' btn-sm'
    return (f'<a class="btn {cls}{size}" href="{href}"{ext} data-lp="{track}" data-lp-value="{key}">'
            f'{text}</a>')


def svc_row(ctx, svc, rise=False, stage=None, stage_anchor=False):
    """One coaching offering. Price and booking sit together in a compact footer, not in a tall coloured panel."""
    inc_items = svc.get('includes', [])
    inc = f'<ul class="checks cols">{"".join(f"<li>{x}</li>" for x in inc_items)}</ul>' if inc_items else ''
    label = svc['name'].split(' <span')[0].replace('&amp;', '&')
    cta = svc.get('cta', 'Book')
    plain = re.sub(r'<[^>]+>', '', label).strip()
    btns = book_btn(svc['key'], plain, cta, 'btn-primary')
    pkg = ''
    if svc.get('package'):
        k, pname, pprice = svc['package']
        btns += book_btn(k, pname, f'{pname} &middot; {pprice}', 'btn-ghost btn-sm', 'book_package')
        pkg = f'<span class="svc-pkg">or {pname} <b>{pprice}</b></span>'
    r = ' rise' if rise else ''
    tag = (f'<p class="svc-stage"><span class="svc-stage-n">{stage["num"]}</span>{stage["name"]}</p>' if stage else '')
    anchor = f' data-stage="{stage["id"]}"' if stage else ''
    jump = f'<span class="svc-anchor" id="{stage["id"]}" aria-hidden="true"></span>' if stage_anchor else ''
    return f'''<div class="svc-card{r} reveal" id="{svc['key']}"{anchor}>{jump}
  <div class="svc-main">
    {tag}
    <div class="svc-head"><h3>{svc['name']}</h3></div>
    <p class="svc-fmt">{svc['format']}</p>
    <p class="outcome">{svc['outcome']}</p>
    {inc}
    <details class="svc-more"><summary>More about this session</summary>
      <p class="desc">{svc['desc']}</p>
      <p class="svc-best"><b>Best for</b> {svc['best']}</p>
    </details>
  </div>
  <div class="svc-foot">
    <span class="svc-amt">{svc['expert']}</span>{pkg}
    <span class="svc-btns">{btns}</span>
  </div>
</div>'''


def svc_card(ctx, svc, rise=False, stage=None, stage_anchor=False):
    """One coaching service as a fixed-width card in the scrolling row. Every card uses the same six rows, so the stage tag,
    title, outcome, list, best-for box and price line up across the whole row whatever the card says."""
    label = svc['name'].split(' <span')[0].replace('&amp;', '&')
    plain_name = re.sub(r'<[^>]+>', '', label).strip()
    cta = svc.get('cta', 'Book')
    inc = ''.join(f'<li>{x}</li>' for x in svc.get('includes', []))
    btns = book_btn(svc['key'], plain_name, cta, 'btn-primary')
    pkg = ''
    if svc.get('package'):
        k, pname, pprice = svc['package']
        pkg = book_btn(k, pname, f'{pname} &middot; {pprice}', 'btn-ghost', 'book_package')
    jump = f'<span class="svc-anchor" id="{stage["id"]}" aria-hidden="true"></span>' if stage_anchor else ''
    r = ' rise' if rise else ''
    return f'''<article class="sv-card{r}" id="{svc['key']}" data-stage="{stage['id']}">{jump}
  <p class="sv-stage"><span>{stage['num']}</span>{stage['name']}</p>
  <div class="sv-title"><h3>{svc['name']}</h3><p class="sv-fmt">{svc['format']}</p></div>
  <p class="sv-outcome">{svc['outcome']}</p>
  <ul class="sv-list">{inc}</ul>
  <p class="sv-best"><b>Best for</b>{svc['best']}</p>
  <div class="sv-foot"><div class="sv-price"><b>{svc['expert']}</b></div><div class="sv-btns">{btns}{pkg}</div></div>
</article>'''


def plain(markup):
    """The visible words of a snippet of page HTML: no tags, no entities, single-spaced."""
    txt = re.sub(r'<[^>]+>', ' ', markup)
    return re.sub(r'\s+', ' ', _html.unescape(txt)).strip()


def expert_offers():
    """Every live coaching offering, as (name, price, outcome), for the page's structured data."""
    out = []
    for st in STAGES:
        for svc in st.get('services', []):
            name = plain(svc['name'])
            out.append((name, svc['expert'].lstrip('$'), svc['outcome']))
            if svc.get('package'):
                _, pname, pprice = svc['package']
                out.append((f'{name} — {pname}', pprice.lstrip('$'), svc['outcome']))
    fj = FULL_JOURNEY
    out.append(('The Full Journey', fj['expert'].lstrip('$'), fj['outcome']))
    return out


def services():
    ctx = Ctx('expert')
    u = ctx.url
    cards = []
    for st in STAGES:
        for i, x in enumerate(st['services']):
            cards.append(svc_card(ctx, x, st['phase'] == 'rise', st, stage_anchor=(i == 0)))
    tabs = ''.join(f'<button type="button" class="sv-tab{" is-on" if i == 0 else ""}" data-stage="{st["id"]}" aria-pressed="{"true" if i == 0 else "false"}"><span class="sv-tab-n">{st["num"]}</span>{st["name"]}</button>'
                   for i, st in enumerate(STAGES))
    chev_l = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    chev_r = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    carousel = f'''<div class="sv" data-sv>
    <div class="sv-bar">
      <div class="sv-tabs" role="group" aria-label="Jump to a step">{tabs}</div>
      <div class="sv-arrows"><button type="button" class="sv-arrow" data-dir="-1" aria-label="Previous service">{chev_l}</button><button type="button" class="sv-arrow" data-dir="1" aria-label="Next service">{chev_r}</button></div>
    </div>
    <div class="sv-track" tabindex="0" role="region" aria-label="Mada Experts services, scroll sideways">{"".join(cards)}</div>
    <p class="sv-hint">Swipe or use the arrows. Each step has its own services.</p>
  </div>'''
    fj = FULL_JOURNEY
    fj_inc = ''.join(f'<li>{x}</li>' for x in fj['includes'])
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada Experts</p>
  <h1>Expert guidance. At every stage of your career.</h1>
  <p class="lede">Work one to one with experienced consultants, from your first application to your career once you are in.</p>
  <div class="btn-row"><a class="btn btn-primary" href="#services">See services and prices</a>{intro_btn(ctx, 'btn-ghost', 'Book a free intro call')}</div>
</div></header>

<section class="tight" style="padding-bottom:0">
  <div class="wrap">
    <div class="section-head reveal"><p class="eyebrow">Choose your step</p><h2>Four steps, one journey</h2></div>
    {journey_block(ctx)}
  </div>
</section>

<section id="full-journey" class="tight">
  <div class="wrap">
    <div class="featured fj reveal">
      <div>
        <p class="eyebrow">The Full Journey</p>
        <h2>From your first application to your first day and beyond.</h2>
        <p class="fj-lede">A complete coaching engagement covering career positioning, applications, networking, interview preparation, offer negotiation and post-offer mentorship, with the same coach throughout.</p>
        <ul class="checks">{fj_inc}</ul>
      </div>
      <div class="fj-buy">
        <p class="fj-amt">{fj['expert']}</p>
        <p class="fj-k">One package, paid once</p>
        {book_btn(fj['key'], 'The Full Journey', 'Start your full journey', 'btn-primary')}
        {intro_btn(ctx, 'btn-ghost')}
      </div>
    </div>
  </div>
</section>

<section id="services" style="padding-top:8px">
  <div class="wrap"><span id="coaching" class="svc-anchor" aria-hidden="true"></span>
    {carousel}
    <p class="muted small">Indicative USD prices. Multi-session packages are used within 6 months of purchase. See <a href="{u('terms')}">terms</a> and <a href="{u('refunds')}">cancellations and refunds</a>.</p>
  </div>
</section>

<section class="bg-mist tight">
  <div class="wrap">
    <div class="xsell reveal">
      <div><h2>Keep improving between sessions</h2>
        <p class="muted">The Pro Pass with two expert sessions brings Mada AI and Mada Experts together for ${PR.bundle()["price"]}.</p></div>
      <a class="btn btn-ghost" href="{u('pricing#bundles')}" data-lp="see_bundle">See the bundle</a>
    </div>
  </div>
</section>
{cta_band(ctx, 'Not sure which service you need?', 'Tell us where you are on a free 20-minute call and we&rsquo;ll point you to the right starting step.', ('#services', 'See services and prices'))}
'''
    page('expert', 'Mada Experts: consulting career coaching',
         'One-to-one coaching from experienced consultants and official interviewers: positioning and CV, applications, '
         'interview and offer prep, and progression once in. From $50.',
         body, ctx, extra_js=('js/services.js',), ld=SEO.experts(expert_offers()))


# ---------------------------------------------------------------- Mada AI
def waitlist_btn(tool, label='Join the waitlist'):
    """Opens the waitlist modal (assets/js/waitlist.js); the mailto link stays as the fallback without JavaScript."""
    return (f'<a class="ai-link" data-waitlist="{tool}" href="{waitlist_href(tool)}">{label} <span aria-hidden="true">&rarr;</span></a>')


# ---- Mada AI (/ai/) and Pricing (/pricing/). Prices come from config. Only what is live is sold as live.
def _cmp_table(head, rows, label, highlight):
    """Comparison table (the site's .lp-cmp styles). head[0] labels the first column; `highlight` is the column to tint."""
    def cls(i):
        return ' class="cmp-mada"' if i == highlight else ''
    ths = ''.join(f'<th scope="col"{cls(i)}>{h}</th>' for i, h in enumerate(head) if i)
    body = ''
    for r in rows:
        cells = ''.join(f'<td{cls(i)} data-label="{head[i]}">{c}</td>' for i, c in enumerate(r) if i)
        body += f'<tr><th scope="row">{r[0]}</th>{cells}</tr>'
    return (f'<div class="lp-cmp-wrap reveal"><table class="lp-cmp"><thead><tr><th scope="col"><span class="sr-only">{label}</span></th>'
            f'{ths}</tr></thead><tbody>{body}</tbody></table></div>')


def _coach_mock_price():
    return next(s['expert'] for st in STAGES for s in st['services'] if s['key'] == 'mock')


def _checks(items):
    return '<ul class="checks">' + ''.join(f'<li>{x}</li>' for x in items) + '</ul>'


def _plan_rows(p):
    """What a pass card lists. Short on purpose: the comparison under the cards has every line."""
    kind = 'case or fit' if fit_listed() else 'case'
    if p['id'] == 'academy90':
        return [('Full Mada Academy', 'every lesson, video and exercise'),
                (f'{p["interviews"]} AI mock interviews', f'{kind}, each with a scored report'),
                (f'{PR.hours(p["nour_minutes"])} live voice with Nour', 'counted apart from interviews'),
                ('Story coaching and case maths drills', 'for fit answers and arithmetic'),
                ('Scorecards and score history', 'what you missed and a stronger answer, every time')]
    return [('Everything in the Academy Pass', 'with more practice and more depth'),
            (f'{p["interviews"]} AI mock interviews in total', f'{kind}, each with a scored report'),
            (f'{PR.hours(p["nour_minutes"])} live voice with Nour in total', 'counted apart from interviews'),
            ('An improvement plan after each interview', 'your priorities in order, with an exercise for each'),
            ('Progress by skill', 'against your first interview and other candidates')]


def plan_cards(ctx):
    """Academy and Pro side by side, on /pricing/ and /ai/. The bundle has its own card (bundle_card)."""
    start = ctx.url('ai/case-practice/start')
    cards = ''
    for p in PR.ai_passes():
        best = bool(p.get('recommended'))
        badge = '<span class="badge">Recommended</span>' if best else ''
        rows = ''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in _plan_rows(p))
        cards += (f'<article class="card plan{" plan-best" if best else ""}" data-plan="{p["id"]}">{badge}'
                  f'<h3>{p["name"]}</h3><p class="plan-blurb">{p["blurb"]}</p>'
                  f'<div class="plan-cost"><p class="plan-price">${p["price"]}</p><p class="plan-note">One payment &middot; {p["days"]} days &middot; does not renew</p></div>'
                  f'<ul class="plan-rows">{rows}</ul>'
                  f'<a class="btn {"btn-primary" if best else "btn-ghost"}" href="{start}?plan={p["id"]}" data-lp="plan_{p["id"]}" data-plan-cta="{p["id"]}">{p["cta"]}</a></article>')
    return f'<div class="plans plans-two" data-pricing-cards>{cards}</div>'


def plan_compare():
    """Academy against Pro, line by line. Reads PR.COMPARE, which lists only what works today."""
    def cell(v, name):
        if v is True:
            v = '<span class="pc-yes"><span class="sr-only">Yes</span></span>'
        elif v is False:
            v = '<span class="pc-no"><span class="sr-only">Not included</span></span>'
        return f'<td data-label="{name}">{v}</td>'
    a, p = PR.PASSES['academy90']['short'], PR.PASSES['pro90']['short']
    rows = ''.join(f'<tr{"" if x is not False else " class=pc-pro"}><th scope="row">{what}</th>{cell(x, a)}{cell(y, p)}</tr>' for what, x, y in PR.COMPARE)
    return (f'<div class="pc-wrap"><table class="pc"><caption>Academy and Pro, line by line</caption><thead><tr><th scope="col"><span class="sr-only">What is included</span></th>'
            f'<th scope="col">{a}</th><th scope="col">{p}</th></tr></thead><tbody>{rows}</tbody></table>'
            '<p class="muted small">The comparison with other candidates is an average, and it appears only when enough people have taken an interview.</p></div>')


def free_start_banner(ctx):
    """The free start is an invitation under the paid cards, not a third card."""
    start = ctx.url('ai/case-practice/start')
    f = PR.FREE
    return (f'<aside class="free-start" aria-label="Try Mada for free"><div><p class="free-start-h">Want to try it first?</p>'
            f'<p class="free-start-t">{f["interviews"]} short AI mock interview with a report, your first {f["academy_lessons"]} Academy lessons and your first story. No card needed.</p></div>'
            f'<a class="btn btn-ghost" href="{start}" data-lp="plan_free">Try Mada for free</a></aside>')


def bundle_card(ctx):
    """Pro Pass + Expert Coaching. Drawn once, at the top of the pricing page."""
    b, start = PR.bundle(), ctx.url('ai/case-practice/start')
    apart = PR.bundle_separately()
    ai = [f'{b["days"]} days of the Pro Pass, with every Pro feature', 'Full Mada Academy, story coaching and case maths drills',
          f'{b["interviews"]} AI mock interviews, each with a scored report', f'{PR.hours(b["nour_minutes"])} of live voice with Nour']
    ex = [f'{b["coach_sessions"]} one-to-one sessions of 60 minutes', 'A consultant matched to your target firms and level',
          f'Use them any time within {PR.COACH_SESSION_VALID_DAYS} days']
    return f'''<article class="bundle" data-plan="{b["id"]}">
  <div class="bundle-main">
    <h3>{b["name"]}</h3>
    <p class="bundle-for">For candidates with interviews ahead who want plenty of practice and an experienced consultant to pressure-test it.</p>
    <div class="bundle-parts">
      <div><h4>{icon('mic')}From Mada AI</h4>{_checks(ai)}</div>
      <div><h4>{icon('people')}From Mada Experts</h4>{_checks(ex)}</div>
    </div>
  </div>
  <div class="bundle-buy">
    <p class="plan-price">${b["price"]}</p>
    <p class="bundle-note">One payment &middot; does not renew</p>
    <p class="bundle-save">${apart} bought separately. You save ${apart - b["price"]}.</p>
    <a class="btn btn-primary" href="{start}?plan={b["id"]}" data-lp="plan_{b["id"]}" data-plan-cta="{b["id"]}">{b["cta"]}</a>
    <p class="bundle-how">After paying, ask for a session from My Mada and we agree a time with you.</p>
  </div>
</article>'''


def pricing_section(ctx, cls='bg-mist'):
    """The Mada AI passes on the Mada AI page: the two cards, the free start, and a line that leads to the bundle."""
    b = PR.bundle()
    start = ctx.url('ai/case-practice/start')
    return f"""<section class="{cls}" id="pricing" data-pricing-section="mada_ai"><div class="wrap">
  <div class="section-head mai-head"><h2>Choose your pass</h2><p class="lede">Both last 90 days and include the full Mada Academy. One payment, no renewal.</p></div>
  {plan_cards(ctx)}
  <p class="plan-more"><b>Want a consultant&rsquo;s view as well?</b> <a href="{start}?plan={b["id"]}" data-lp="plan_{b["id"]}" data-plan-cta="{b["id"]}">{b["name"]}, ${b["price"]}</a>, adds {b["coach_sessions"]} one-to-one sessions. <a href="{ctx.url('pricing')}" data-lp="compare_plans">Compare everything</a></p>
  {free_start_banner(ctx)}
</div></section>"""


def _expert_item(svc):
    """One Mada Experts service on the pricing page: what, how long, how much, book. The full description lives on the Mada Experts page."""
    name = plain(svc['name'])
    per = ' <small>a month</small>' if svc['key'] == 'membership' else ''
    inc = ''.join(f'<li>{x}</li>' for x in svc['includes'][1:4])
    inc = f'<ul class="px-list">{inc}</ul>' if inc else f'<p class="px-line">{svc["outcome"]}</p>'
    pkg = ''
    if svc.get('package'):
        k, pname, pprice = svc['package']
        pkg = (f'<div class="px-pkg"><span>{pname}<small>Used within 6 months</small></span><b>{pprice}</b>'
               f'{book_btn(k, pname, "Book the package", "btn-ghost", "book_package")}</div>')
    fmt = svc['format'].split(' &middot; or ')[0]
    return (f'<div class="px-item"><div class="px-top"><h4>{svc["name"]}</h4><p class="px-price">{svc["expert"]}{per}</p></div>'
            f'<p class="px-fmt">{fmt}</p>{inc}'
            f'{book_btn(svc["key"], name, "Book", "btn-ghost")}{pkg}</div>')


STAGE_LINE = {
    'position': 'CV, LinkedIn, cover letters and where to apply.',
    'connect': 'Networking, referrals and a plan for each firm.',
    'land': 'Case and fit interviews, and the offer.',
    'progress': 'Mentorship and your next career move.',
}


def expert_prices(ctx):
    stages = ''.join(
        f'<section class="px-stage" aria-labelledby="px-{st["id"]}"><header><span class="px-n">{st["num"]}</span><div><h3 id="px-{st["id"]}">{st["name"]}</h3>'
        f'<p>{STAGE_LINE[st["id"]]}</p></div></header>{"".join(_expert_item(x) for x in st["services"])}</section>' for st in STAGES)
    fj = FULL_JOURNEY
    return f'''<div class="px-grid">{stages}</div>
  <article class="px-journey" id="full-journey">
    <div><h3>The Full Journey</h3><p>One coach from your target list to your offer: a positioning session, a networking session, four interview sessions, an offer review and rehearsal, and a mentorship session once you have started.</p></div>
    <div class="px-journey-buy"><p class="plan-price">{fj["expert"]}</p><p class="bundle-note">One package, paid once</p>{book_btn(fj["key"], "The Full Journey", "Start the Full Journey", "btn-primary")}</div>
  </article>
  <p class="px-how"><b>How booking works.</b> Choose a time, pay by card on the booking page, and we match you with a coach for your firms and level. The booking page adds a 1% fee to the price shown here. You can move or cancel up to 24 hours before. <a href="{ctx.url("expert")}">See what each service covers</a>.</p>'''


def _pass_faq(ctx, extra=(), page='pricing'):
    a, p, pc = PR.PASSES['academy90'], PR.PASSES['pro90'], PR.bundle()
    qs = [
        ('Which pass should I choose?', f'The {a["name"]} if you are learning how cases work and want to put it into practice. The {p["name"]} if you will practise a lot and want to know exactly what to fix: it has {p["interviews"]} interviews instead of {a["interviews"]}, an improvement plan after each one and your progress by skill.'),
        ('Does a pass renew?', 'No. You pay once and it ends on the date shown in My Mada. There is no subscription to cancel.'),
        ('What counts as an AI mock interview?', 'One interview you have started and spoken in, case or fit, including if you leave early. Each scored interview comes with a report at no extra cost. If the call does not connect, or something fails on our side, you get the interview back. You can start up to 3 in 24 hours.'),
        ('Does talking to Nour use up my interviews?', f'No. Live voice time with Nour is counted separately: {PR.hours(a["nour_minutes"])} in the {a["name"]} and {PR.hours(p["nour_minutes"])} in the {p["name"]}. Written chat with Nour is not counted, within daily fair-use limits.'),
        ('What if I use all my interviews or Nour time?', f'Your pass stays open for lessons and written practice. You can add 5 interviews (${PR.ADDONS["interviews5"]["price"]}), 10 interviews (${PR.ADDONS["interviews10"]["price"]}) or an hour with Nour (${PR.ADDONS["hour"]["price"]}) from My Mada while a pass is running. Add-ons end when your pass ends and do not extend it.'),
        ('What if I buy again before my pass ends?', 'You keep your unused days, interviews and Nour time: they are added to the new pass.'),
        ('Can I combine AI and expert coaching?', f'Yes. {pc["name"]} is the {p["name"]} plus {pc["coach_sessions"]} one-to-one sessions. You ask for a session from My Mada, we match you with a coach and agree a time. Sessions can be used for {PR.COACH_SESSION_VALID_DAYS} days from purchase, and one cancelled at least {PR.COACH_CANCEL_NOTICE_HOURS} hours ahead is given back. With any running pass you can also add a single session for ${PR.ADDONS["coach_session"]["price"]}, or book any Mada Experts service on its own.'),
        ('I bought a 30-Day or 90-Day Prep Pass. What happens to it?', 'Nothing changes. You keep your days, interviews and Nour time until it ends, and your reports stay complete.'),
        ('How reliable are the scores?', 'They show patterns to work on. They are not official scoring by any firm, and they can be wrong.'),
        ('Can I get a refund?', f'Yes, in full within 7 days of buying a pass if you have used at most one interview. Expert sessions have their own terms. See the <a href="{ctx.url("refunds")}">refund policy</a>.'),
        ('What language are interviews in?', 'English.'),
    ]
    qs.extend(extra)
    items = ''.join(f'<details><summary>{q}</summary><p>{x}</p></details>' for q, x in qs)
    return f"""<section id="faq"><div class="wrap narrow"><div class="section-head reveal"><h2>Questions before you buy</h2></div>
<div class="faq">{items}</div></div></section>"""


def pricing():
    """The commercial page for everything Mada sells: bundles, then Mada AI, then Mada Experts."""
    ctx = Ctx('pricing')
    b, lowest = PR.bundle(), min(int(x['expert'].lstrip('$')) for st in STAGES for x in st['services'])
    nav = ''.join(f'<a href="#{k}" data-lp="jump_{k}"><b>{t}</b><span>{d}</span></a>' for k, t, d in (
        ('bundles', 'Bundles', f'AI practice and an expert, ${b["price"]}'),
        ('mada-ai', 'Mada AI', f'On your own, from ${PR.lowest_pass_price()}'),
        ('mada-experts', 'Mada Experts', f'One to one, from ${lowest}')))
    body = f"""
<header class="subhero pr-hero"><div class="wrap">
  <h1>Practise with AI, work with an expert, or do both.</h1>
  <p class="lede">Every price is in US dollars. Mada AI passes are one payment and never renew.</p>
  <nav class="pr-nav" aria-label="Pricing sections">{nav}</nav>
  <p class="rp-notice plan-cancel" hidden>Checkout was cancelled. You have not been charged.</p>
</div></header>

<section class="pr-sec" id="bundles" data-pricing-section="bundles"><div class="wrap">
  <div class="section-head"><h2>Mada AI and Mada Experts together</h2><p class="lede">Practise as often as you like, then have a person check the work.</p></div>
  {bundle_card(ctx)}
</div></section>

<section class="pr-sec bg-mist" id="mada-ai" data-pricing-section="mada_ai"><div class="wrap">
  <div class="section-head"><h2>Mada AI</h2><p class="lede">Learn, practise and improve on your own schedule. Both passes last 90 days.</p></div>
  {plan_cards(ctx)}
  {plan_compare()}
  {free_start_banner(ctx)}
</div></section>

<section class="pr-sec" id="mada-experts" data-pricing-section="mada_experts"><div class="wrap">
  <div class="section-head"><h2>Mada Experts</h2><p class="lede">One-to-one sessions with experienced consultants and interviewers, priced by session.</p></div>
  {expert_prices(ctx)}
</div></section>
{_pass_faq(ctx)}
{cta_band(ctx, 'Not sure which one fits?', 'Tell us where you are on a free 20-minute call and we&rsquo;ll point you to the right starting place, even if it is the free one.', (ctx.url('ai/readiness'), 'Take the free readiness check'))}
"""
    page('pricing', 'Pricing: Mada AI, Mada Experts and bundles',
         f'Academy Pass ${PR.PASSES["academy90"]["price"]} and Pro Pass ${PR.PASSES["pro90"]["price"]} for 90 days, Pro with expert coaching ${b["price"]}, and one-to-one sessions from ${lowest}. No renewal on passes.',
         body, ctx, extra_js=('js/pricing-data.js', 'js/ai-landing.js'))


def ai():
    """The Mada AI page, organised as one preparation in four stages: Learn, Prepare, Practise, Improve.
    Story coaching and fit interviews follow STORIES_LISTED / FIT_LISTED: until then they read "coming soon" and are not linked."""
    import academy_data as A
    ctx = Ctx('ai')
    u = ctx.url
    free_first = bool(C.FREE_FIRST_LIVE and C.AI_PRACTICE_LIVE)
    stories, fit = stories_listed(), fit_listed()
    start = u('ai/case-practice/start')
    cta = 'Try a Free Interview' if free_first else 'Start an Interview'

    def face(p, n):
        return f'<img src="{ctx.asset("img/interviewers/" + p["img"] + ".jpg")}" alt="{p["name"]}, {p["title"]}" width="{n}" height="{n}">'

    cfg_url = C.SUPABASE_URL if C.SUPABASE_PUBLISHABLE_KEY else ''
    cfg_key = C.SUPABASE_PUBLISHABLE_KEY or ''
    hero = f'''
<header class="subhero mai-hero"><div class="wrap">
  <p class="eyebrow">Mada AI</p>
  <h1 class="h1-lines"><span>Learn smarter.</span> <span>Practise better.</span> <span>Interview confidently.</span></h1>
  <p class="lede">A structured course, spoken mock {'case and fit ' if fit else 'case '}interviews and scored feedback, in one place.</p>
  <div class="btn-row" id="mai-actions"><a class="btn btn-primary" href="{start}" data-lp="free_interview">{cta}</a><a class="btn btn-ghost" href="{u('ai/learn')}" data-lp="get_started">Start Learning Free</a></div>
  <div class="mai-return" id="mai-return" data-api="{cfg_url}" data-key="{cfg_key}" data-account="{u('ai/account')}" data-start="{start}" hidden>
    <p class="mai-who"></p>
    <p class="mai-pass" hidden></p>
    <p class="mai-links"><a href="{u('ai/learn')}">Continue learning</a><a href="{u('ai/reports')}">My reports</a></p>
  </div>
</div></header>'''

    # ---- the four stages, each with a small picture of the real thing
    def stage(key, ic, verb, product, visual, text, items, access, actions, third='', soon=False):
        pill = '<span class="mai-soon">Coming soon</span>' if soon else ''
        return (f'<article class="mai-stage" id="stage-{key}"><header>{pill}{icon(ic)}<p class="mai-verb">{verb}</p><h3>{product}</h3></header>'
                f'<div class="mai-vis">{visual}</div><p class="mai-text">{text}</p>{_checks(items)}'
                f'<footer><p class="mai-access">{access}</p><div class="mai-acts">{actions}</div><p class="mai-third">{third}</p></footer></article>')

    def btn(label, href, track, primary=False):
        return f'<a class="btn {"btn-primary" if primary else "btn-ghost"}" href="{href}" data-lp="{track}">{label}</a>'

    thumbs = ''.join(f'<figure><img src="{ctx.asset("img/academy/" + f + ".svg")}" alt="" loading="lazy" width="320" height="180"><figcaption>{t}</figcaption></figure>'
                     for f, t in (('wv-17', 'Building a Profitability Tree'), ('wv-14', 'Market Sizing: Top-Down')))
    learn_vis = f'<div class="mai-thumbs">{thumbs}</div><p class="mai-line"><b>Nour</b> What is your first branch, and why does it come first?</p>'
    learn = stage('learn', 'book', 'Learn', 'Mada Academy', learn_vis, 'Learn how cases work before you are tested on them.',
                  [f'{A.MODULES} modules and {A.LESSONS} lessons, with exercises marked for you', f'{A.VIDEOS} animated videos', 'Nour, an AI tutor you can talk or type to'],
                  'First two lessons free, the rest in either pass',
                  btn('Start learning', u('ai/learn'), 'academy_card', True) + btn('See the curriculum', u('academy'), 'academy_curriculum'))

    lengths = ''.join(f'<span{" class=on" if i == 0 else ""}>{t}</span>' for i, t in enumerate(('Full story', '30 sec', '90 sec', '3 min')))
    star = ''.join(f'<div><dt>{k}</dt><dd>{v}</dd></div>' for k, v in
                   (('Situation', 'A student event lost its main sponsor.'), ('Your part', 'You rebuilt the budget and approached new backers.'), ('Result', 'The event ran on the planned date.')))
    prep_vis = f'<p class="mai-q">Tell me about a time you led through a setback.</p><div class="mai-tabs" aria-hidden="true">{lengths}</div><dl class="mai-star">{star}</dl>'
    guide = u('resources') + '#guide-how-to-build-a-star-story-bank'
    prepare = stage('prepare', 'doc', 'Prepare', 'Craft Your Stories', prep_vis, 'Turn what you have done into fit interview answers that hold up to follow-ups.',
                    ['Guided questions from Nour until your own part is clear', 'A full story and shorter versions of it', 'Saved stories you can edit and return to'],
                    'First story free, more with either pass' if stories else 'Not open yet. Our guide is free to read today.',
                    (btn('Build a story', u('ai/stories'), 'fit_card', True) + btn('Read the story guide', guide, 'story_guide'))
                    if stories else btn('Read the story guide', guide, 'story_guide', True),
                    soon=not stories)

    people = ''.join(f'<li>{face(p, 48)}<b>{p["name"]}</b></li>' for p in INTERVIEWER_PROFILES)
    practise_vis = (f'<p class="mai-stat"><b>{CASES_ADVERTISED}+</b><span>Middle East consulting cases</span></p><ul class="mai-people">{people}</ul>')
    practise = stage('practise', 'mic', 'Practise', 'AI Mock Interviews', practise_vis,
                     'Practise realistic consulting interviews set to your level and preparation needs, and to your target firm for fit.' if fit else
                     'Practise realistic consulting case interviews set to your level and preparation needs.',
                     [('Case and fit interviews' if fit else 'Case interviews') + ' with AI interviewers', 'Three difficulty levels for case interviews',
                      'Fit practice from one question to a full interview' if fit else 'Fit and behavioural interviews are coming soon'],
                     'First interview free, then with a pass' if free_first else 'Included in every pass',
                     btn('Start a case interview', start, 'start_case_card', True)
                     + (btn('Start a fit interview', u('ai/fit-interview'), 'fit_interview_card') if fit else ''),
                     text_link('Case maths drills', u('ai/maths'), 'maths_card'))

    skills = (('Quantitative skills', 4), ('Problem solving', 3), ('Business sense', 4), ('Impact-driven execution', 3), ('Communication', 4))
    rows = ''.join(f'<li><span>{n}</span><span class="mai-dots" role="img" aria-label="{s} out of 5">{"<i class=on></i>" * s}{"<i></i>" * (5 - s)}</span><b aria-hidden="true">{s}/5</b></li>' for n, s in skills)
    improve_vis = f'<ul class="mai-score">{rows}</ul><p class="mai-line"><b>Personalised next steps</b> Clear, actionable recommendations for each improvement area.</p>'
    improve = stage('improve', 'chart', 'Improve', 'Performance &amp; Feedback', improve_vis,
                    'See how you did and what to work on.',
                    ['A scorecard with evidence for every skill', 'What you missed, and a stronger answer', 'With Pro: an improvement plan and your progress by skill'],
                    'A report after each completed, scored interview',
                    btn('Open my reports', u('ai/reports'), 'reports_card', True) + btn('Go to My Mada', u('ai/account'), 'account_card'))

    stages = f'''<section class="bg-mist" id="tools"><div class="wrap">
  <div class="section-head mai-head"><h2>One preparation, four stages.</h2></div>
  <div class="mai-ready"><div><h3>Not sure where to start?</h3><p>Assess your consulting interview readiness in 10 minutes.</p></div><a class="btn btn-ghost" href="{u('ai/readiness')}" data-lp="assess_hero">Take the free readiness check</a></div>
  <div class="mai-stages">{learn}{prepare}{practise}{improve}</div>
</div></section>'''

    why_rows = [['Interviews you out loud', 'You set it up', 'No', 'Yes'],
                ['Holds back data until you ask', 'Depends on your prompt', 'Answers are printed', 'Yes'],
                ['Scores against a fixed rubric', 'You write one', 'You mark yourself', 'Yes'],
                ['Middle East cases ready to use', 'You write the brief', 'Some', f'{CASES_ADVERTISED}+ cases'],
                ['A consultant when you need one', 'No', 'Depends on the course', '1:1 coaching']]
    why = f'''<section id="compare"><div class="wrap mai-split">
  <div><h2>More than a chat window.</h2><p class="lede">The cases, interviewers and scoring are built for consulting interviews.</p></div>
  {_cmp_table(['What you need', 'General chatbot', 'Case book or course', 'Mada AI'], why_rows, 'What you need', 3)}
</div></section>'''

    shown = ['Hani Abi Khalil', 'Beatriz Marques', 'Elie Haddad', 'Talita Barbosa', 'Kareem Ayoub', 'Samer Rayess']
    coaches = ''.join(
        f'<li><img src="{ctx.asset("img/" + c["photo"])}" alt="" loading="lazy" width="100" height="100"><b>{c["name"]}</b><span>{c["prev"]}</span></li>'
        for c in (next(x for x in COACHES if x['name'] == n) for n in shown))
    quote = TESTIMONIALS[1]
    expert = f'''<section class="bg-navy" id="trust"><div class="wrap mai-split mai-expert">
  <div>
    <h2>Practise with AI. Refine with an expert.</h2>
    <p class="lede">Our coaches have worked at firms including McKinsey, BCG, Bain, Kearney, Oliver Wyman and Strategy&amp;.</p>
    <div class="btn-row"><a class="btn btn-light" href="{u('expert')}" data-lp="expert">See Mada Experts</a><a class="btn btn-ghost" href="{u('coaches')}" data-lp="coaches">Meet all coaches</a></div>
    <figure class="mai-quote"><figcaption>From a candidate who worked with our human coaches</figcaption><blockquote><p>&ldquo;{quote[0]}&rdquo;</p></blockquote><p class="mai-by">{quote[1]}, {quote[2]}</p></figure>
  </div>
  <ul class="mai-coaches">{coaches}</ul>
</div></section>'''

    price = pricing_section(ctx)

    closing = f'''<section class="tight mai-close"><div class="wrap">
  <h2>{'Your first interview is free.' if free_first else 'Start practising.'}</h2>
  <div class="btn-row"><a class="btn btn-primary" href="{start}" data-lp="practise_final">{cta}</a><a class="btn btn-ghost" href="{u('ai/learn')}" data-lp="start_learning_final">Start Learning Free</a></div>
  <p class="mai-honest">AI scores are practice feedback. They can be wrong, and they are not a hiring decision.</p>
</div></section>'''

    data_faq = [('What happens to my recordings and reports?', f'The <a href="{u("privacy")}">privacy policy</a> explains what we store and why.')]
    page('ai', 'Mada AI: consulting interview preparation',
         f'Prepare for consulting interviews with a course, spoken mock {"case and fit" if fit else "case"} interviews and scored feedback. '
         f'Start free; 90-day passes from ${PR.lowest_pass_price()}, no renewal.',
         hero + stages + why + price + expert + _pass_faq(ctx, data_faq) + closing, ctx,
         extra_js=('js/pricing-data.js', 'js/ai-session.js', 'js/ai-landing.js'),
         ld=SEO.mada_ai(PR))


# ---------------------------------------------------------------- AI case practice: choose your interviewer
# Display names and seniority only. The stored ids (for example "alex" and "victoria") and the ElevenLabs agents are
# unchanged, so renaming a profile here never breaks a call. Add a new interviewer by adding one dict (and its portrait).
INTERVIEWER_PROFILES = [
    {'name': 'Tatiana', 'title': 'Partner', 'img': 'tatiana', 'traits': 'Senior, demanding, strategic'},
    {'name': 'Faisal', 'title': 'Partner', 'img': 'faisal', 'traits': 'Direct, challenging, synthesis-focused'},
    {'name': 'Arthur', 'title': 'Principal', 'img': 'alex', 'traits': 'Quantitative, fast-paced, data-driven'},
    {'name': 'Layal', 'title': 'Principal', 'img': 'layal', 'traits': 'Curious, strategic, focused on business implications'},
    {'name': 'Mona', 'title': 'Manager', 'img': 'mona', 'traits': 'Precise, analytical, detail-oriented'},
    {'name': 'Joe', 'title': 'Manager', 'img': 'joe', 'traits': 'Approachable, conversational, encouraging'},
]


def ai_case_practice():
    """Old address of the interviewer page. The interviewer is now chosen after sign-in, on the start page, so this only forwards there."""
    ctx = Ctx('ai/case-practice')
    start = ctx.url('ai/case-practice/start')
    body = f'''
<section><div class="wrap narrow center" style="text-align:center;padding:96px 0">
  <p class="muted">Taking you to your AI interview&hellip;</p>
  <p><a class="btn btn-primary" href="{start}">Continue</a></p>
</div></section>
<script>location.replace({start!r} + location.search + location.hash);</script>
<meta http-equiv="refresh" content="1;url={start}">
'''
    page('ai/case-practice', 'AI Case Interviews',
         'Start a spoken AI case interview. Sign in to My Mada, choose your interviewer, case type and difficulty, and start the call.',
         body, ctx, noindex=True)


# ---------------------------------------------------------------- Mada AI interview report (signed-in)
def ai_report():
    ctx = Ctx('ai/report')
    u = ctx.url
    cfg_url = C.SUPABASE_URL if C.SUPABASE_PUBLISHABLE_KEY else ''
    cfg_key = C.SUPABASE_PUBLISHABLE_KEY or ''
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada AI &middot; Interview report</p>
  <h1>Your interview report</h1>
  <p class="lede">Evidence-based feedback on your practice interview.</p>
</div></header>
<section>
  <div class="wrap narrow">
    <div id="report-app" data-api="{cfg_url}" data-key="{cfg_key}" aria-live="polite">
      <noscript><p>This page needs JavaScript to show your report.</p></noscript>
      <p class="muted" id="report-status">Loading&hellip;</p>
    </div>
    <div class="btn-row" style="margin-top:32px"><a class="btn btn-ghost" href="{u('expert')}">Book a coach</a><a class="btn btn-ghost" href="mailto:{C.EMAIL}?subject=My%20interview%20report">Email us about this report</a></div>
  </div>
</section>
'''
    page('ai/report', 'Your interview report',
         'Your Mada AI interview report: scores, evidence from your interview and one thing to practise next.',
         body, ctx, noindex=True, extra_js=('js/pricing-data.js', 'js/upgrade-modal.js', 'js/ai-session.js', 'js/report-insights.js', 'js/mada-ui.js', 'js/case-library.js', 'js/fit-report.js', 'js/report-view.js', 'js/report.js'))


def stories_listed():
    return bool(C.FIT_PREP_LIVE and C.STORIES_LISTED and C.SUPABASE_PUBLISHABLE_KEY)


def fit_listed():
    return bool(C.FIT_PREP_LIVE and C.FIT_LISTED and C.SUPABASE_PUBLISHABLE_KEY)


def stories_band(u, arrow):
    """The Academy's invitation to build interview answers with Nour."""
    steps = [('01', 'chat', 'Tell Nour what happened', 'One question at a time, until your own part is clear.'),
             ('02', 'doc', 'Shape your answers', 'A master story, then 30-second and 90-second versions you can edit and approve.'),
             ('03', 'mic', 'Test it under pressure', 'Practise with a Mada AI interviewer, then bring the feedback back.')]
    cards = ''.join(f'<div class="step reveal"><div class="step-top">{icon(ic)}<span class="num">{n}</span></div><h3>{t}</h3><p>{d}</p></div>' for n, ic, t, d in steps)
    practise = f'<a class="btn btn-ghost" href="{u("ai/fit-interview")}" data-lp="stories_fit">Try a fit interview {arrow}</a>' if fit_listed() else ''
    return f'''<section class="bg-mist" id="stories"><div class="wrap">
  <div class="section-head reveal"><p class="eyebrow">Mada Academy &middot; Fit interviews</p><h2>Craft Your Stories with Nour</h2>
    <p class="lede">Turn your experiences into compelling interview answers. Work with Nour to uncover your achievements, structure your stories and build confidence in what you want to say.</p></div>
  <div class="journey three">{cards}</div>
  <div class="btn-row reveal" style="margin-top:28px"><a class="btn btn-primary" href="{u("ai/stories")}" data-lp="stories_start">Craft your first story {arrow}</a>{practise}</div>
  <p class="muted small reveal" style="margin-top:14px">Your first story and two question guides are free. A Mada AI pass opens the rest.</p>
</div></section>'''


def _fit_page(path, title, eyebrow, heading, lede, app_html, scripts, description):
    ctx = Ctx(path)
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">{eyebrow}</p>
  <h1>{heading}</h1>
  <p class="lede">{lede}</p>
</div></header>
<section>
  <div class="wrap narrow">
    {app_html}
  </div>
</section>
'''
    page(path, title, description, body, ctx, noindex=True, extra_js=scripts)


def ai_stories():
    u = Ctx('ai/stories').url
    if C.FIT_PREP_LIVE and C.SUPABASE_PUBLISHABLE_KEY:
        fit = u('ai/fit-interview') if fit_listed() else ''
        app = (f'<div id="stories-app" class="fit" data-api="{C.SUPABASE_URL}" data-key="{C.SUPABASE_PUBLISHABLE_KEY}" data-fit="{fit}"'
               f' data-academy="{u("ai/learn")}" data-pricing="{u("pricing")}" data-expert="{u("expert")}"'
               f' data-voice-src="{Ctx("ai/stories").asset("js/vendor/elevenlabs-client.js")}?v={C.VERSION}"><noscript><p>This page needs JavaScript.</p></noscript><p class="muted">Loading&hellip;</p></div>')
    else:
        app = '<p class="muted">Story coaching opens soon.</p>'
    _fit_page('ai/stories', 'Craft Your Stories with Nour', 'Mada Academy', 'Craft Your Stories with Nour',
              'Turn your experiences into compelling interview answers. Work with Nour to uncover your achievements, structure your stories and build confidence in what you want to say.',
              app, ('js/pricing-data.js', 'js/upgrade-modal.js', 'js/ai-session.js', 'js/fit-common.js', 'js/stories.js'),
              'Build your consulting fit interview stories with Nour, your Mada Academy coach.')


def ai_fit_interview():
    u = Ctx('ai/fit-interview').url
    if C.FIT_PREP_LIVE and C.SUPABASE_PUBLISHABLE_KEY:
        app = (f'<div id="fit-app" class="fit" data-api="{C.SUPABASE_URL}" data-key="{C.SUPABASE_PUBLISHABLE_KEY}" data-stories="{u("ai/stories")}"'
               f' data-pass-from="{C.ACADEMY_PRICE_USD}" data-start="{u("ai/case-practice/start")}" data-terms="{u("terms")}">'
               '<noscript><p>This page needs JavaScript and a microphone.</p></noscript><p class="muted">Loading&hellip;</p></div>')
    else:
        app = '<p class="muted">Fit interviews open soon.</p>'
    _fit_page('ai/fit-interview', 'Fit Interview', 'Mada AI', 'Fit Interview',
              'Put your preparation to the test. Practise with a realistic AI interviewer, tackle challenging follow-up questions and receive detailed, personalised performance feedback.',
              app, ('js/pricing-data.js', 'js/upgrade-modal.js', 'js/vendor/elevenlabs-client.js', 'js/ai-session.js', 'js/fit-common.js', 'js/fit-report.js', 'js/report-view.js', 'js/fit.js'),
              'Practise a consulting fit interview with an AI interviewer and get an evidence-based report.')


def ai_maths():
    ctx = Ctx('ai/maths')
    u = ctx.url
    gated = bool(C.MATHS_PAID_LIVE and C.SUPABASE_PUBLISHABLE_KEY)
    if gated:
        attrs = (f' data-gated="1" data-api="{C.SUPABASE_URL}" data-key="{C.SUPABASE_PUBLISHABLE_KEY}"'
                 f' data-terms="{u("terms")}" data-refunds="{u("refunds")}" data-pass-from="{C.ACADEMY_PRICE_USD}" data-pricing="{u("pricing")}"')
        lede_extra = ''
        js = ('js/pricing-data.js', 'js/upgrade-modal.js', 'js/ai-session.js', 'js/maths-engine.js', 'js/maths.js', 'js/maths-gate.js')
    else:
        attrs, lede_extra = '', ''
        js = ('js/maths-engine.js', 'js/maths.js')
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada AI &middot; Case Math Mastery</p>
  <h1>Master the Math Behind Every Case</h1>
  <p class="lede">Timed questions on the math that case interviews turn on: growth, margins, breakeven, payback, compound growth, market sizing, mix and unit economics. Pick a difficulty and see a worked solution after every question.{lede_extra}</p>
</div></header>
<section>
  <div class="wrap">
    <div id="maths-account"></div>
    <div id="maths-app"{attrs}><noscript><p>This page needs JavaScript.</p></noscript></div>
    {learn_footer(u)}
  </div>
</section>
'''
    page('ai/maths', 'Case Math Mastery',
         'Practise consulting case math with timed questions at three difficulty levels and worked solutions.',
         body, ctx, noindex=True, extra_js=js)


# ---------------------------------------------------------------- Mada Academy: Introduction to Case Solving
# ---------------------------------------------------------------- Mada Academy (the learning pillar's own page)
def academy():
    """The Academy's own landing page. Every count comes from academy_data.py, which mirrors the live catalogue."""
    import academy_data as A
    ctx = Ctx('academy')
    u = ctx.url
    arrow = '<span class="arrow" aria-hidden="true">&rarr;</span>'
    price = C.ACADEMY_PRICE_USD

    # ---- 1. Hero
    hero = f'''<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada Academy &middot; Part of Mada AI</p>
  <h1 class="h1-lines"><span>Master consulting.</span> <span>One lesson at a time.</span></h1>
  <p class="lede">Written lessons, animated videos, marked exercises and a tutor you can talk to. The Academy is the Learn stage of Mada AI, so all of it comes with every Mada AI pass.</p>
  <div class="btn-row"><a class="btn btn-primary" href="{u('ai/learn')}" data-lp="start">Start learning free {arrow}</a><a class="btn btn-ghost" href="#curriculum">Explore the curriculum {arrow}</a></div>
</div></header>'''

    # ---- 2. What is actually in it. Verified counts only.
    stats = [(f'{A.MODULES}', 'modules', f'{A.LESSONS} written lessons, about {round(A.LESSON_MINUTES / 60)} hours'),
             (f'{A.VIDEOS}', 'animated videos', f'about {round(A.VIDEO_MINUTES / 60, 1)} hours, across six video modules'),
             (f'{A.EXERCISES}', 'exercises', 'marked on the server, with feedback on written answers'),
             ('Nour', 'your AI tutor', 'ask questions by voice or in writing, lesson by lesson')]
    stats_html = ''.join(f'<div class="ac-stat reveal"><b>{n}</b><span>{l}</span><p>{d}</p></div>' for n, l, d in stats)
    strip = f'''<section class="tight"><div class="wrap">
  <div class="ac-stats">{stats_html}</div>
  <p class="muted small ac-note">Everything listed here is published and open to pass holders today.</p>
</div></section>'''

    # ---- 3. Three ways to learn
    rd = ('<div class="ai-vis lp-read"><p class="lp-lesson">Approaching a Case</p><ul><li class="done">Read the lesson</li><li class="done">Try the exercise</li><li>Get specific AI feedback</li></ul></div>')
    nw = ''.join(f'<i style="--d:{i * 0.1:.1f}s"></i>' for i in range(9))
    tk = (f'<div class="ai-vis lp-talk" aria-label="Sample conversation with Nour">'
          '<p class="b1 you">Can we work through my structure together?</p>'
          f'<p class="b2 bot"><b>Nour</b><span class="nw" aria-hidden="true">{nw}</span>Of course. What is your first branch, and why does it come first?</p>'
          '<p class="b3 you">Costs, because profit fell while revenue held.</p>'
          f'<p class="b4 bot"><b>Nour</b><span class="nw" aria-hidden="true">{nw}</span>Good. What would you test next to confirm it?</p></div>')
    # Real thumbnails from the video curriculum, not a generic play button.
    thumbs = [('wv-17', 'Building a Profitability Tree'), ('wv-14', 'Market Sizing: Top-Down'), ('wv-41', 'Complete Profitability Case')]
    wt = ('<div class="ac-thumbs">' + ''.join(
        f'<figure><img src="{ctx.asset("img/academy/" + f + ".svg")}" alt="" loading="lazy" decoding="async" width="320" height="180">'
        f'<span class="lp-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>'
        f'<figcaption>{t}</figcaption></figure>' for f, t in thumbs) + '</div>')
    ways = [('book', 'Read &amp; Learn', 'Understand the logic, not just the answer.',
             f'{A.LESSONS} lessons across {A.MODULES} modules: the concept, a worked business example, then an exercise that is marked and comes back with specific feedback.',
             ['Worked examples with real numbers', 'Exercises marked on the server', 'Written answers reviewed against a rubric', 'Charts and exhibits to read'], rd),
            ('play', 'Watch &amp; Learn', 'See the concepts come to life.',
             f'{A.VIDEOS} animated explainers, from two-minute concepts to full case walkthroughs worked end to end.',
             ['Step-by-step calculations on screen', f'Case walkthroughs that stop and ask you {A.CHECKPOINTS} questions', 'Captions throughout', 'Rewatch any part at any time'], wt),
            ('chat', 'Talk with Nour', 'Your own consulting tutor.',
             'A conversational tutor who explains a concept another way, works through an example with you and pushes back on loose reasoning.',
             ['Speak or type', 'Context from the lesson you are on', 'Hints in steps, never the answer first', 'Practise a mini case out loud'], tk)]
    ways_html = ''.join(
        f'''<article class="ac-way reveal">
  <div class="ac-way-top">{icon(ic)}<h3>{title}</h3></div>
  <p class="ac-way-lead">{lead}</p>
  <div class="ac-way-vis">{vis_}</div>
  <p>{body_}</p>
  <ul class="ac-ticks">{''.join(f'<li>{b}</li>' for b in bullets)}</ul>
</article>''' for ic, title, lead, body_, bullets, vis_ in ways)
    ways_sec = f'''<section class="bg-mist" id="ways"><div class="wrap">
  <div class="section-head reveal"><p class="eyebrow">How you learn</p><h2 class="h2-lines"><span>One Academy.</span><span>Three ways to learn.</span></h2>
    <p class="lede">Everyone learns differently, and most people want more than one way. Read it, watch it, or talk it through.</p></div>
  <div class="ac-ways">{ways_html}</div>
  <p class="lp-foot reveal">They are one curriculum, not three products: a lesson points at the video that shows it, and the video hands you to Nour to practise it.</p>
</div></section>'''

    # ---- 4. The curriculum, stage by stage
    def stage_block(i, title, blurb, mods):
        rows = ''.join(
            f'''<li class="ac-mod"><div class="ac-mod-h"><h4>{t}</h4><span class="ac-mod-n">{l} lesson{"s" if l != 1 else ""} &middot; {m} min</span></div><p>{d}</p></li>'''
            for t, l, m, d in mods)
        open_ = ' open' if i == 0 else ''
        return f'''<details class="ac-stage reveal"{open_}>
  <summary><span class="ac-stage-n">{i + 1}</span><span class="ac-stage-t">{title}</span><span class="ac-stage-c">{len(mods)} module{"s" if len(mods) != 1 else ""}</span></summary>
  <p class="ac-stage-b">{blurb}</p>
  <ul class="ac-mods">{rows}</ul>
</details>'''
    stages_html = ''.join(stage_block(i, t, b, ms) for i, (t, b, ms) in enumerate(A.CURRICULUM))
    vids_html = ''.join(f'<li><b>{n}</b> {t}</li>' for t, n in A.VIDEO_MODULES)
    curriculum = f'''<section id="curriculum"><div class="wrap">
  <div class="section-head reveal"><p class="eyebrow">The curriculum</p><h2>A structured path from fundamentals to mastery</h2>
    <p class="lede">Five stages, {A.MODULES} modules, {A.LESSONS} lessons. Each module builds on the one before it, but nothing is locked: start where you are.</p></div>
  <div class="ac-stages">{stages_html}</div>
  <div class="ac-videos reveal">
    <h3>The video curriculum</h3>
    <p>{A.VIDEOS} animated videos, organised the same way and included with the Academy.</p>
    <ul class="ac-vmods">{vids_html}</ul>
  </div>
</div></section>'''

    # ---- 5. Learning by doing
    doing = f'''<section class="bg-mist" id="practise"><div class="wrap">
  <div class="section-head reveal"><p class="eyebrow">Interactive</p><h2>Understand business by doing</h2>
    <p class="lede">Reading about contribution margin is not the same as working one out and being told where you went wrong.</p></div>
  <div class="ac-do">
    <article class="ac-do-card reveal">{icon('target')}<h3>Exercises that are marked</h3>
      <p>{A.EXERCISES} exercises across the curriculum. Numbers are checked against a key held on the server, with a tolerance, so sensible rounding passes. Written answers come back with specific feedback, not a score alone.</p></article>
    <article class="ac-do-card reveal">{icon('play')}<h3>Case videos that stop and ask</h3>
      <p>The five complete case walkthroughs pause at {A.CHECKPOINTS} points and put the question to you: work out the profit bridge, size the market, give the recommendation. Answer it, then the video plays the model answer.</p></article>
    <article class="ac-do-card reveal">{icon('chart')}<h3>Exhibits to read</h3>
      <p>Charts and tables are drawn into the lessons themselves, so reading an exhibit is practised where it is taught rather than described in the abstract.</p></article>
    <article class="ac-do-card reveal">{icon('mic')}<h3>A mini case out loud</h3>
      <p>Finish the foundations and the Mini Case Challenge opens: a short case worked in stages, from clarifying questions to a recommendation.</p></article>
  </div>
</div></section>'''

    # ---- 6. The learning journey
    steps = [('01', 'book', 'Learn it', 'Read the lesson, watch the video, or both.'),
             ('02', 'chat', 'Understand it', 'Ask Nour what is still unclear, in your own words.'),
             ('03', 'target', 'Apply it', 'Work the exercises and the case checkpoints.'),
             ('04', 'refresh', 'Master it', 'Take what you have learned into a Mada AI interview, and come back to what the feedback points at.')]
    journey = f'''<section class="tight"><div class="wrap">
  <div class="section-head reveal"><p class="eyebrow">The learning journey</p><h2>Every topic follows the same four steps</h2></div>
  <div class="journey">{''.join(f'<div class="step reveal"><div class="step-top">{icon(ic)}<span class="num">{n}</span></div><h3>{t}</h3><p>{d}</p></div>' for n, ic, t, d in steps)}</div>
</div></section>'''

    # ---- 7. Pricing
    incl = ['All {m} modules and {l} written lessons'.format(m=A.MODULES, l=A.LESSONS),
            f'All {A.VIDEOS} animated videos, including the five case walkthroughs',
            f'All {A.EXERCISES} exercises, marked, with feedback on written answers',
            'Nour, the AI tutor: by voice or in writing',
            'The Mini Case Challenge and your progress across the curriculum',
            f'Also in the pass: AI mock interviews with a scored report, live voice with Nour and case maths drills']
    pricing = f'''<section class="bg-navy" id="pricing"><div class="wrap">
  <div class="section-head reveal"><p class="eyebrow">Access</p><h2 class="h2-lines"><span>Part of Mada AI.</span><span>In both passes.</span></h2></div>
  <div class="ac-price reveal">
    <div class="ac-price-main"><b>${price}</b><span>Academy Pass, 90 days</span><p>One payment, nothing renews. It opens the whole Academy, with 15 AI mock interviews to put it into practice. The Pro Pass, ${C.PRO_PRICE_USD}, has the same Academy with more interviews and deeper reports.</p>
      <a class="btn btn-light" href="{u('pricing')}" data-lp="subscribe_page">Compare the passes {arrow}</a></div>
    <ul class="ac-price-list">{''.join(f'<li>{i}</li>' for i in incl)}</ul>
  </div>
  <p class="ac-price-note reveal">The first two lessons are free with an account, so you can see how the Academy teaches before paying.</p>
</div></section>'''

    # ---- 8. Where it sits next to the other two pillars
    cross = f'''<section class="tight"><div class="wrap">
  <div class="section-head reveal"><h2>Ready to put your knowledge to the test?</h2>
    <p class="lede">The Academy teaches it. Mada AI makes you do it under interview conditions and tells you what to work on. A Mada expert helps when a person is what you need.</p></div>
  <div class="m-nav-grid m-nav-pair">
    <a class="m-nav-card" href="{u('ai')}">{icon('mic')}<span class="m-nav-body"><span class="m-nav-title">Practise with Mada AI</span><span class="m-nav-text">Realistic interviews, a readiness assessment and a scored report that says what to work on.</span><span class="m-nav-cta">Explore Mada AI</span></span></a>
    <a class="m-nav-card" href="{u('expert')}">{icon('people')}<span class="m-nav-body"><span class="m-nav-title">Refine with a Mada expert</span><span class="m-nav-text">One-to-one coaching from consultants who have sat on the other side of the table.</span><span class="m-nav-cta">Explore Mada Experts</span></span></a>
  </div>
</div></section>'''

    faqs = [('Do I need the Academy if I already practise interviews?',
             'They answer different questions. Practice tells you how you performed; the Academy is where you learn the thing you got wrong. Most people move between the two.'),
            ('How long does it take?',
             f'About {round(A.LESSON_MINUTES / 60)} hours of written lessons and {round(A.VIDEO_MINUTES / 60, 1)} hours of video, plus the exercises. Nobody does it in one run: the curriculum is built to be used a module at a time.'),
            ('Do I buy the Academy separately?',
             f'It comes with both Mada AI passes. The Academy Pass is ${price} for 90 days and includes the whole Academy, AI mock interviews with reports, live voice with Nour and case maths drills. One payment, no renewal.'),
            ('What can I see before paying?',
             'The first two lessons of Introduction to Case Solving, with an account. You can also see the whole curriculum, which is on this page.')]
    faq_html = ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in faqs)
    tail = f'''<section class="bg-mist"><div class="wrap">
  <div class="section-head reveal"><h2>Questions</h2></div>
  <div class="faq reveal">{faq_html}</div>
  <div class="cta-band reveal" style="margin-top:48px"><h2>Start with the fundamentals.</h2>
    <p>The first two lessons are free. See how it teaches before you decide.</p>
    <div class="btn-row"><a class="btn btn-light" href="{u('ai/learn')}" data-lp="start_end">Start learning {arrow}</a>{intro_btn(ctx, 'btn-ghost')}</div>
    <span class="sun" aria-hidden="true"></span>
  </div>
</div></section>'''

    page('academy', 'Mada Academy: learn consulting case solving',
         f'A case-solving curriculum: {A.MODULES} modules, {A.LESSONS} lessons, {A.VIDEOS} videos, {A.EXERCISES} marked exercises and an AI tutor. '
         f'Part of Mada AI, in every pass from ${price}.',
         hero + strip + ways_sec + (stories_band(u, arrow) if stories_listed() else '') + curriculum + doing + journey + pricing + cross + tail, ctx,
         ld=SEO.academy(A.MODULES, A.LESSONS, A.VIDEOS, A.EXERCISES, price))


def ai_learn():
    ctx = Ctx('ai/learn')
    u = ctx.url
    if not (C.LEARN_LIVE and C.SUPABASE_PUBLISHABLE_KEY):
        app = '<p class="muted">The course opens soon.</p>'
    else:
        app = (f'<div id="learn-app" data-api="{C.SUPABASE_URL}" data-key="{C.SUPABASE_PUBLISHABLE_KEY}" data-start="{u("ai/case-practice/start")}"'
               f' data-maths="{u("ai/maths")}" data-terms="{u("terms")}" data-refunds="{u("refunds")}" data-pass-from="{C.ACADEMY_PRICE_USD}" data-pricing="{u("pricing")}"'
               f' data-art="{ctx.asset("img/academy/")}" data-expert="{u("expert")}"'
               + (f' data-voice-src="{ctx.asset("js/vendor/elevenlabs-client.js")}?v={C.VERSION}"' + ('' if C.LEARN_VOICE_PUBLIC else ' data-voice-private="1"') if C.LEARN_VOICE_LIVE else '') + '>'
               '<noscript><p>This page needs JavaScript.</p></noscript></div>')
    topics = ['Introduction to Case Solving', 'Structuring and Problem Solving', 'Quantitative Skills', 'Business Judgment', 'Common Case Types', 'Final Recommendations']
    topics_html = ''.join(f'<li>{t}</li>' for t in topics)
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada Academy</p>
  <h1>Learn to solve consulting cases, step by step.</h1>
  <p class="lede">A structured course that combines three ways of learning. Take a free look at the introduction, then continue with an Academy Pass, ${C.ACADEMY_PRICE_USD} for 90 days.</p>
</div></header>
<section id="ln-pitch">
  <div class="wrap">
    <div class="journey three">
      <div class="step"><div class="step-top">{icon('book')}<span class="num">01</span></div><h3>Read &amp; Learn</h3><p>Structured written lessons with interactive exercises and specific AI feedback. The first two lessons are free.</p></div>
      <div class="step"><div class="step-top">{icon('play')}<span class="num">02</span></div><h3>Watch &amp; Learn</h3><p>Short animated videos that show each concept in action. Included in every Mada AI pass.</p></div>
      <div class="step"><div class="step-top">{icon('chat')}<span class="num">03</span></div><h3>Talk with Nour</h3><p>A conversational AI coach who explains, answers questions, works through cases with you and challenges your reasoning.</p></div>
    </div>
    <h2 class="lp-sub" style="margin-top:44px">What you will cover</h2>
    <ul class="lp-topics">{topics_html}</ul>
  </div>
</section>
<section class="tight">
  <div class="wrap">
    {app}
    {learn_footer(u)}
  </div>
</section>
'''
    page('ai/learn', 'Mada Academy',
         'Mada Academy: a structured course on consulting case interviews, with exercises, AI feedback and a conversational coach.',
         body, ctx, noindex=True, extra_js=('js/pricing-data.js', 'js/upgrade-modal.js', 'js/mada-ui.js', 'js/ai-session.js', 'js/learn.js'))


# ---------------------------------------------------------------- Mada Readiness Assessment
def ai_readiness():
    ctx = Ctx('ai/readiness')
    u = ctx.url
    if not (C.READINESS_LIVE and C.SUPABASE_PUBLISHABLE_KEY):
        app = '<p class="muted">The assessment opens soon.</p>'
    else:
        app = (f'<div id="readiness-app" data-api="{C.SUPABASE_URL}" data-key="{C.SUPABASE_PUBLISHABLE_KEY}" data-start="{u("ai/case-practice/start")}"'
               f' data-academy="{u("ai/learn")}" data-maths="{u("ai/maths")}" data-expert="{u("expert")}" data-cv="{u("expert")}#career-strategy" data-privacy="{u("privacy")}" data-account="{u("ai/account")}" data-catalog="{_html.escape(json.dumps(product_catalog(u), separators=(",", ":")), quote=True)}" aria-live="polite">'
               '<noscript><p>This page needs JavaScript.</p></noscript></div>')
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada AI</p>
  <h1>Mada Readiness Assessment</h1>
  <p class="lede">Find out where you stand for consulting recruitment, what to improve first and how Mada can help, then track your progress.</p>
</div></header>
<section>
  <div class="wrap narrow">
    {app}
    <div data-mada-nav="pair" data-expert="{u('expert')}" data-account="{u('ai/account')}"><div class="m-nav-grid m-nav-pair">
      <a class="m-nav-card" href="{u('expert')}"><span class="m-icon">{icon('people', wrap=False)}</span><span class="m-nav-body"><span class="m-nav-title">Work with a Mada coach</span><span class="m-nav-text">Get personalised guidance from an experienced consultant.</span></span><span class="m-nav-go">{icon('arrow', wrap=False)}</span></a>
      <a class="m-nav-card" href="{u('ai/account')}"><span class="m-icon">{icon('dashboard', wrap=False)}</span><span class="m-nav-body"><span class="m-nav-title">My Mada</span><span class="m-nav-text">Access your saved assessments, reports and progress.</span></span><span class="m-nav-go">{icon('arrow', wrap=False)}</span></a>
    </div></div>
  </div>
</section>
'''
    page('ai/readiness', 'Mada Readiness Assessment',
         'Mada Readiness Assessment: a free ten-minute assessment of your consulting applications, case interviews and fit interviews, with a personal plan.',
         body, ctx, noindex=True, extra_js=('js/mada-ui.js', 'js/ai-session.js', 'js/report-insights.js', 'js/readiness.js'))


# ---------------------------------------------------------------- Mada AI "My Mada" (one sign-in; everything the candidate has, in one place)
def product_catalog(u):
    """The Mada AI product catalog. My Mada is its source of truth: every tile (the ones a candidate owns and the Explore more
    ones) takes its name, text, icon, status, link, CTA label and price from here, so a change is made once. Coming-soon items
    have no link. 'plan' and 'service' entries are not among the six Mada AI products but sit in the same grid."""
    def status(flag):
        return 'live' if flag else 'soon'
    start = u('ai/case-practice/start')
    maths_live = bool(C.MATHS_PAID_LIVE and C.SUPABASE_PUBLISHABLE_KEY)
    return [
        dict(id='pass', kind='plan', name='Academy and Pro passes', icon='unlimited', status='live', href=u('pricing'),
             cta='See the plans', price=f'From ${C.ACADEMY_PRICE_USD}, one payment',
             text='Interviews, the full Mada Academy and case maths drills for 90 days. Nothing renews.'),
        dict(id='readiness', kind='product', name='Readiness Assessment', icon='gauge', status=status(C.READINESS_LIVE), href=u('ai/readiness'),
             cta='Take the assessment', price='Free',
             text='A free ten-minute assessment of where you stand, with a personal plan for what to work on next.'),
        dict(id='cv', kind='product', name='AI CV Review', icon='cv', status='soon', href='', cta='', price='',
             text='Upload your CV and get structured feedback on what consulting recruiters look for.'),
        dict(id='academy', kind='product', name='Mada Academy', icon='cap', status=status(C.LEARN_LIVE), href=u('ai/learn'),
             cta='Open Mada Academy', price='Included in every pass',
             text='Structured lessons and exercises to learn case solving step by step, with Talk with Nour, your AI coach, in every lesson.'),
        (dict(id='fit', kind='product', name='Fit Interview', icon='fit', status='live', href=u('ai/fit-interview'), cta='Start a fit interview',
              price='Included in every pass',
              text='Put your preparation to the test with a realistic AI interviewer and a detailed report.')
         if fit_listed() else
         dict(id='fit', kind='product', name='Fit Interviews', icon='fit', status='soon', href='', cta='', price='',
              text='Practise behavioural and motivation questions with an AI interviewer and get feedback on your stories.')),
        dict(id='case', kind='product', name='Case Interviews', icon='interview', status='live', href=start,
             cta='Practise a case', price='Included in every pass',
             text='Practise a real case with an AI interviewer and get a scored report.'),
        dict(id='maths', kind='product', name='Case Math Mastery', icon='maths', status=status(maths_live), href=u('ai/maths'),
             cta='See Case Math Mastery', price='Included in every pass',
             text='Timed case-math questions with worked solutions and a progress report.'),
        dict(id='coach', kind='service', name='Mada Experts', icon='coach', status='live', href=u('expert'),
             cta='See Mada Experts', price='',
             text='Work 1:1 with a consultant on your applications, cases and offers.'),
    ] + ([dict(id='stories', kind='product', name='My Stories', icon='bookmark', status='live', href=u('ai/stories'), cta='Open My Stories', price='',
               text='Your experiences. Your achievements. Your interview-ready stories. All in one place.')] if stories_listed() else [])


def ai_account():
    ctx = Ctx('ai/account')
    u = ctx.url
    cfg_url = C.SUPABASE_URL if C.SUPABASE_PUBLISHABLE_KEY else ''
    cfg_key = C.SUPABASE_PUBLISHABLE_KEY or ''
    maths = '1' if (C.MATHS_PAID_LIVE and C.SUPABASE_PUBLISHABLE_KEY) else ''
    catalog = _html.escape(json.dumps(product_catalog(u), separators=(',', ':')), quote=True)
    body = f'''
<header class="subhero" id="mm-hero"><div class="wrap">
  <p class="eyebrow">Mada AI &middot; My Mada</p>
  <h1 id="mm-title">My Mada</h1>
  <p class="lede" id="mm-lede" hidden></p>
</div></header>
<section>
  <div class="wrap narrow">
    <div id="account-app" data-api="{cfg_url}" data-key="{cfg_key}" data-maths="{maths}"
         data-maths-url="{u('ai/maths')}" data-start="{u('ai/case-practice/start')}" data-reports="{u('ai/reports')}" data-book="{u('expert')}" data-learn="{u('ai/learn')}" data-email="{C.EMAIL}" data-catalog="{catalog}" aria-live="polite">
      <noscript><p>This page needs JavaScript.</p></noscript>
      <p class="muted">Loading&hellip;</p>
    </div>
    <div class="ms-foot">
      <div class="ms-grid">
        <a class="ms-card" href="mailto:{C.EMAIL}">
          <span class="ms-ic">{icon('chat', wrap=False)}</span>
          <span class="ms-body"><span class="ms-title">Questions?</span><span class="ms-cta">{C.EMAIL}</span></span>
        </a>
        <a class="ms-card" href="{u('privacy')}">
          <span class="ms-ic">{icon('shield', wrap=False)}</span>
          <span class="ms-body"><span class="ms-title">Privacy policy</span><span class="ms-cta">Read our privacy policy <span class="ms-arrow" aria-hidden="true">&rarr;</span></span></span>
        </a>
      </div>
    </div>
  </div>
</section>
'''
    page('ai/account', 'My Mada',
         'Your Mada AI Case Math Mastery, case interviews and reports in one place.',
         body, ctx, noindex=True, extra_js=('js/pricing-data.js', 'js/upgrade-modal.js', 'js/mada-ui.js', 'js/ai-session.js', 'js/my-profile.js', 'js/my-mada.js'))


# ---------------------------------------------------------------- Mada team dashboard (coach accounts only; the database refuses everyone else)
def ai_admin():
    ctx = Ctx('ai/admin')
    u = ctx.url
    cfg_url = C.SUPABASE_URL if C.SUPABASE_PUBLISHABLE_KEY else ''
    cfg_key = C.SUPABASE_PUBLISHABLE_KEY or ''
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada team</p>
  <h1>Dashboard</h1>
  <p class="lede">Sign-ups, purchases, interviews and who is applying. Only coach accounts can open this.</p>
</div></header>
<section>
  <div class="wrap">
    <div id="admin-app" data-api="{cfg_url}" data-key="{cfg_key}" data-home="{u('ai/account')}" aria-live="polite">
      <noscript><p>This page needs JavaScript.</p></noscript>
      <p class="muted">Loading&hellip;</p>
    </div>
  </div>
</section>
'''
    page('ai/admin', 'Dashboard', 'Mada team dashboard.', body, ctx, noindex=True, extra_js=('js/ai-session.js', 'js/admin.js'))


# ---------------------------------------------------------------- Mada AI "My reports" (signed-in list of all released reports)
def ai_reports():
    ctx = Ctx('ai/reports')
    u = ctx.url
    cfg_url = C.SUPABASE_URL if C.SUPABASE_PUBLISHABLE_KEY else ''
    cfg_key = C.SUPABASE_PUBLISHABLE_KEY or ''
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada AI &middot; My reports</p>
  <h1>Your reports, in one place</h1>
  <p class="lede">Every practice interview you have taken, newest first. Open any one to read it again.</p>
</div></header>
<section>
  <div class="wrap narrow">
    <div id="reports-app" data-api="{cfg_url}" data-key="{cfg_key}" data-start="{u('ai/case-practice/start')}" aria-live="polite">
      <noscript><p>This page needs JavaScript to show your reports.</p></noscript>
      <p class="muted">Loading&hellip;</p>
    </div>
    <div data-mada-nav="guidance" data-email="{C.EMAIL}" data-expert="{u('expert')}" data-account="{u('ai/account')}"><section class="m-guidance"><h2 class="m-guidance-title">Need a little more guidance?</h2><div class="m-nav-grid m-nav-trio">
      <a class="m-nav-card" href="mailto:{C.EMAIL}"><span class="m-icon">{icon('mail', wrap=False)}</span><span class="m-nav-body"><span class="m-nav-title">Contact us</span><span class="m-nav-text">Questions about your report? We&rsquo;re here to help.</span><span class="m-nav-cta">Email us &rarr;</span></span></a>
      <a class="m-nav-card" href="{u('expert')}"><span class="m-icon">{icon('chat', wrap=False)}</span><span class="m-nav-body"><span class="m-nav-title">Speak with a coach</span><span class="m-nav-text">Discuss your results and build a personalised preparation plan.</span><span class="m-nav-cta">Book a coach &rarr;</span></span></a>
      <a class="m-nav-card" href="{u('ai/account')}"><span class="m-icon">{icon('dashboard', wrap=False)}</span><span class="m-nav-body"><span class="m-nav-title">My Mada</span><span class="m-nav-text">Access your reports, assessments and learning progress.</span><span class="m-nav-cta">Open My Mada &rarr;</span></span></a>
    </div></section></div>
  </div>
</section>
'''
    page('ai/reports', 'My reports',
         'All your Mada AI interview reports in one place.',
         body, ctx, noindex=True, extra_js=('js/pricing-data.js', 'js/upgrade-modal.js', 'js/mada-ui.js', 'js/ai-session.js', 'js/report-insights.js', 'js/my-reports.js'))


def ai_start():
    ctx = Ctx('ai/case-practice/start')
    u = ctx.url
    cfg_url = C.SUPABASE_URL if C.SUPABASE_PUBLISHABLE_KEY else ''
    cfg_key = C.SUPABASE_PUBLISHABLE_KEY or ''
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada AI &middot; Case Interviews</p>
  <h1>Your AI interview</h1>
  <p class="lede">A spoken case interview, then a structured report on how you did.</p>
</div></header>
<section>
  <div class="wrap">
    <div id="call-app" data-api="{cfg_url}" data-key="{cfg_key}" data-terms="{u('terms')}" aria-live="polite">
      <noscript><p>This page needs JavaScript and a microphone.</p></noscript>
      <p class="muted">Loading&hellip;</p>
    </div>
    <div class="m-info" data-mada-info data-reports="{u('ai/reports')}" data-support="mailto:{C.EMAIL}" data-privacy="{u('privacy')}" data-home="{u('')}">
      <noscript><p class="muted">Your earlier reports: <a href="{u('ai/reports')}">My reports</a>. Problems with your call? <a href="mailto:{C.EMAIL}">{C.EMAIL}</a>. The report is a Mada developmental assessment, not official employer scoring. See our <a href="{u('privacy')}">privacy policy</a>.</p></noscript>
    </div>
  </div>
</section>
'''
    page('ai/case-practice/start', 'Start a case interview',
         'Sign in to My Mada, choose your interviewer, case type and difficulty, and start a spoken AI case interview.',
         body, ctx, noindex=True, extra_js=('js/pricing-data.js', 'js/upgrade-modal.js', 'js/mada-ui.js', 'js/vendor/elevenlabs-client.js', 'js/ai-session.js', 'js/case-library.js', 'js/report-view.js', 'js/call.js'))


# ---------------------------------------------------------------- coaches
def coaches():
    ctx = Ctx('coaches')
    u = ctx.url
    h = HANI
    exp = ''.join(f'<li>{x}</li>' for x in h['experience'])
    edu = ''.join(f'<li>{x}</li>' for x in h['education'])
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Coaches</p>
  <h1>Coaches who have been hired, and invited by the Mada team</h1>
  <p class="lede">Every Mada coach has worked at the kind of firm you&rsquo;re targeting. Every one is vetted by the Mada team before joining, and every candidate is matched to the right coach.</p>
</div></header>

<section class="bg-mist">
  <div class="wrap">
    <div class="section-head reveal"><p class="eyebrow">Our coaches</p><h2>Experienced consultants, vetted by the Mada team</h2></div>
    {coach_filters()}
    <div class="grid g2" id="coach-grid">{coach_cards(ctx)}</div>
    <p class="card" id="f-empty" hidden style="margin-top:20px">No coach matches both filters yet. Try clearing one, or tell us what you need on the intro call and we&rsquo;ll match you.</p>
    <p class="muted small" style="margin-top:20px">Our bench is growing. New coaches join only after being vetted by the Mada team.</p>
  </div>
</section>

<section>
  <div class="wrap">
    <div class="section-head reveal"><p class="eyebrow">How we choose coaches</p><h2>Who coaches at Mada</h2></div>
    <div class="grid g3">
      <div class="card reveal">{icon('target')}<h3>Where they&rsquo;ve worked</h3><p>Coaches come from MBB, Tier 2 strategy firms such as Strategy&amp;, Oliver Wyman, Kearney, Roland Berger and Arthur D. Little, and Big Four strategy practices. Some are current consultants coaching alongside their role.</p></div>
      <div class="card reveal">{icon('badge')}<h3>How they&rsquo;re vetted</h3><p>Every coach is vetted by the Mada team before joining. We look for people who have interviewed or hired, and who can give direct, specific feedback.</p></div>
      <div class="card reveal">{icon('link')}<h3>How you&rsquo;re matched</h3><p>The Mada team matches every candidate to a coach based on target firms, office, level and the step you&rsquo;re at. If you have a preference, tell us on the intro call.</p></div>
    </div>
  </div>
</section>

<section class="bg-navy">
  <div class="wrap">
    <div class="split">
      <div class="reveal"><p class="eyebrow">Coach with Mada</p><h2>Consultant, and want to coach?</h2></div>
      <div class="reveal"><p>We&rsquo;re growing the bench with experienced consultants from MBB, Tier 2 strategy firms and Big Four strategy practices. Tell us a little about yourself and the Mada team will be in touch.</p>
        <div class="btn-row" style="margin-top:24px"><a class="btn btn-light" href="{mailto('Coaching with Mada', 'Hi Mada team,' + chr(10) + chr(10) + 'I would like to coach with Mada.' + chr(10) + chr(10) + 'Current / previous firm and title:' + chr(10) + 'Candidates coached so far:' + chr(10) + 'LinkedIn:' + chr(10))}">Apply to coach</a></div></div>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <div class="section-head reveal"><p class="eyebrow">What candidates say</p><h2>Coaching with Mada</h2></div>
    <div class="lp-persons fb-grid">{feedback_cards()}</div>
  </div>
</section>
{cta_band(ctx)}
'''
    page('coaches', 'Our consulting coaches',
         'Mada coaches have worked at Oliver Wyman, Strategy&, FTI and other strategy firms, and every coach is '
         'vetted by the Mada team.',
         body, ctx, ld=SEO.coaches_page([(c['name'], c['role']) for c in COACHES]))


# ---------------------------------------------------------------- about
def about():
    ctx = Ctx('about')
    u = ctx.url
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">About Mada</p>
  <h1>We help ambitious people get into consulting, then keep rising once they&rsquo;re in</h1>
</div></header>

<section>
  <div class="wrap">
    <div class="split">
      <div class="reveal">
        <p class="eyebrow">The name</p>
        <h2>Mada means reach</h2>
        <p class="lede" style="margin-top:16px">In Arabic, <span lang="ar" style="font-family:var(--arabic)">مدى</span> (mada) means reach, range or horizon: how far a career can go.</p>
        <p class="muted">Our logo is a horizon line with the sun rising over it. Our job is to extend how far every candidate can reach: into the room, and beyond it.</p>
      </div>
      <div class="reveal" style="background:var(--navy);border-radius:var(--radius);min-height:320px;display:grid;place-items:center;text-align:center;padding:40px;position:relative;overflow:hidden">
        <div>
          <div lang="ar" style="font-family:var(--arabic);font-weight:700;font-size:clamp(110px,14vw,170px);line-height:1;color:var(--dawn)">مدى</div>
          <p style="color:#fff;font-weight:600;margin-top:24px">Mada (n.): reach, range, horizon.</p>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="bg-navy">
  <div class="wrap">
    <p class="eyebrow">What we believe</p>
    <h2 style="max-width:920px" class="reveal">Talent is everywhere. Access to people who know how the system works is not.</h2>
    <div class="beliefs">
      <div class="belief reveal"><h4>Our belief</h4><p>The gap is knowledge of the process, not potential.</p></div>
      <div class="belief accent reveal"><h4>Our purpose</h4><p>Extend how far every candidate can reach: into the room, and beyond it.</p></div>
      <div class="belief reveal"><h4>How we work</h4><p>Insider-led, vetted by the Mada team and matched to you, with one partner before and after the offer.</p></div>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <div class="split">
      <div class="reveal"><p class="eyebrow">What we are, and aren&rsquo;t</p><h2>A career partner, not a recruiter</h2></div>
      <div class="reveal">
        <p>Mada is not a recruitment agency. We don&rsquo;t place candidates into jobs, and we have no relationship with any employer&rsquo;s hiring decisions.</p>
        <p>We are not only interview coaching either. We help candidates decide where to aim, position themselves, build a strategy to get in, prepare for the process, negotiate the offer, and then do well once they&rsquo;re in.</p>
        <p>We&rsquo;re built in the UAE around Middle East recruiting, and open to candidates anywhere.</p>
      </div>
    </div>
  </div>
</section>

<section class="bg-mist" id="giving-back">
  <div class="wrap narrow">
    <div class="reveal">
      {icon('heart')}
      <p class="eyebrow">Giving back</p>
      <h2>Your journey can help support someone else&rsquo;s</h2>
      <p class="lede" style="margin-top:16px">Mada is built on the idea that access to the right guidance can change someone&rsquo;s trajectory. As Mada grows, we intend to donate a portion of our profits to support education in Lebanon, including through UNESCO and LIFE Lebanon.</p>
      <p class="muted small">This is a contribution we intend to make, not a partnership, endorsement or affiliation with UNESCO or LIFE Lebanon. Details of how and when donations are made will be published here once they are formalised.</p>
    </div>
  </div>
</section>
{cta_band(ctx, 'Wherever you are in your journey, we&rsquo;ll meet you there')}
'''
    page('about', 'About us',
         'Mada means reach. Founded by Hani Abi Khalil, a consultant and official Oliver Wyman interviewer, to '
         'help people get into consulting and rise once they are in.',
         body, ctx, ld=SEO.about())


# ---------------------------------------------------------------- CV review
def subscribe_block(ctx):
    """Email signup (marketing consent). Wording version site-2026-11-15; see docs/email-automation/consent-wording.md in mada-ai.
    The checkbox is unticked, the browser holds only the publishable key and can only call subscribe_marketing()."""
    u = ctx.url
    if not C.SUPABASE_PUBLISHABLE_KEY:
        return ''
    return f'''<section class="tight" id="subscribe">
  <div class="wrap narrow">
    <h2>Get practical advice by email</h2>
    <p class="muted">Short, practical emails on breaking into consulting, plus news about our coaching and Mada AI. No spam, and you can unsubscribe at any time.</p>
    <form id="subscribe-form" class="sub-form" novalidate data-api="{C.SUPABASE_URL}" data-key="{C.SUPABASE_PUBLISHABLE_KEY}">
      <label class="wl-label" for="sub-email">Email address</label>
      <input class="wl-input" id="sub-email" name="email" type="email" autocomplete="email" inputmode="email" required maxlength="254">
      <label class="wl-consent"><input type="checkbox" id="sub-consent"><span>Send me emails from Mada Coaching: practical advice on breaking into consulting, and news about our coaching and Mada AI. I can unsubscribe at any time.</span></label>
      <p class="wl-msg" id="sub-msg" role="status" aria-live="polite"></p>
      <button class="btn btn-primary" type="submit" id="sub-submit">Sign up</button>
      <p class="muted small">We use your email only to send you Mada emails. See our <a href="{u('privacy')}">Privacy Policy</a>. Mada Coaching FZE, Sharjah Publishing City Free Zone, United Arab Emirates.</p>
      <noscript><p class="muted small">JavaScript is needed for this form. Or write to <a href="mailto:{C.EMAIL}">{C.EMAIL}</a>.</p></noscript>
    </form>
  </div>
</section>'''


def resources():
    from guides_data import GUIDES
    import re
    ctx = Ctx('resources')
    u = ctx.url
    names = {'consulting': 'Consulting recruiting', 'gcc': 'Middle East recruiting', 'career': 'Career strategy'}

    def fix(b):
        return re.sub(r'\{\{([^}]*)\}\}', lambda m: u(m.group(1)), b)
    cats = []
    for cat, label in names.items():
        items = ''.join(f'''<details id="{g['id']}"><summary>{g['title']}<span class="meta">{g['mins']}</span></summary>
<div class="answer guide-body">{fix(g['body'])}</div></details>''' for g in GUIDES if g['cat'] == cat)
        cats.append(f'<div class="guide-cat" data-cat="{cat}"><h3>{label}</h3><div class="faq">{items}</div></div>')
    filters = '<button class="filter" type="button" data-cat="all" aria-pressed="true">All guides</button>' + ''.join(
        f'<button class="filter" type="button" data-cat="{c}" aria-pressed="false">{l}</button>' for c, l in names.items())
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Resources</p>
  <h1>Free guides to consulting recruiting, written from the hiring side</h1>
  <p class="lede">CVs, cases, fit, networking, Middle East offices, offers and your first months in the job. No sign-up.</p>
</div></header>

<section>
  <div class="wrap narrow">
    <div class="filters" role="group" aria-label="Filter guides">{filters}</div>
    {''.join(cats)}
  </div>
</section>
<section class="tight" style="padding-top:0">
  <div class="wrap"><div class="btn-row" style="justify-content:center"><a class="btn btn-primary" href="{u('ai')}">Practise with Mada AI</a><a class="btn btn-ghost" href="{u('expert')}">Work 1:1 with a coach</a></div></div>
</section>
{subscribe_block(ctx)}
{cta_band(ctx, 'Want this applied to your own situation?', 'A free 20-minute intro call is the quickest way to find out where to focus.')}
'''
    page('resources', 'Free consulting recruiting guides',
         'Free guides on consulting CVs, case and fit interviews, networking, Saudi and UAE recruiting, offers and your first 90 days in consulting.',
         body, ctx, extra_js=('js/subscribe.js',))


# ---------------------------------------------------------------- book
def price_of(key):
    """Price of a service from the data file, as plain text (so the FAQ cards never drift from the services page)."""
    import re as _re
    for st in STAGES:
        for sv in st['services']:
            if sv['key'] == key:
                return _re.sub(r'<small>(.*?)</small>', r'\1', sv['expert'])
    raise KeyError(key)


def book():
    ctx = Ctx('book')
    u = ctx.url
    live = bool(C.BOOKING.get('intro'))
    if live:
        booking = f'<a class="btn btn-primary" href="{C.BOOKING["intro"]}" target="_blank" rel="noopener">Pick a time <span class="arrow" aria-hidden="true">&rarr;</span></a>'
    else:
        booking = f'<a class="btn btn-primary" href="{book_href("intro", "Free intro call")}">Email us to book <span class="arrow" aria-hidden="true">&rarr;</span></a>'
    if live:
        book_title = 'Pick a time that suits you.'
        book_text = f'Choose a slot in the calendar and you&rsquo;ll get a confirmation by email. It helps if you have a few lines ready about where you are. Prefer to write first? Email <a href="mailto:{C.EMAIL}">{C.EMAIL}</a>.'
    else:
        book_title = 'Email us, and we&rsquo;ll send you times.'
        book_text = f'Online booking is opening shortly. Until then, email <a href="mailto:{C.EMAIL}">{C.EMAIL}</a> with a few lines about where you are. We reply within one working day.'
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Book a free 20-minute intro call</p>
  <h1>Tell us where you are. We&rsquo;ll figure out the next step together.</h1>
  <p class="lede">No charge and no obligation. You tell us what you&rsquo;re targeting, and we tell you where to start, or honestly if we&rsquo;re not the right help.</p>
</div></header>

<section>
  <div class="wrap">
    <div class="grid g2" style="gap:40px;align-items:start">
      <div class="card reveal" style="padding:36px">
        <span class="tag">How to book</span>
        <h2 style="font-size:32px">{book_title}</h2>
        <p class="muted" style="margin-top:12px">{book_text}</p>
        <ul class="checks"><li>Where you are now (studying, working, already in consulting)</li><li>What you&rsquo;re targeting: firms, roles, office</li><li>Any deadlines, such as an interview date</li><li>Your time zone</li><li>Your CV, if you have one ready</li></ul>
        <div class="btn-row" style="margin-top:28px">{booking}</div>
      </div>
      <div class="reveal">
        <h3>Already know what you need?</h3>
        <p class="muted">Every service can be booked directly.</p>
        <div class="grid" style="gap:12px;margin-top:20px">
          <a class="card" style="text-decoration:none;padding:20px 24px" href="{u('expert#full-journey')}"><b style="color:var(--ink)">The Full Journey</b> <span class="muted">&middot; {FULL_JOURNEY['expert']}</span><br><span class="small muted">Position to Land as one engagement</span></a>
          <a class="card" style="text-decoration:none;padding:20px 24px" href="{u('expert#mock')}"><b style="color:var(--ink)">Interview &amp; Offer Preparation</b> <span class="muted">&middot; {price_of('mock')}</span><br><span class="small muted">Case and fit mocks, feedback, and the offer</span></a>
          <a class="card" style="text-decoration:none;padding:20px 24px" href="{u('expert#progress-session')}"><b style="color:var(--ink)">Consulting Exit Strategy</b> <span class="muted">&middot; {price_of('progress-session')}</span><br><span class="small muted">For consultants planning a move beyond consulting</span></a>
          <a class="card" style="text-decoration:none;padding:20px 24px" href="{u('expert#membership')}"><b style="color:var(--ink)">Career Mentorship</b> <span class="muted">&middot; {price_of('membership')}</span><br><span class="small muted">Ongoing guidance to grow within consulting</span></a>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="bg-mist" id="faq">
  <div class="wrap narrow">
    <div class="section-head reveal"><p class="eyebrow">FAQ</p><h2>Everything else, answered</h2></div>
    {faq(faq_full(u))}
    <p class="muted" style="margin-top:24px">Something else? Email <a href="mailto:{C.EMAIL}">{C.EMAIL}</a>.</p>
  </div>
</section>
'''
    page('book', 'Book a free intro call',
         'Book a free, no-obligation 20-minute intro call with Mada Coaching, and find answers to common questions '
         'about our consulting career coaching.',
         body, ctx, ld=SEO.faq([(plain(q), plain(a)) for q, a in faq_full(u)]))


# ---------------------------------------------------------------- legal
ENTITY = ('Mada Coaching is operated by Mada Coaching FZE, registered at the Sharjah Publishing City Free Zone, Sharjah, United Arab Emirates (registration number 4432288), with its address at Business Centre, Sharjah Publishing City Free Zone, Sharjah, United Arab Emirates.')


def legal(path, title, sections, desc):
    updated = 'December 2026' if path in ('terms', 'refunds') else 'November 2026' if path in ('privacy', 'cookies') else 'October 2026'
    ctx = Ctx(path)
    u = ctx.url
    parts = []
    for h, content in sections:
        parts.append(f'<h2>{h}</h2>{content}')
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Legal</p>
  <h1>{title}</h1>
  <p class="lede">Last updated: {updated}</p>
</div></header>
<section><div class="wrap narrow legal">{"".join(parts).replace("{{refunds}}", u("refunds"))}</div></section>
'''
    page(path, title, desc, body, ctx)


def legal_pages():
    E = C.EMAIL
    legal('privacy', 'Privacy Policy', [
        ('Who we are', f'<p>Mada Coaching (&ldquo;Mada&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) provides 1:1 career and interview coaching for consulting. This policy explains what personal information we collect when you use {C.DOMAIN} or book a session with us, why we collect it, and what rights you have over it. {ENTITY} For any question about this policy, or to exercise any of the rights below, contact us at <a href="mailto:{E}">{E}</a>.</p>'),
        ('What we collect', '<ul><li><strong>Booking information</strong>: your name, email address, time zone and any notes you give us when you book a session, by email or through our scheduling provider once online booking is live.</li><li><strong>Coaching materials</strong>: documents you choose to share with us, such as a CV, cover letter, LinkedIn profile, job descriptions or offer details.</li><li><strong>Session notes</strong>: our own working notes, so we can prepare for and follow up on your sessions.</li><li><strong>Payment information</strong>: payments are processed by our payment provider. We receive confirmation that a payment was made; we do not receive or store your full card details.</li><li><strong>Correspondence</strong>: emails and messages you send us.</li><li><strong>Your Mada AI profile</strong>: if you complete the profile in My Mada, we store what you enter (name, email, date of birth if you choose to give it, city, country, nationality, education, experience, universities, target firms and offices, and when you expect to interview). We use it to personalise your experience and to understand and support our candidates. The Mada team can see it; the AI interviewers do not read it. You can edit or delete it at any time in My Mada.</li><li><strong>AI tools</strong>: when Mada AI tools open, the content you submit to them (for example a CV or practice answers) is processed to give you feedback. We will describe this in more detail here before any tool goes live.</li><li><strong>Sign-in security check</strong>: we use Cloudflare Turnstile to check that sign-in and sign-up requests come from a person, not a bot. Cloudflare processes your IP address and browser information for this check.</li><li><strong>Where you came from</strong>: when you first visit, your browser keeps the campaign or website that sent you and the page you landed on. If you then create an account, we save that with it, so we can see which channels bring candidates. It contains no personal details and you can clear it by clearing your browser data.</li><li><strong>Usage data</strong>: when you browse this site, our analytics provider collects the pages you visit, how you arrived, your approximate location from your IP address, and your device and browser. See the Cookies and analytics section below.</li></ul>'),
        ('Why we use it', '<p>We use this information to deliver the coaching you have booked, to prepare tailored feedback on your materials, to match you with a coach, to manage payments and scheduling, and to respond to your enquiries. We rely on the performance of our agreement with you as the basis for most of this processing, and on our legitimate interest in running and improving the service for the rest. Where we send you optional updates, such as waitlist emails, we rely on your consent, and you can withdraw it at any time.</p>'),
        ('Who we share it with', '<p>We share personal information only with the coach matched to you and the service providers we need to operate: scheduling, payment, email, file storage, analytics and AI providers, and professional advisers where required. Every Mada coach is bound to keep what you share confidential. We do not sell your personal information, and we do not share your CV, materials or session content with employers, recruiters or any third party without your explicit instruction.</p>'),
        ('Confidentiality of your job search', '<p>What you tell us about your current employer, your search, your compensation or your offers stays between you, your coach and Mada. We will never contact an employer about you, disclose that you are looking, or use your name or materials in marketing without your written permission.</p>'),
        ('International transfers', '<p>We work with candidates, coaches and providers in several countries, so your information may be processed outside your country of residence. Where that happens we rely on the safeguards offered by those providers, including standard contractual clauses where applicable.</p>'),
        ('Mada AI voice interviews', f'<p>When you use Case Interviews, you speak with an AI interviewer (Tatiana, Faisal, Arthur, Layal, Joe or Mona). We collect your email address, a recording of your voice during the call that is turned into a transcript, and the scores and report generated from it. You accept a recording and scoring notice before every call.</p><ul><li><strong>Why</strong>: to run the interview, assess it and send you your report. We rely on your consent and on providing the service you chose.</li><li><strong>Automated scoring</strong>: an AI scores the transcript against Mada&rsquo;s rubric. The report is developmental feedback, not official employer scoring, and it is not used to make decisions about you with legal or similar effect. A Mada coach checks a small number of reports. Ask us at <a href="mailto:{E}">{E}</a> for a human review of yours.</li><li><strong>Who processes it</strong>: ElevenLabs runs the voice call, Anthropic scores the transcript, Supabase stores the data (in Frankfurt, Germany) and our email provider sends your report link. We store the transcript, not the audio; our voice provider may hold the conversation for a limited period under its own settings and terms.</li><li><strong>How long</strong>: we delete the transcript 90 days after your call. We keep your scores and report so you can come back to them until you ask us to delete them.</li><li><strong>Who sees it</strong>: you, and Mada staff where needed to run, check and improve the service. We never share it with employers or recruiters.</li></ul>'),
    ] + ([
        ('Fit interview preparation', '<p>When you use Craft Your Stories with Nour, we keep what you tell Nour, the answers drafted from it, their earlier versions and, if you upload your CV, its text with contact details removed (not the file itself), in your account, until you delete them or your account. Nour&rsquo;s replies and drafts are generated by Anthropic&rsquo;s models, which process that text. Coaches cannot open your stories or CV in Mada&rsquo;s tools, and the fit interviewer and its scoring never read your stories. If you press &ldquo;send to Nour&rdquo; on a fit report, the questions to work on, your answers from that interview and the feedback are added to your stories.</p><p>If you choose to talk a story through with Nour out loud, ElevenLabs runs the voice call: your voice is recorded and transcribed, and the call is kept for up to 90 days and then deleted. The words from the call are saved in your story like typed answers. You accept a recording notice before each call, nothing is scored, and typing is always available instead.</p><p>When you take a fit interview you speak with an AI interviewer, Alex. The recording notice, the 90-day transcript retention, AI scoring and providers are as described for voice interviews above. If you choose a CV interview, or let the interviewer read your CV, the CV text you shared is given to the interviewer for that call. A Mada coach may review a report and its transcript before it is released.</p>'),
    ] if stories_listed() or fit_listed() else []) + [
        ('Voice coach in the course', f'<p>In Mada Academy (the course Introduction to Case Solving) you can talk through a module with Nour, an AI voice coach. We collect your email address and a recording of your voice during the call, which is turned into a transcript to run the conversation. You accept a recording notice before every call and you must be 18 or over.</p><ul><li><strong>Why</strong>: to teach you the module and answer your questions. We rely on your consent and on providing the service you chose.</li><li><strong>Not scored</strong>: a coach call is a teaching conversation. Nothing you say is scored and it does not affect your Foundations Score.</li><li><strong>Who processes it</strong>: ElevenLabs runs the voice call, Anthropic provides the AI that generates Nour&rsquo;s replies and Supabase stores the data (in Frankfurt, Germany).</li><li><strong>How long</strong>: the conversation is kept for up to 90 days and then deleted. We keep a record that a call took place, its length and the module, without the content.</li><li><strong>Who sees it</strong>: you, and Mada staff where needed to run and improve the service. We never share it with employers or recruiters.</li></ul>'),
        ('AI-generated reviews', '<p>Your CV review score and findings are generated by an AI model. Mada coaches review a sample of AI-generated reviews to check their quality. If you would like a coach to look at your CV directly, it is reviewed live in a Career &amp; Positioning Strategy session.</p>'),
        ('Payments and deleting your account', f'<p>Payments are processed by Stripe. We do not receive or store your full card number.</p><p>When you delete your Mada account, we cancel any active subscription straight away and delete your account data, apart from records we must keep (for example, payment records for accounting and tax).</p><p>Stripe keeps its own records of your payments, and it may keep your customer record, including your email address and saved card details, as needed for payment processing, tax, and fraud prevention. These are held under Stripe&rsquo;s own privacy policy. If you want your Stripe customer record erased as well, contact <a href="mailto:{E}">{E}</a>.</p>'),
        ('How long we keep it', '<p>We keep booking and payment records for as long as required for tax and accounting purposes. We keep coaching materials and session notes for up to 24 months after your last session so we can pick up where we left off, unless you ask us to delete them sooner.</p>'),
        ('Your rights', f'<p>You can ask us for a copy of the personal information we hold about you, ask us to correct it, ask us to delete it, object to how we use it, or ask us to restrict its use. Write to <a href="mailto:{E}">{E}</a> and we will respond within 30 days. If you are not satisfied with our response, you may complain to the data protection authority where you live.</p>'),
        ('Marketing emails', f'<p>If you tick the box on a sign-up form or on our booking page, we send you occasional emails with advice on consulting recruiting and news about our coaching and Mada AI. We rely on your consent, which you can withdraw at any time with the unsubscribe link in every marketing email, or by writing to <a href="mailto:{E}">{E}</a>. We keep a record of when and how you agreed. If you book or buy from us, we still send you the emails about that booking or purchase, which are not marketing. We never sell your email address.</p>'),
        ('Cookies and analytics', f'<p>This site sets no cookies of its own, but we use Google Analytics to measure how the site is used. It sets cookies in your browser and sends Google information about your visit, including your approximate location based on your IP address. We rely on our legitimate interest in understanding and improving the site, we have not enabled Google&rsquo;s advertising features, and we do not use this data to identify you individually. Our <a href="../cookies/">Cookie Policy</a> sets out exactly what is set and how to opt out.</p>'),
        ('Changes', '<p>If we change this policy we will update the date at the top of this page.</p>'),
    ], 'How Mada Coaching collects, uses and protects your personal information.')

    legal('terms', 'Terms &amp; Conditions', [
        ('Who can use Mada AI', '<p>You must be 18 or over to create a Mada AI account. When you sign up, you confirm that you are 18 or over.</p>'),
        ('These terms', f'<p>These terms apply when you book or receive coaching from Mada Coaching. {ENTITY} By booking a session you agree to them. If you are booking on behalf of someone else, you confirm you have their authority to do so.</p>'),
        ('What we provide', '<p>We provide 1:1 career and interview coaching for consulting: advice, structured preparation, feedback on your materials, mock interviews and guidance through the stages of a job search and the early years of a consulting career. Sessions are delivered remotely by video call unless we agree otherwise. Sessions may be delivered by the founder or by a coach from the Mada bench, matched to you by Mada.</p>'),
        ('Mada AI tools', '<p>Mada AI tools are self-serve products that run on Mada&rsquo;s own tools rather than in a live session. AI-generated feedback can be wrong or incomplete; use it as one input to your own judgement. Specific terms for each tool will be shown before you buy or use it.</p>'),
        ('AI-generated reviews', '<p>AI-generated CV scores and feedback are guidance, not a guarantee of any hiring outcome. Mada coaches review a sample of them for quality.</p>'),
        ('Deleting your account', f'<p>You can delete your account at any time. When you do:</p><ul><li>any active subscription is cancelled immediately, and a running Mada AI pass ends;</li><li>we do not refund amounts you have already paid, including the unused part of a billing period;</li><li>you cannot delete your account while an AI interview call is in progress (up to ' + ('40' if fit_listed() else '20') + ' minutes). Finish or end the call, then try again.</li></ul><p>If you make a one-off purchase and your account is deleted before the credit is applied, contact <a href="mailto:{E}">{E}</a>.</p>'),
        ('What we do not provide', '<p>We are not a recruitment agency and we do not place candidates into jobs. We have no role in any employer&rsquo;s hiring decision, and we cannot and do not guarantee an interview, an offer, a salary level, a promotion or any other outcome. Nothing on this website or in a session should be read as a promise of employment. We do not provide legal, immigration, tax or financial advice, and any commentary on an offer is general information for your own decision-making, not professional advice in those fields.</p>'),
        ('Mada AI passes', f'<p>The {PR.PASSES["academy90"]["name"]} and the {PR.PASSES["pro90"]["name"]} are single payments for {PR.PASSES["pro90"]["days"]} days of access to Mada AI ' + ('case and fit interviews, story coaching with Nour' if fit_listed() and stories_listed() else 'case interviews') + f', Mada Academy and case maths drills. They do not renew. Each includes a set number of AI mock interviews ({PR.PASSES["academy90"]["interviews"]} in the {PR.PASSES["academy90"]["name"]}, {PR.PASSES["pro90"]["interviews"]} in the {PR.PASSES["pro90"]["name"]}) and a separate amount of live voice time with Nour ({PR.hours(PR.PASSES["academy90"]["nour_minutes"])} and {PR.hours(PR.PASSES["pro90"]["nour_minutes"])}), all shown before you buy. The {PR.PASSES["pro90"]["name"]} also adds an improvement plan to each report and a fuller view of your progress; the pricing page lists the differences. A mock interview can be a case or a fit interview. Each scored interview comes with a report at no further cost. An interview counts once you have started it and spoken, including if you leave early; if it does not connect or fails on our side, you get it back. Unused interviews and voice time end with the pass. Up to 3 interviews can be started in 24 hours, and text chat has daily fair-use limits. If you buy another pass before yours ends, your remaining days, interviews and voice time are added to it. A pass is personal and cannot be shared.</p><p>{PR.bundle()["name"]} is the {PR.PASSES["pro90"]["name"]} with {PR.bundle()["coach_sessions"]} one-to-one 60-minute sessions with a Mada coach. You request them from My Mada, and we match you with a coach and agree a time. Sessions can be used for {PR.COACH_SESSION_VALID_DAYS} days from purchase, including after the pass has ended. A session you cancel at least {PR.COACH_CANCEL_NOTICE_HOURS} hours before it starts is returned to you; a later cancellation or a missed session counts as taken. The rescheduling and no-show rules for sessions apply.</p><p><strong>Add-ons.</strong> While a pass is running you can add AI mock interviews, hours of live voice with Nour, or a single expert coaching session. The price and what you receive are shown before you pay. Added interviews and voice time end when the pass they were added to ends, and they never extend it; an expert coaching session can be used for {PR.COACH_SESSION_VALID_DAYS} days from purchase. Nothing you already have is reduced when you buy an add-on or a new pass.</p><p><strong>Prep Passes bought earlier.</strong> The 30-Day Prep Pass, the 90-Day Prep Pass and Prep Pass + Coach are no longer sold. If you bought one, you keep the days, interviews, voice time, coaching sessions and reports it came with, on the terms that applied when you bought it.</p>'),
        ('Booking and payment', '<p>Sessions are paid in advance unless agreed otherwise. Prices are shown in US dollars on the Mada Experts and pricing pages. Sessions booked on our booking page carry a 1% booking fee, shown before you pay. Where a multi-session package is purchased, sessions must be scheduled within 6 months of purchase. Memberships, and Mada AI subscriptions bought before we sold passes, are billed monthly and renew automatically; they can be cancelled before the next billing date. We may change our prices at any time, but never for a session you have already paid for.</p>'),
        ('Rescheduling, cancellation and refunds', '<p>Our <a href="{{refunds}}">Cancellation &amp; Refund Policy</a> forms part of these terms.</p>'),
        ('Your responsibilities', '<p>Coaching works when you take part. You agree to provide accurate information about your experience and situation, to arrive for sessions on time and prepared, and to do the agreed work between sessions. You are responsible for every decision you make about your career, your applications and any offer you accept or decline.</p>'),
        ('Honesty in applications', '<p>We help you present your genuine experience as clearly and compellingly as possible. We will not help you fabricate experience, qualifications, employment dates or results, and we may end an engagement without refund if asked to.</p>'),
        ('Materials and intellectual property', '<p>Frameworks, templates, exercises, tools and written guidance we provide remain ours, and are licensed to you for your own personal use in your own career. Please do not resell, publish or distribute them. Your CV, your documents and your own work remain entirely yours.</p>'),
        ('Confidentiality', '<p>We treat what you share with us as confidential, and we ask the same of you regarding our materials and methods. We may use anonymised, non-identifying observations to improve our coaching and tools. We will only use your name, likeness or story publicly with your written permission.</p>'),
        ('Recording', '<p>Neither party may record a session without the other&rsquo;s prior agreement.</p>'),
        ('Liability', '<p>To the extent permitted by law, our total liability to you in connection with our services is limited to the amount you paid us for the session, package or membership period giving rise to the claim. We are not liable for indirect or consequential losses, including lost earnings or lost opportunities. Nothing in these terms limits liability that cannot lawfully be limited.</p>'),
        ('Ending an engagement', '<p>Either of us may end an engagement at any time. If we end it for a reason other than your breach of these terms, we will refund any sessions you have paid for and not yet taken.</p>'),
        ('Governing law', f'<p>These terms are governed by the laws of the United Arab Emirates as applied in the Emirate of Dubai, and the courts of Dubai have exclusive jurisdiction over any dispute. We would always rather resolve a problem directly first: please write to <a href="mailto:{E}">{E}</a>.</p>'),
        ('Changes', '<p>We may update these terms; the version in force is the one published here on the date you book.</p>'),
    ], 'The terms that apply when you book or receive coaching from Mada Coaching.')

    legal('refunds', 'Cancellation &amp; Refund Policy', [
        ('Why we ask for notice', '<p>We hold a specific slot for you and prepare for your session in advance, so we ask for reasonable notice if your plans change. In return, we keep refunds simple.</p>'),
        ('Rescheduling', '<p>You can reschedule free of charge up to <strong>24 hours</strong> before your session. Inside 24 hours we will always try to accommodate a move where we can, but a session moved at short notice may be treated as used.</p>'),
        ('Cancellation and refunds', '<ul><li><strong>More than 24 hours before the session:</strong> cancel for a full refund, or keep the credit for a later date.</li><li><strong>Less than 24 hours before the session:</strong> the session is charged in full, because the slot can no longer be offered to anyone else.</li><li><strong>No-show:</strong> if you do not attend and do not tell us, the session is charged in full. If something went wrong, write to us; we will listen.</li><li><strong>If we cancel:</strong> you choose a full refund or a rescheduled session at no cost. If we ever cancel at short notice, we will also offer your next session at no charge.</li></ul>'),
        ('Packages and the Full Journey', '<p>Multi-session packages, including the 4-mock package and the Full Journey, can be refunded pro rata at any time: we refund the sessions you have not yet taken, charging the sessions you have taken at the standard single-session rate. Package sessions should be used within 6 months of purchase.</p>'),
        ('Mentorship Membership', '<p>You can cancel your membership at any time before your next billing date, and you will not be charged again. Months already started are not refunded.</p>'),
        ('Earlier subscriptions', '<p>Case Math Mastery and the Practice Pass were monthly subscriptions and are no longer sold: Case Math drills and the Academy are now part of every Mada AI pass. If you still hold one of those subscriptions, you can cancel it at any time before your next billing date and you will not be charged again. Cancel from the billing page linked in My Mada. Months already started are not refunded.</p>'),
        ('Mada AI passes', f'<p>You can have a full refund within <strong>7 days</strong> of buying a pass if you have used no more than one AI interview on it. After that a pass is not refundable. A refunded pass ends straight away. For {PR.bundle()["name"]}, the same rule applies as long as no coach session has been taken. An add-on can be refunded in full within 7 days of buying it if none of it has been used; an expert coaching session can be refunded until it has been scheduled. The same rules apply to Prep Passes bought earlier.</p>'),
        ('CV Review', '<p>Once your recorded review has been delivered, CV Review is not refundable, but if it did not deliver what we said it would, see below.</p>'),
        ('The free intro call', '<p>The introductory call is free and carries no obligation. Cancel or reschedule it whenever you need to.</p>'),
        ('If you are not satisfied', '<p>If a session did not deliver what we said it would, tell us within 7 days and we will either redo it at no cost or refund it. We would rather fix it than keep money we did not earn.</p>'),
        ('How to request a refund', f'<p>Email <a href="mailto:{E}">{E}</a> with your name and your session or purchase date. We will respond within 5 working days, and refunds are returned to the original payment method within 10 working days of approval.</p>'),
        ('Statutory rights', '<p>This policy sits alongside, and does not limit, any rights you have under the consumer law of your country.</p>'),
    ], 'Rescheduling, cancellation and refund terms for Mada Coaching sessions, packages and memberships.')

    legal('cookies', 'Cookie Policy', [
        ('What cookies are', '<p>Cookies are small text files a website stores on your device. They are used to make a site work, to remember your preferences, and in some cases to measure how the site is used.</p>'),
        ('What this site uses', '<p>We keep this deliberately minimal.</p><ul><li><strong>The site itself</strong>: sets no cookies of its own. Our fonts and files are served from this site, not from third parties.</li><li><strong>Analytics</strong>: we use Google Analytics to understand which pages are visited and how people find us. It sets its own cookies in your browser, named <code>_ga</code> and <code>_ga_&hellip;</code>, which last up to two years, and it sends Google information about your visit: the pages you view, the site or search that brought you here, your approximate location based on your IP address, and your device and browser. Google processes this on our behalf. We have not turned on Google&rsquo;s advertising features or cross-site signals, so this is not used to build advertising profiles about you.</li><li><strong>Sign-in security check</strong>: when you sign in or sign up to Mada AI, Cloudflare Turnstile runs a check that the request comes from a person, not a bot. Cloudflare processes your IP address and browser information for this check, and may use a cookie or similar technology to do so. Cloudflare&rsquo;s own notices govern this.</li><li><strong>Scheduling and payment</strong>: when online booking and payment go live, our providers will set their own cookies when you use them. Their cookie notices govern those.</li></ul>'),
        ('What this site does not use', '<p>We do not run advertising or retargeting cookies, we do not embed social media tracking pixels, and we do not build advertising profiles about you.</p>'),
        ('Managing cookies', '<p>You can block or delete cookies in your browser settings at any time, and the site will continue to work. To opt out of Google Analytics specifically, you can install Google&rsquo;s <a href="https://tools.google.com/dlpage/gaoptout" rel="nofollow noopener" target="_blank">opt-out browser add-on</a>, or block analytics cookies in your browser.</p>'),
        ('Questions', f'<p>Write to <a href="mailto:{E}">{E}</a> and we will answer.</p>'),
    ], 'The cookies and similar technologies used on mada-coaching.com.')


# ---------------------------------------------------------------- thank you (Stripe redirect)
def thank_you():
    ctx = Ctx('thank-you')
    u = ctx.url
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Payment received</p>
  <h1>Thank you. You&rsquo;re booked in.</h1>
  <p class="lede">We&rsquo;re matching you with the right coach now. Within one business day, the Mada team will email you with your coach and a link to schedule your session.</p>
  <div class="btn-row"><a class="btn btn-primary" href="{u('resources')}">Read the guides while you wait <span class="arrow" aria-hidden="true">&rarr;</span></a><a class="btn btn-ghost" href="{u('')}">Back to the homepage</a></div>
  <p class="muted small" style="margin-top:28px">Nothing in your inbox after a business day? Check your spam folder, then write to <a href="mailto:{C.EMAIL}">{C.EMAIL}</a>.</p>
</div></header>'''
    page('thank-you', 'Thank you', 'Thank you for booking with Mada Coaching.', body, ctx, noindex=True)


# ---------------------------------------------------------------- 404
def not_found():
    import os
    from build import ROOT
    ctx = Ctx('')
    ctx.rel = '/'
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">404</p>
  <h1>This page is beyond the horizon</h1>
  <p class="lede">The page you&rsquo;re looking for doesn&rsquo;t exist or has moved.</p>
  <div class="btn-row"><a class="btn btn-primary" href="/">Go to the homepage</a><a class="btn btn-ghost" href="/expert/">See Mada Experts</a></div>
</div></header>'''
    page('', 'Page not found | Mada Coaching', 'Page not found.', body, ctx)
    # page() wrote to ROOT/index.html; move it to 404.html and rebuild home after
    os.replace(os.path.join(ROOT, 'index.html'), os.path.join(ROOT, '404.html'))


def build_all():
    not_found()
    home(); how_it_works(); services(); academy(); ai(); pricing(); ai_case_practice(); ai_start(); ai_stories(); ai_fit_interview(); ai_report(); ai_reports(); ai_account(); ai_admin(); ai_maths(); ai_learn(); ai_readiness(); coaches(); about(); resources(); book(); legal_pages(); thank_you()
    root_files()
    return ['', 'how-it-works', 'expert', 'academy', 'ai', 'pricing', 'ai/case-practice', 'ai/case-practice/start', 'ai/stories', 'ai/fit-interview', 'ai/report', 'ai/reports', 'ai/account', 'ai/readiness', 'coaches', 'about', 'resources', 'book',
            'privacy', 'terms', 'refunds', 'cookies', 'thank-you', '404']


def root_files():
    import os
    from build import ROOT
    # Every public page, with the date its content last actually changed. Keep these honest: a sitemap that claims
    # everything changed today is ignored. Update a page's date when you change what it says.
    pages_ = [('', '2026-12-05'), ('how-it-works/', '2026-12-05'), ('expert/', '2026-12-05'),
              ('academy/', '2026-12-17'), ('ai/', '2026-12-17'), ('pricing/', '2026-12-17'), ('coaches/', '2026-12-05'),
              ('about/', '2026-12-05'), ('resources/', '2026-11-25'), ('book/', '2026-12-05'),
              ('privacy/', '2026-11-25'), ('terms/', '2026-12-17'), ('refunds/', '2026-12-17'),
              ('cookies/', '2026-11-25')]
    urls = ''.join(f'  <url><loc>https://{C.DOMAIN}/{p}</loc><lastmod>{d}</lastmod></url>\n' for p, d in pages_)
    files = {
        'CNAME': C.DOMAIN + '\n',
        'robots.txt': f'User-agent: *\nAllow: /\n\nSitemap: https://{C.DOMAIN}/sitemap.xml\n',
        'sitemap.xml': f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n',
        'site.webmanifest': '{"name":"Mada Coaching","short_name":"Mada","icons":[{"src":"/icon-192.png","sizes":"192x192","type":"image/png"},{"src":"/icon-512.png","sizes":"512x512","type":"image/png"}],"theme_color":"#0F1F4B","background_color":"#FFFFFF","display":"browser"}\n',
    }
    for name, content in files.items():
        with open(os.path.join(ROOT, name), 'w', encoding='utf-8') as f:
            f.write(content)
    # Retired addresses keep working: a real 301 on Cloudflare Pages (_redirects) and, as a fallback on any other host,
    # a small page that forwards and keeps the #section in the link. Both are needed: GitHub Pages ignores _redirects.
    moved = {
        'services': ('/expert/', 'Mada Experts'),
        'cv-review': ('/expert/#career-strategy', 'Career &amp; Positioning Strategy'),
    }
    with open(os.path.join(ROOT, '_redirects'), 'w', encoding='utf-8') as f:
        f.write(''.join(f'/{old} {dest} 301\n/{old}/ {dest} 301\n' for old, (dest, _) in moved.items()))
    for old, (dest, label) in moved.items():
        os.makedirs(os.path.join(ROOT, old), exist_ok=True)
        base, _, frag = dest.partition('#')
        # a canonical URL never carries a fragment, so it points at the page the visitor lands on
        hash_js = f"'#{frag}'" if frag else 'location.hash'
        with open(os.path.join(ROOT, old, 'index.html'), 'w', encoding='utf-8') as f:
            f.write(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{label} | Mada Coaching</title>
<meta name="robots" content="noindex"><link rel="canonical" href="https://{C.DOMAIN}{base}">
<meta http-equiv="refresh" content="0; url={dest}">
<script>location.replace('{base}' + location.search + {hash_js})</script></head>
<body><p>This page has moved to <a href="{dest}">{label}</a>.</p></body></html>
''')
