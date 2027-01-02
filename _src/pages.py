"""Page content. Each function builds one page."""
import re
import json
import html as _html
from build import (ICONS, Ctx, page, icon, faq, cta_band, intro_btn, book_href, waitlist_href, mailto, C)
import seo as SEO
import pricing as PR
from data import (CASES_ADVERTISED, STAGES, FULL_JOURNEY, PACKAGE_VALID, AI_TOOLS, HANI, COACHES, TESTIMONIALS, SEGMENTS, PRINCIPLES, faq_full)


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


def coaches_section(ctx, cls=''):
    """A few coaches and the way to all of them: the same block on the home page and on Mada Experts."""
    return f'''<section id="meet-the-coaches"{f' class="{cls}"' if cls else ''}><div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow">The people behind it</p>
      <h2>Coaches who have been hired, and have done the hiring</h2>
      <p class="lede">Consultants from the firms you are applying to, who have sat on the interviewer&rsquo;s side of the table.</p>
    </div>
    <div class="grid g3">{coach_cards(ctx, HOME_COACHES)}{more_coaches_card(ctx, len(COACHES) - len(HOME_COACHES))}</div>
</div></section>'''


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
    """Primary landing-page CTA: start the free first AI interview (funnel entry). Falls back to plain wording when the free interview is off."""
    text = 'Test your skills with a free AI interview' if C.FREE_FIRST_LIVE else 'Practise with Mada AI Interviews'
    return f'<a class="btn btn-primary" href="{ctx.url("ai/case-practice/start")}">{text} <span class="arrow" aria-hidden="true">&rarr;</span></a>'


def callout(ic, title, text, action, cls=''):
    """A guidance card with an icon, one sentence and one action. Used wherever a page points to a next step."""
    return f'''<div class="callout reveal{' ' + cls if cls else ''}">{icon(ic)}<div class="callout-body"><h3>{title}</h3><p>{text}</p></div><div class="callout-act">{action}</div></div>'''


def learn_footer(u):
    """The two cards under a learning tool: a coach, and the learner's account."""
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
  <p class="eyebrow">Mada Academy &middot; Mada AI Interviews &middot; Mada Experts</p>
  <h1 class="h1-home">Prepare for consulting interviews, in the Middle East and beyond.</h1>
  <p class="lede">Learn to solve cases, practise out loud and get coached by consultants who have run the interviews. Built in the UAE around Middle East recruiting, open to candidates anywhere.</p>
  <div class="btn-row"><a class="btn btn-primary" href="#free" data-lp="get_started">Get started for free</a><a class="btn btn-ghost" href="#pillars">Explore Mada</a>{intro_btn(ctx, 'btn-text')}</div>
</div></header>'''

    coaches = coaches_section(ctx)

    stories = f'''<section><div class="wrap">
    <div class="section-head reveal"><p class="eyebrow">In their words</p><h2>Real people. Real progress.</h2>
      <p class="lede">Feedback from consulting candidates, and the coaches who worked with them.</p></div>
    <div class="lp-persons fb-grid">{feedback_cards()}</div>
</div></section>'''

    journey = f'''<section><div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow">Where you are in your career</p>
      <h2>From your first application to your next career move</h2>
      <p class="lede">Four stages, and all three products support you across them.</p>
    </div>
    {journey_block(ctx)}
    <p class="lp-foot reveal">Each stage links to the Mada Experts services built for it. Learning and practice run alongside all four.</p>
</div></section>'''

    close = f'''<section class="tight"><div class="wrap">
  <div class="cta-band reveal">
    <h2>Your consulting journey starts here.</h2>
    <p>Learn at your own pace, practise with confidence, and get expert guidance whenever you need it.</p>
    <div class="btn-row"><a class="btn btn-light" href="#free" data-lp="get_started_end">Get started for free {arrow}</a>{intro_btn(ctx, 'btn-ghost', 'Book a free intro call')}</div>
    <span class="sun" aria-hidden="true"></span>
  </div>
</div></section>'''

    body = (hero + H.credibility(icon) + H.free_start(u, icon, C.BOOKING['intro']) + H.pillars(u, icon, arrow) + H.cycle(u, icon, arrow) + H.in_action(ctx, icon)
            + journey + H.start_picker(u, arrow) + coaches + stories + close)
    page('', 'Consulting interview prep, Middle East and beyond | Mada',
         'Consulting interview preparation built around Middle East recruiting: a case course, AI interviews with scored '
         'reports, and coaching from consultants.',
         body, ctx, extra_js=('js/home.js',), ld=SEO.home())


def how_it_works():
    """How the three products work together, then how working with a coach works. The four coaching steps in detail are on the Experts page."""
    import academy_data as A
    ctx = Ctx('how-it-works')
    u = ctx.url
    es, co = PR.PASSES['essential90'], PR.PASSES['complete90']
    # (stage, what it is, what you do, where it happens, link)
    loop = (
        ('search', 'Assess', 'Find your starting point', 'The readiness check asks about your applications, cases and fit, and says what to work on first. It is free and needs no account.', 'Readiness Assessment', 'ai/readiness', 'Take the check'),
        ('book', 'Learn', 'Study what you are missing', f'{A.MODULES} modules with lessons, videos, marked exercises and case maths. Nour, the AI tutor, answers by voice or in writing.', 'Mada Academy', 'academy', 'See the curriculum'),
        ('mic', 'Practise', 'Do it under pressure', 'A case or fit interview out loud, with an AI interviewer who holds back data and pushes on your answers.', 'Mada AI Interviews', 'ai', 'See the interviews'),
        ('chart', 'Review', 'Read what happened', 'A scored report with your own words as evidence, what was missing and a stronger answer. It names the lessons that cover the gap.', 'Your report', 'see-mada/sample-report', 'Read a sample report'),
        ('refresh', 'Improve', 'Fix one thing, then go again', 'Open the lesson, redo the exercise, take another case. Your scores are kept, so you can see whether it moved.', 'My Mada', 'ai/account', 'Open My Mada'),
    )
    loop_html = ''.join(f'''<li class="hw-step">{icon(ic)}<div><p class="sm-k">{i + 1} &middot; {verb}</p><h3>{t}</h3><p>{d}</p>{text_link(f"{cta}", u(link), "loop_" + verb.lower())}</div></li>'''
                        for i, (ic, verb, t, d, _where, link, cta) in enumerate(loop))
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">How it works</p>
  <h1>Assess, learn, practise, review, improve. Repeat.</h1>
  <p class="lede">Mada Academy teaches you, Mada AI Interviews tests you, and a Mada expert steps in when you want a person. Use one, or all three.</p>
  <div class="btn-row"><a class="btn btn-primary" href="{u('')}#free" data-lp="get_started">Get started for free</a>{intro_btn(ctx, 'btn-ghost')}</div>
</div></header>

<section>
  <div class="wrap">
    <div class="section-head reveal"><h2>One loop, five steps</h2><p class="lede">You can join it anywhere. If you are not sure where, start with the readiness check.</p></div>
    <ol class="hw-loop">{loop_html}</ol>
    <div class="hw-expert">{icon('people')}<div><h3>A Mada expert, at any point</h3><p>Book one when your CV needs a second pair of eyes, when a report keeps saying the same thing, before a real interview, or when an offer arrives.</p></div><a class="btn btn-ghost" href="{u('expert')}" data-lp="experts">See Mada Experts</a></div>
  </div>
</section>

<section class="bg-mist">
  <div class="wrap">
    <div class="section-head reveal"><h2>What each part is for</h2></div>
    {_cmp_table(['', 'Mada Academy', 'Mada AI Interviews', 'Mada Experts'],
                [['Use it to', 'Learn how cases are solved', 'Practise cases and fit out loud', 'Get a consultant&rsquo;s view of your situation'],
                 ['You work with', 'Lessons, videos, exercises and Nour', 'Six AI interviewers for cases, Alex for fit, and Nour for your stories', 'A coach matched to you by the Mada team'],
                 ['You come away with', 'The method, and your progress by module', 'A scored report after each interview', 'Direct feedback and your next steps'],
                 ['How you pay', f'${PR.PASSES["academy90"]["price"]} for 90 days, or in any pass', f'In every pass, from ${es["price"]} for 90 days', f'From $100 a session, or two sessions in the {co["name"]}']],
                'What each part is for', -1)}
    <p class="lp-foot"><a href="{u('pricing')}" data-lp="pricing">Compare the passes side by side</a></p>
  </div>
</section>

<section>
  <div class="wrap">
    {matching()}
    <div class="section-head reveal" style="margin-top:72px"><h2>Where coaching helps, step by step</h2><p class="lede">From your first application to your career once you are in. Each step has its own sessions.</p></div>
    {journey_block(ctx)}
  </div>
</section>
{cta_band(ctx)}
'''
    page('how-it-works', 'How it works: learn, practise, get coached',
         'How Mada works: check your readiness, learn in Mada Academy, practise with AI interviews, review your report and bring in an expert when you want one.',
         body, ctx)


# ---------------------------------------------------------------- services
def book_btn(key, label, text, cls='btn-light', track='book'):
    href = book_href(key, label)
    ext = ' target="_blank" rel="noopener"' if href.startswith('http') else ''
    size = '' if cls == 'btn-primary' and key == 'full-journey' else ' btn-sm'
    return (f'<a class="btn {cls}{size}" href="{href}"{ext} data-lp="{track}" data-lp-value="{key}">'
            f'{text}</a>')


def ex_price(amount, per='', pays='One payment', cls='ex-price'):
    """A Mada Experts price, always with how often it is paid. The 1% booking fee is in the terms and on the booking page, not beside every price (Hani, 31 Dec 2026)."""
    return (f'<div class="{cls}"><p class="ex-amt">{amount}{f"<small>{per}</small>" if per else ""}</p>'
            f'<p class="ex-pays">{pays}</p></div>')


def ex_row(svc, stage, first):
    """One service in the list: what it is and who it is for, what is included, then price and booking. Nothing has to be opened or swiped."""
    name = plain(svc['name'])
    jump = f'<span class="svc-anchor" id="{stage["id"]}" aria-hidden="true"></span>' if first else ''
    inc = ''.join(f'<li>{x}</li>' for x in svc['includes'])
    pkg = ''
    if svc.get('package'):
        k, pname, pprice = svc['package']
        pkg = (f'<div class="ex-pkg"><div><h4>{pname}</h4><p>Four 60-minute sessions with feedback, and check-ins in between. {PACKAGE_VALID} of purchase.</p></div>'
               f'{ex_price(pprice)}{book_btn(k, pname, "Book Package", "btn-ghost", "book_package")}</div>')
    return f'''<article class="ex-row" id="{svc['key']}">{jump}
  <div class="ex-what"><h3>{svc['name']}</h3><p class="ex-len">{svc['length']}, one to one, online</p><p class="ex-out">{svc['outcome']}</p><p class="ex-for"><b>For</b> {svc['best'][0].lower() + svc['best'][1:]}</p></div>
  <ul class="ex-inc">{inc}</ul>
  <div class="ex-buy">{ex_price(svc['expert'], svc.get('per', ''), svc['pays'])}{book_btn(svc['key'], name, svc['cta'], 'btn-primary')}</div>
  {pkg}
</article>'''


def expert_list(ctx):
    """Every one-to-one service under its step, then the package that covers them all. The steps at the top are links, so they work without a script."""
    jump = ''.join(f'<a href="#{st["id"]}" data-lp="step_{st["id"]}"><span>{st["num"]}</span>{st["name"]}</a>' for st in STAGES)
    groups = ''.join(
        f'<section class="ex-stage" aria-labelledby="ex-{st["id"]}"><header><span class="px-n">{st["num"]}</span><div><h2 id="ex-{st["id"]}">{st["name"]}</h2><p>{STAGE_LINE[st["id"]]}</p></div></header>'
        f'{"".join(ex_row(x, st, i == 0) for i, x in enumerate(st["services"]))}</section>' for st in STAGES)
    return f'<nav class="ex-jump" aria-label="Jump to a step">{jump}<a href="#full-journey" data-lp="step_full_journey">The Full Journey</a></nav>{groups}'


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


def two_ways(ctx, lowest):
    """The two ways to work with a coach, side by side, so a single session is never mistaken for the monthly membership."""
    return f'''<div class="ex-two">
      <div><p class="sm-k">A single session</p><p class="ex-two-p">From {lowest["expert"]}, paid once</p><p>For one job: your positioning, your networking, an interview or your next move. 60 minutes, and nothing renews. Interview sessions also come as a package of four.</p></div>
      <div><p class="sm-k">Career Mentorship</p><p class="ex-two-p">{price_of("membership")}, until you cancel</p><p>For people already working in consulting. One 60-minute session each month with a mentor, on staffing, reviews and promotion. It is not interview preparation.</p></div>
    </div>'''


def matching():
    """How a candidate gets their coach. Facts only: the team makes every match by hand."""
    rows = (('You tell us', 'Your target firms and office, your level, and the step you are at. It takes a few lines in your booking, or the free intro call.'),
            ('We choose', 'A person on the Mada team makes each match by hand. Every coach has been vetted before joining.'),
            ('You meet', 'Your session is one to one and online. If you have a preference for a coach, say so and we will take it into account.'))
    return ('<div class="section-head reveal" id="matching"><h2>How we match you with a coach</h2></div><div class="grid g3">'
            + ''.join(f'<div class="card reveal"><span class="tag">{i + 1}</span><h3>{a}</h3><p>{b}</p></div>' for i, (a, b) in enumerate(rows)) + '</div>')


def services():
    ctx = Ctx('expert')
    u = ctx.url
    fj = FULL_JOURNEY
    fj_inc = ''.join(f'<li>{x}</li>' for x in fj['includes'])
    lowest = min((x for st in STAGES for x in st['services'] if not x.get('per')), key=lambda x: int(x['expert'].lstrip('$')))
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada Experts</p>
  <h1>Expert guidance. At every stage of your career.</h1>
  <p class="lede">One-to-one sessions with experienced consultants and interviewers, from your first application to your career once you are in.</p>
  <div class="btn-row" data-hero-cta><a class="btn btn-primary" href="#services" data-lp="explore_sessions">Explore &amp; Book Sessions</a>{intro_btn(ctx, 'btn-ghost', 'Book a Free Intro Call')}</div>
</div></header>

<section id="services" class="ex-sec bg-mist" data-buy-zone data-pricing-section="mada_experts">
  <div class="wrap"><span id="coaching" class="svc-anchor" aria-hidden="true"></span>
    <p class="ex-how">Choose a session, pick a time and pay by card on the booking page. Prices are in US dollars. You can move or cancel up to 24 hours before.</p>
    {two_ways(ctx, lowest)}
    {expert_list(ctx)}
  </div>
</section>

<section id="full-journey" class="tight" data-buy-zone>
  <div class="wrap">
    <div class="featured fj">
      <div>
        <p class="eyebrow">The Full Journey</p>
        <h2>From your first application to your first day and beyond.</h2>
        <p class="fj-lede">Positioning, applications, networking, interviews and your offer, with the same coach throughout. For candidates who want the whole process handled as one engagement.</p>
        <ul class="checks">{fj_inc}</ul>
      </div>
      <div class="fj-buy">
        <p class="fj-amt">{fj['expert']}</p>
        <p class="fj-k">One payment. {PACKAGE_VALID} of purchase.</p>
        {book_btn(fj['key'], 'The Full Journey', 'Book Package', 'btn-primary')}
      </div>
    </div>
  </div>
</section>

{coaches_section(ctx, 'bg-mist')}

<section class="tight">
  <div class="wrap">
    {matching()}
    <div class="xsell reveal" style="margin-top:40px">
      <div><h2>Keep improving between sessions</h2>
        <p class="muted">The Complete Pass brings Mada Academy, Mada AI Interviews and two expert sessions together for ${PR.complete()["price"]}.</p></div>
      <a class="btn btn-ghost" href="{u('pricing#bundles')}" data-lp="see_bundle">See the Complete Pass</a>
    </div>
    <p class="muted small" style="margin-top:28px">See <a href="{u('terms')}">terms</a> and <a href="{u('refunds')}">cancellations and refunds</a>.</p>
  </div>
</section>
{recap('Ready to work with a coach?', f'Single sessions from {lowest["expert"]}, paid once. Career Mentorship is {price_of("membership")}. The Full Journey is {fj["expert"]}.', '<a class="btn btn-light" href="#services" data-lp="explore_sessions_end">Explore &amp; Book Sessions</a>' + intro_btn(ctx, 'btn-ghost', 'Book a Free Intro Call'))}
{buy_bar('Expert sessions', f'From {lowest["expert"]}, one to one', '#services', 'Book a Session')}
'''
    page('expert', 'Mada Experts: consulting career coaching',
         'One-to-one coaching from experienced consultants: positioning and CV, applications, '
         f'interview and offer prep, and mentorship. Sessions from {lowest["expert"]}.',
         body, ctx, extra_js=('js/ai-landing.js', 'js/buy-bar.js'), ld=SEO.experts(expert_offers()))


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


def recap(title, text, actions):
    """The last thing on a product page: what it costs, said once more, and the way to buy it."""
    return f'''
<section class="tight" data-buy-zone><div class="wrap">
  <div class="cta-band recap"><h2>{title}</h2><p>{text}</p><div class="btn-row">{actions}</div><span class="sun" aria-hidden="true"></span></div>
</div></section>'''


def buy_bar(name, text, href, label, plan=''):
    """Phones only: a slim bar with the price and one button, shown once the hero's own button has scrolled away and hidden wherever a
    price is already on screen (assets/js/buy-bar.js). Hidden, not just off screen, so it is never tabbed into or read out by surprise."""
    d = f' data-lp="bar_{plan}"' if plan else ' data-lp="bar_options"'
    return (f'<div class="buy-bar" data-buy-bar hidden><p><b>{name}</b><span>{text}</span></p>'
            f'<a class="btn btn-primary btn-sm" href="{href}"{d}>{label}</a></div>')


def checkout_url(ctx, pid):
    return f'{ctx.url("ai/case-practice/start")}?plan={pid}'


def facts(pid):
    """What a pass holds, in a few words each. Left-out items are named too, so the options can be compared without opening anything."""
    col = PR.COMPARE_COLS.index(pid) + 1
    return ''.join(f'<div{"" if r[col] else " class=off"}><dt>{r[0]}</dt><dd>{r[col] or "Not included"}</dd></div>' for r in PR.FACTS)


def offers(ctx, ids, lead=''):
    """The compact purchase section under a product page's hero: every option with its price, what it holds, how long it lasts and how it is paid.
    lead: the id drawn wide, with its inclusions as a list (the Academy on its own page); the rest sit beside it as alternatives."""
    out = ''
    for p in (PR.PASSES[k] for k in ids):
        pid, sold = p['id'], PR.on_sale(p)
        best = pid == lead if lead else bool(p.get('recommended'))
        badge = '' if lead and sold else '<span class="badge">Recommended</span>' if best else '' if sold else '<span class="badge badge-soon">Coming soon</span>'
        what = _checks([a if not b else f'<b>{a}</b>, {b}' for a, b in PLAN_ROWS[pid]]) if pid == lead else f'<dl class="of-facts">{facts(pid)}</dl>'
        out += (f'<article class="card of{" of-lead" if pid == lead else ""}{" plan-best" if best else "" if sold else " plan-soon"}" data-plan="{pid}">{badge}'
                f'<h3>{p["name"]}</h3><p class="of-blurb">{p["blurb"]}</p>'
                f'<p class="plan-price">${p["price"]}</p><p class="plan-note">One payment &middot; {p["days"]} days &middot; no renewal</p>'
                f'{what}{_buy(ctx, p, "btn-primary" if best else "btn-ghost") if sold else _notify(p)}</article>')
    return f'<div class="ofs{" ofs-lead" if lead else ""}" data-pricing-cards>{out}</div>{waitlist_cfg(ids)}'


def waitlist_cfg(ids):
    soon = any(not PR.on_sale(PR.PASSES[k]) for k in ids)
    return f'<div id="waitlist-cfg" data-api="{C.SUPABASE_URL}" data-key="{C.SUPABASE_PUBLISHABLE_KEY or ""}" hidden></div>' if soon else ''


def offer_section(ctx, ids, heading, lede, lead='', foot=''):
    return f'''<section class="of-sec bg-mist" id="pricing" data-buy-zone data-pricing-section="{ids[0]}"><div class="wrap">
  <div class="section-head"><h2>{heading}</h2><p class="lede">{lede}</p></div>
  {offers(ctx, ids, lead)}
  <p class="of-foot">{foot}<a href="{ctx.url('pricing#compare-all')}" data-lp="compare_plans">Compare everything side by side</a></p>
</div></section>'''


def free_note(ctx, free, paid, pid):
    """Under the hero of a page people use signed in (interviews, stories, maths): what is free, and what opens the rest.
    Hidden for anyone already signed in on this browser, who sees their own allowance instead (assets/js/buy-bar.js)."""
    p = PR.PASSES[pid]
    return (f'<aside class="free-note" data-signed-out><p><b>Free</b> {free}</p><p><b>After that</b> {paid} '
            f'<a href="{checkout_url(ctx, pid)}" data-lp="note_{pid}">{p["cta"]}, ${p["price"]}</a> or <a href="{ctx.url("pricing")}" data-lp="note_all">see all options</a>.</p></aside>')


PLAN_ROWS = {
    'essential90': [('Full Mada Academy', 'every lesson, video and exercise, with case maths drills'),
                    ('15 AI mock interviews', 'case or fit, each with a scored report'),
                    ('Craft Your Stories', 'fit answers from your own experience'),
                    ('2 hours live voice with Nour', 'your AI tutor and story coach'),
                    ('Score history', 'how each interview compares with the last')],
    'pro90': [('Everything in Essential', 'with more practice and deeper feedback'),
              ('40 AI mock interviews in total', 'each with a detailed report'),
              ('Improvement plan and progress by skill', 'your priorities in order, with an exercise for each'),
              *([('4 hours live voice with Nour in total', 'your AI tutor and story coach')] if PR.PRO_ON_SALE else
                [('Interview review, moment by moment', 'what went well, what cost you, and a stronger answer'),
                 ('Retry your weak moments', 'and see how you compare with other candidates')])],
    'complete90': [('Everything in Essential', 'with 40 AI interviews and 4 hours with Nour in total'),
                   ('An improvement plan in every report', 'your priorities in order, with an exercise for each'),
                   ('Progress by skill', 'from your first interview to your latest'),
                   ('2 one-to-one expert sessions', '60 minutes each, with a consultant matched to you'),
                   (f'{PR.COACH_SESSION_VALID_DAYS} days to use your sessions', 'even after your pass has ended')],
    'academy90': [('Every lesson, video and exercise', 'marked, with feedback on written answers'),
                  ('Case maths drills', 'three levels, with worked solutions'),
                  ('1 hour live voice with Nour', 'and written chat in every lesson'),
                  ('Your learning progress', 'module by module')],
}


def _buy(ctx, p, cls):
    return (f'<a class="btn {cls}" href="{ctx.url("ai/case-practice/start")}?plan={p["id"]}" data-lp="plan_{p["id"]}" data-plan-cta="{p["id"]}">{p["cta"]}</a>')


def _notify(p):
    """A pass that is coming soon has no buy button: leaving an email is the only thing to press (assets/js/waitlist.js)."""
    return (f'<a class="btn btn-ghost" data-waitlist="pro-pass" data-tool-name="{p["name"]}" href="{waitlist_href(p["name"])}" data-lp="notify_{p["id"]}">Tell me when it opens</a>')


def _left(pid):
    x = PR.NOT_INCLUDED[pid]
    return f'<p class="plan-left"><b>Not included</b> {x}</p>' if x else '<p class="plan-left"><b>Everything above, together</b> The Academy, AI interviews and expert sessions in one pass.</p>'


def plan_cards(ctx, ids=PR.BUNDLES):
    """Cards side by side: the three passes on /pricing/ and /ai/, or the Academy next to the passes that include it."""
    cards = ''
    for p in (PR.PASSES[k] for k in ids):
        best = bool(p.get('recommended'))
        sold = PR.on_sale(p)
        badge = '<span class="badge">Recommended</span>' if best else '' if sold else '<span class="badge badge-soon">Coming soon</span>'
        apart = PR.apart(p['id'])
        # Says what it is compared with, so the saving can be checked against the prices on this page and in My Mada.
        pro, one = PR.PASSES['pro90'], PR.ADDONS['coach_session']
        save = (f'<p class="plan-save">The {pro["name"]} (${pro["price"]}) plus {p["coach_sessions"]} added expert sessions (${one["price"]} each) is ${apart}. Complete saves you ${apart - p["price"]}.</p>'
                if apart else '<p class="plan-save"></p>')
        parts = p.get('made_of', 'On its own').split(' + ')
        rows = ''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in PLAN_ROWS[p['id']])
        cards += (f'<article class="card plan{" plan-best" if best else "" if sold else " plan-soon"}" data-plan="{p["id"]}">{badge}'
                  f'<h3>{p["name"]}</h3><p class="plan-blurb">{p["blurb"]}</p>'
                  f'<ul class="plan-parts" aria-label="Combines">{"".join(f"<li>{x}</li>" for x in parts)}</ul>'
                  f'<div class="plan-cost"><p class="plan-price">${p["price"]}</p><p class="plan-note">One payment &middot; {p["days"]} days &middot; does not renew</p>{save}</div>'
                  f'<ul class="plan-rows">{rows}</ul>{_left(p["id"])}'
                  f'{_buy(ctx, p, "btn-primary" if best else "btn-ghost") if sold else _notify(p)}</article>')
    return f'<div class="plans plans-three" data-pricing-cards>{cards}</div>{waitlist_cfg(ids)}'


def solo_card(ctx, pid, more):
    """One product on its own, kept to a single row so it never competes with the bundles. more: a line that leads to the bundle."""
    p = PR.PASSES[pid]
    rows = ''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in PLAN_ROWS[pid])
    return f'''<article class="solo" data-plan="{pid}">
  <ul class="solo-rows">{rows}</ul>
  <div class="solo-buy"><p class="plan-price">${p["price"]}</p><p class="plan-note">One payment &middot; {p["days"]} days &middot; does not renew</p>{_buy(ctx, p, "btn-ghost")}</div>
  <p class="solo-more"><b>Not included</b> {PR.NOT_INCLUDED[pid]} {more}</p>
</article>'''


LOOP = (('Learn', 'Study a topic in Mada Academy.'), ('Practise', 'Take a case on it in Mada AI Interviews.'),
        ('Find the gap', 'Your report shows what cost you marks.'), ('Fix it', 'It names the lessons to revisit. Then take another case.'))


def loop_strip():
    """Why the two products are worth more together, on the pricing page only. The homepage tells the same story in its own section."""
    steps = ''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in LOOP)
    return f'<div class="loop"><p class="loop-h">Why the two work better together</p><ol>{steps}</ol></div>'


def plan_compare():
    """All four side by side, always open and in groups. Reads PR.COMPARE. On a phone each line becomes its own small row under the four names,
    which stay in view, so nothing scrolls sideways."""
    cols = PR.COMPARE_COLS

    def cell(v, pid):
        if v is True:
            v = '<span class="pc-yes"><span class="sr-only">Included</span></span>'
        elif v is False:
            v = '<span class="pc-no"><span class="sr-only">Not included</span></span>'
        elif v == PR.SOON:
            v = '<span class="pc-soon">Soon</span>'
        return f'<td{" class=pc-best" if PR.PASSES[pid].get("recommended") else ""}>{v}</td>'
    head = ''.join(f'<th scope="col"{" class=pc-best" if PR.PASSES[k].get("recommended") else ""}>{PR.PASSES[k]["short"]}<small>{"$" + str(PR.PASSES[k]["price"]) if PR.on_sale(PR.PASSES[k]) else "Coming soon"}</small></th>' for k in cols)
    body = ''.join(
        f'<tbody><tr class="pc-group"><th scope="rowgroup" colspan="{len(cols) + 1}">{group}</th></tr>'
        + ''.join(f'<tr><th scope="row">{r[0]}</th>{"".join(cell(v, k) for v, k in zip(r[1:], cols))}</tr>' for r in rows) + '</tbody>'
        for group, rows in PR.COMPARE)
    soon = '' if PR.PRO_ON_SALE else '<p class="muted small">&ldquo;Soon&rdquo; means we are still building it. Choose on what is there today.</p>'
    return (f'<div class="pc-wrap" id="compare-all"><h3 class="pc-h">Compare everything side by side</h3>'
            f'<table class="pc"><thead><tr><th scope="col"><span class="sr-only">What is included</span></th>{head}</tr></thead>{body}</table>{soon}</div>')


def free_start_banner(ctx):
    """The free start is an invitation under the paid cards, not another card."""
    start = ctx.url('ai/case-practice/start')
    f = PR.FREE
    return (f'<aside class="free-start" aria-label="Try Mada for free"><div><p class="free-start-h">Want to try it first?</p>'
            f'<p class="free-start-t">One short AI case interview with a report, your first {f["academy_lessons"]} Academy lessons and your first story. No card needed. '
            f'Not sure what you need? <a href="{ctx.url("ai/readiness")}" data-lp="readiness">Take the free readiness check</a>. It ends with a suggestion.</p></div>'
            f'<a class="btn btn-ghost" href="{start}" data-lp="plan_free">Try Mada for free</a></aside>')


def _expert_item(svc):
    """One Mada Experts service on the pricing page: what, how long, how much, how it is paid, book. The full list is on the Mada Experts page."""
    name = plain(svc['name'])
    inc = ''.join(f'<li>{x}</li>' for x in svc['includes'][1:4])
    inc = f'<ul class="px-list">{inc}</ul>' if inc else f'<p class="px-line">{svc["outcome"]}</p>'
    pkg = ''
    if svc.get('package'):
        k, pname, pprice = svc['package']
        pkg = (f'<div class="px-pkg"><span>{pname}<small>{PACKAGE_VALID}</small></span><p class="px-price">{pprice}</p>'
               f'{book_btn(k, pname, "Book Package", "btn-ghost", "book_package")}</div>')
    return (f'<div class="px-item"><div class="px-top"><h4>{svc["name"]}</h4><p class="px-price">{svc["expert"]}{svc.get("per", "")}</p></div>'
            f'<p class="px-fmt">{svc["length"]}, one to one &middot; {svc["pays"]}</p>{inc}'
            f'{book_btn(svc["key"], name, svc["cta"], "btn-ghost")}{pkg}</div>')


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
    <div class="px-journey-buy"><p class="plan-price">{fj["expert"]}</p><p class="bundle-note">One payment. {PACKAGE_VALID}.</p>{book_btn(fj["key"], "The Full Journey", "Book Package", "btn-primary")}</div>
  </article>
  <p class="px-how"><b>How booking works.</b> Choose a time, pay by card on the booking page, and we match you with a coach for your firms and level. You can move or cancel up to 24 hours before. <a href="{ctx.url("expert")}">See what each service covers</a>.</p>'''


def _pass_faq(ctx, extra=()):
    ac, es, pr, co = (PR.PASSES[k] for k in PR.COMPARE_COLS)
    add, pro = PR.ADDONS, PR.on_sale(pr)
    qs = [
        ('Which one should I choose?', f'{ac["name"]} (${ac["price"]}) if you only want to learn: lessons, videos, exercises, case maths and Nour as your tutor. The {es["name"]} (${es["price"]}) if you also want to practise: it adds {es["interviews"]} AI interviews with scored reports, and your stories, with Nour as your story coach. ' + (f'The {pr["name"]} (${pr["price"]}) if you want {pr["interviews"]} interviews, and reports with an improvement plan and your progress by skill. The {co["name"]} (${co["price"]}) if you want all of that and {co["coach_sessions"]} sessions with an expert.' if pro else f'The {co["name"]} (${co["price"]}) if you want {co["interviews"]} interviews, detailed reports and {co["coach_sessions"]} sessions with an expert.')),
        ('Can I buy Mada AI Interviews on its own?', f'No. It comes in every pass, together with the Academy, because your reports point you to the lessons that fix what cost you marks. The {es["name"]} is the smallest one. Your first interview is free: one short case with Tatiana, with a report.'),
        *([] if pro else [('When does the Pro Pass open?', f'We are still building its interview review and retry tools, so we have not set a date. Leave your email on the {pr["name"]} card and we will write once, when it opens. If you need {co["interviews"]} interviews and detailed reports now, the {co["name"]} has both.')]),
        ('How long does access last?', 'Everything bought online lasts 90 days from the day you pay. It ends on the date shown in My Mada and does not renew. Your reports and stories stay in your account afterwards.'),
        ('What counts as an AI interview?', 'One interview you have started and spoken in, case or fit, including if you leave early. Each scored interview comes with a report at no extra cost. If the call does not connect, or something fails on our side, you get the interview back. You can start up to 3 in 24 hours.'),
        ('How does live voice time with Nour work?', f'Talking to Nour about a lesson or a story uses your live voice time: {PR.hours(ac["nour_minutes"])} with {ac["name"]}, {PR.hours(es["nour_minutes"])} in {es["short"]} and {PR.hours(co["nour_minutes"])} in {pr["short"] + " and " if pro else ""}{co["short"]}. It never uses up an interview. Written chat with Nour is not counted, within daily fair-use limits.'),
        ('What if I use everything up?', f'What you have already opened stays open until your access ends. From My Mada you can add an hour with Nour (${add["hour"]["price"]}) and, if you have interviews, 5 more (${add["interviews5"]["price"]}) or 10 more (${add["interviews10"]["price"]}). Extras end when your access ends and do not extend it.'),
        ('How do the expert sessions work?', f'The {co["name"]} includes {co["coach_sessions"]} one-to-one sessions. Ask for one from My Mada, and we match you with a coach and agree a time. You have {PR.COACH_SESSION_VALID_DAYS} days from purchase to use them, and a session cancelled at least {PR.COACH_CANCEL_NOTICE_HOURS} hours ahead is given back. They are worth most for interview and offer preparation. If you only want help with your CV or networking, book those sessions on their own.'),
        ('Can I move up later?', f'Yes, from My Mada. You pay the difference between what you paid and the new price: from {ac["name"]} to {es["short"]}, ${es["price"] - ac["price"]}. Your end date stays the same, and what you have already used stays used. If you got your access with a free code, you pay the full price and get the full 90 days.'),
        ('I bought a 30-Day or 90-Day Prep Pass. What happens to it?', 'Nothing changes. You keep your days, interviews and Nour time until it ends, and your reports stay complete.'),
        ('How do I pay, and can I get a refund?', f'By card on Stripe&rsquo;s secure page, in US dollars. You can have a full refund within 7 days if you have used at most one interview. Expert sessions have their own terms. See the <a href="{ctx.url("refunds")}">refund policy</a>.'),
        ('How reliable are the scores?', 'They show patterns to work on. They are not official scoring by any firm, and they can be wrong. Interviews are in English.'),
    ]
    qs.extend(extra)
    items = ''.join(f'<details><summary>{q}</summary><p>{x}</p></details>' for q, x in qs)
    return f"""<section id="faq" data-pricing-section="faq"><div class="wrap narrow"><div class="section-head reveal"><h2>Questions before you buy</h2></div>
<div class="faq">{items}</div></div></section>"""


def pricing():
    """The commercial page for everything Mada sells: the bundles first, then each product on its own."""
    ctx = Ctx('pricing')
    ac, es, pr, co = (PR.PASSES[k] for k in PR.COMPARE_COLS)
    lowest = min(int(x['expert'].lstrip('$')) for st in STAGES for x in st['services'] if not x.get('per'))
    nav = ''.join(f'<a href="#{k}" data-lp="jump_{k}"><b>{t}</b><span>{d}</span></a>' for k, t, d in (
        ('bundles', 'Passes', f'From ${es["price"]}, Academy and interviews'), ('academy', 'Academy only', f'${ac["price"]}, learning without interviews'), ('experts', 'Experts', f'Sessions from ${lowest}')))
    body = f"""
<header class="subhero pr-hero"><div class="wrap">
  <h1>One pass to learn and practise.</h1>
  <p class="lede">Prices are in US dollars. Each pass is one payment for 90 days and never renews.</p>
  <nav class="pr-nav" aria-label="Pricing sections">{nav}</nav>
  <p class="rp-notice plan-cancel" role="status" data-checkout="{ctx.url('ai/case-practice/start')}" hidden>Checkout was cancelled. You have not been charged.</p>
</div></header>

<section class="pr-sec bg-mist" id="bundles" data-pricing-section="bundles"><div class="wrap">
  <div class="section-head"><h2>Preparation bundles</h2><p class="lede">Every pass combines Mada Academy and Mada AI Interviews. Complete adds Mada Experts.</p></div>
  {plan_cards(ctx)}
  {loop_strip()}
  {plan_compare()}
  {free_start_banner(ctx)}
</div></section>

<section class="pr-sec" id="academy" data-pricing-section="academy90"><div class="wrap">
  <div class="section-head"><h2>Mada Academy</h2><p class="lede">Learn the skills: how cases work, from first principles to a full recommendation.</p></div>
  {solo_card(ctx, 'academy90', f'Ready to practise as well? <a href="#bundles">Essential</a> adds Mada AI Interviews for ${es["price"] - ac["price"]} more, now or later. <a href="{ctx.url("academy")}">See the curriculum</a>')}
</div></section>

<section class="pr-sec bg-mist" id="experts" data-pricing-section="mada_experts"><div class="wrap">
  <div class="section-head"><h2>Mada Experts</h2><p class="lede">Advance your career with one-to-one sessions from experienced consultants and interviewers.</p></div>
  {expert_prices(ctx)}
</div></section>
{_pass_faq(ctx)}
{cta_band(ctx, 'Not sure which one fits?', 'Tell us where you are on a free 20-minute call and we&rsquo;ll point you to the right starting place, even if it is the free one.', (ctx.url('ai/readiness'), 'Take the free readiness check'))}
"""
    page('pricing', 'Pricing: passes, Academy and Experts',
         f'Essential ${es["price"]} and Complete ${co["price"]} for 90 days' + (f', Pro ${pr["price"]}.' if PR.on_sale(pr) else ', Pro coming soon.') + f' Mada Academy on its own ${ac["price"]}. One payment, no renewal.',
         body, ctx, extra_js=('js/pricing-data.js', 'js/ai-landing.js', 'js/waitlist.js'))


def ai():
    """The Mada AI Interviews page, in four steps: Assess, Prepare, Practise, Improve. Learning is Mada Academy's page, not this one.
    Story coaching and fit interviews follow STORIES_LISTED / FIT_LISTED: until then they read "coming soon" and are not linked."""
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
  <p class="eyebrow">Mada AI Interviews</p>
  <h1 class="h1-lines"><span>Practise the interview</span> <span>before you sit it.</span></h1>
  <p class="lede">Realistic {'case and fit ' if fit else 'case '}interviews out loud, with a scored report that shows what to work on next.</p>
  <div class="btn-row" id="mai-actions" data-hero-cta><a class="btn btn-primary" href="#pricing" data-lp="get_access">Get Access</a><a class="btn btn-ghost" href="{start}" data-lp="free_interview">{cta}</a></div>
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

    assess_vis = ('<p class="mai-q">How ready are you today?</p><ul class="mai-score">'
                  + ''.join(f'<li><span>{n}</span><span class="mai-dots" role="img" aria-label="{x} out of 5">{"<i class=on></i>" * x}{"<i></i>" * (5 - x)}</span><b aria-hidden="true">{x}/5</b></li>'
                            for n, x in (('Applications', 4), ('Case interviews', 2), ('Fit interviews', 3))) + '</ul>')
    assess = stage('assess', 'gauge' if 'gauge' in ICONS else 'search', 'Assess', 'Readiness Assessment', assess_vis, 'Find out where you stand before you spend time anywhere.',
                   ['Ten minutes, across applications, cases and fit', 'Your full report straight away', 'Sign in if you want to save it and track your progress'],
                   'Free. Full report without an account',
                   btn('Take the readiness check', u('ai/readiness'), 'assess_hero', True))

    lengths = ''.join(f'<span{" class=on" if i == 0 else ""}>{t}</span>' for i, t in enumerate(('Full story', '30 sec', '90 sec', '3 min')))
    star = ''.join(f'<div><dt>{k}</dt><dd>{v}</dd></div>' for k, v in
                   (('Situation', 'A student event lost its main sponsor.'), ('Your part', 'You rebuilt the budget and approached new backers.'), ('Result', 'The event ran on the planned date.')))
    prep_vis = f'<p class="mai-q">Tell me about a time you led through a setback.</p><div class="mai-tabs" aria-hidden="true">{lengths}</div><dl class="mai-star">{star}</dl>'
    guide = u('resources/star-story-bank')
    prepare = stage('prepare', 'doc', 'Prepare', 'Craft Your Stories', prep_vis, 'Turn what you have done into fit interview answers that hold up to follow-ups.',
                    ['Guided questions from Nour until your own part is clear', 'A full story and shorter versions of it', 'My Stories keeps every answer, ready to edit'],
                    'First story free, then with any pass' if stories else 'Not open yet. Our guide is free to read today.',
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
                     'First case interview free, then 15 case or fit in the Essential Pass' if free_first else 'In every pass',
                     btn('Start a case interview', start, 'start_case_card', True)
                     + (btn('Start a fit interview', u('ai/fit-interview'), 'fit_interview_card') if fit else ''),
                     text_link('Learn the method first in Mada Academy', u('academy'), 'academy_card'))

    skills = (('Quantitative skills', 4), ('Problem solving', 3), ('Business sense', 4), ('Impact-driven execution', 3), ('Communication', 4))
    rows = ''.join(f'<li><span>{n}</span><span class="mai-dots" role="img" aria-label="{s} out of 5">{"<i class=on></i>" * s}{"<i></i>" * (5 - s)}</span><b aria-hidden="true">{s}/5</b></li>' for n, s in skills)
    improve_vis = f'<ul class="mai-score">{rows}</ul><p class="mai-line"><b>Personalised next steps</b> Clear, actionable recommendations for each improvement area.</p>'
    improve = stage('improve', 'chart', 'Improve', 'Performance &amp; Feedback', improve_vis,
                    'See how you did and what to work on.',
                    ['A scorecard with evidence for every skill', 'A stronger answer, and the Academy lessons that cover the gap', 'In larger passes: an improvement plan and your progress by skill'],
                    'A report after each completed, scored interview',
                    btn('Read a sample report', u('see-mada/sample-report'), 'sample_report', True) + btn('Open my reports', u('ai/reports'), 'reports_card'))

    stages = f'''<section id="tools"><div class="wrap">
  <div class="section-head mai-head"><h2>Four steps, one interview.</h2></div>
  <div class="mai-stages">{assess}{prepare}{practise}{improve}</div>
</div></section>'''

    why_rows = [['Interviews you out loud', 'You set it up', 'No', 'Yes'],
                ['Holds back data until you ask', 'Depends on your prompt', 'Answers are printed', 'Yes'],
                ['Scores against a fixed rubric', 'You write one', 'You mark yourself', 'Yes'],
                ['Middle East cases ready to use', 'You write the brief', 'Some', f'{CASES_ADVERTISED}+ cases'],
                ['A consultant when you need one', 'No', 'Depends on the course', '1:1 coaching']]
    why = f'''<section class="bg-mist" id="compare"><div class="wrap mai-split">
  <div><h2>More than a chat window.</h2><p class="lede">The cases, interviewers and scoring are built for consulting interviews.</p></div>
  {_cmp_table(['What you need', 'General chatbot', 'Case book or course', 'Mada AI Interviews'], why_rows, 'What you need', 3)}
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

    price = offer_section(ctx, PR.BUNDLES, 'Choose your pass', f'AI interviews come in a pass, with the whole of Mada Academy included. {PR.PAY_NOTE}',
                          foot='Your first interview is free: one short case with Tatiana, so you can try it before you choose. ' if free_first else '')

    es, pr = PR.PASSES['essential90'], PR.PASSES['pro90']
    big = pr if PR.on_sale(pr) else PR.PASSES['complete90']
    closing = (recap('Ready to practise?', f'{es["name"]}: {es["interviews"]} interviews for ${es["price"]}. {big["name"]}: {big["interviews"]} interviews and an improvement plan in every report for ${big["price"]}. Both include Mada Academy. {PR.PAY_NOTE}',
                     f'<a class="btn btn-light" href="{checkout_url(ctx, es["id"])}" data-lp="recap_{es["id"]}" data-plan-cta="{es["id"]}">{es["cta"]}</a>'
                     f'<a class="btn btn-ghost" href="{checkout_url(ctx, big["id"])}" data-lp="recap_{big["id"]}" data-plan-cta="{big["id"]}">{big["cta"]}</a>'
                     f'<a class="btn-text" href="{start}" data-lp="practise_final">{cta}</a>')
               + '<p class="mai-honest wrap">AI scores are practice feedback. They can be wrong, and they are not a hiring decision.</p>'
               + buy_bar('AI Interviews and Academy', f'From ${es["price"]} for {es["days"]} days', '#pricing', 'Get Access'))

    data_faq = [('What happens to my recordings and reports?', f'The <a href="{u("privacy")}">privacy policy</a> explains what we store and why.')]
    page('ai', 'Mada AI Interviews: case and fit practice',
         f'Practise consulting {"case and fit" if fit else "case"} interviews out loud and get a scored report each time. '
         f'First interview free; 15 more in the Essential Pass, ${C.ESSENTIAL_PRICE_USD}.',
         hero + price + stages + why + expert + _pass_faq(ctx, data_faq) + closing, ctx,
         extra_js=('js/pricing-data.js', 'js/ai-session.js', 'js/ai-landing.js', 'js/waitlist.js', 'js/buy-bar.js'),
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
  <p class="eyebrow">Mada AI Interviews &middot; Your report</p>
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
         'Your interview report: scores, evidence from your interview and one thing to practise next.',
         body, ctx, noindex=True, extra_js=('js/pricing-data.js', 'js/upgrade-modal.js', 'js/ai-session.js', 'js/report-insights.js', 'js/mada-ui.js', 'js/case-library.js', 'js/fit-report.js', 'js/report-view.js', 'js/interview-review.js', 'js/report.js'))


def stories_listed():
    return bool(C.FIT_PREP_LIVE and C.STORIES_LISTED and C.SUPABASE_PUBLISHABLE_KEY)


def fit_listed():
    return bool(C.FIT_PREP_LIVE and C.FIT_LISTED and C.SUPABASE_PUBLISHABLE_KEY)


def _fit_page(path, title, eyebrow, heading, lede, app_html, scripts, description, note=''):
    ctx = Ctx(path)
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">{eyebrow}</p>
  <h1>{heading}</h1>
  <p class="lede">{lede}</p>
</div></header>
<section>
  <div class="wrap narrow">
    {note}
    {app_html}
  </div>
</section>
'''
    page(path, title, description, body, ctx, noindex=True, extra_js=scripts + ('js/buy-bar.js',))


def ai_stories():
    u = Ctx('ai/stories').url
    if C.FIT_PREP_LIVE and C.SUPABASE_PUBLISHABLE_KEY:
        fit = u('ai/fit-interview') if fit_listed() else ''
        app = (f'<div id="stories-app" class="fit" data-api="{C.SUPABASE_URL}" data-key="{C.SUPABASE_PUBLISHABLE_KEY}" data-fit="{fit}"'
               f' data-academy="{u("ai/learn")}" data-pricing="{u("pricing")}" data-expert="{u("expert")}"'
               f' data-voice-src="{Ctx("ai/stories").asset("js/vendor/elevenlabs-client.js")}?v={C.VERSION}"><noscript><p>This page needs JavaScript.</p></noscript><p class="muted">Loading&hellip;</p></div>')
    else:
        app = '<p class="muted">Story coaching opens soon.</p>'
    _fit_page('ai/stories', 'Craft Your Stories with Nour', 'Mada AI Interviews', 'Craft Your Stories with Nour',
              'Turn your experiences into compelling interview answers. Work with Nour to uncover your achievements, structure your stories and build confidence in what you want to say.',
              app, ('js/pricing-data.js', 'js/upgrade-modal.js', 'js/ai-session.js', 'js/fit-common.js', 'js/stories.js'),
              'Build your consulting fit interview stories with Nour, your story coach.',
              free_note(Ctx('ai/stories'), 'Your first story with Nour, with two question guides.', 'every question guide, more stories, and AI interviews to use them in.', 'essential90'))


def ai_fit_interview():
    u = Ctx('ai/fit-interview').url
    if C.FIT_PREP_LIVE and C.SUPABASE_PUBLISHABLE_KEY:
        app = (f'<div id="fit-app" class="fit" data-api="{C.SUPABASE_URL}" data-key="{C.SUPABASE_PUBLISHABLE_KEY}" data-stories="{u("ai/stories")}"'
               f' data-pass-from="{C.ESSENTIAL_PRICE_USD}" data-start="{u("ai/case-practice/start")}" data-terms="{u("terms")}">'
               '<noscript><p>This page needs JavaScript and a microphone.</p></noscript><p class="muted">Loading&hellip;</p></div>')
    else:
        app = '<p class="muted">Fit interviews open soon.</p>'
    _fit_page('ai/fit-interview', 'Fit Interview', 'Mada AI Interviews', 'Fit Interview',
              'Put your preparation to the test. Practise with a realistic AI interviewer, tackle challenging follow-up questions and receive detailed, personalised performance feedback.',
              app, ('js/pricing-data.js', 'js/upgrade-modal.js', 'js/vendor/elevenlabs-client.js', 'js/ai-session.js', 'js/fit-common.js', 'js/fit-report.js', 'js/report-view.js', 'js/fit.js'),
              'Practise a consulting fit interview with an AI interviewer and get an evidence-based report.',
              free_note(Ctx('ai/fit-interview'), 'One short case interview with Tatiana, with a report.', f'fit interviews are in every pass. Essential has {PR.PASSES["essential90"]["interviews"]} interviews, case or fit, and Mada Academy.', 'essential90'))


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
  <p class="eyebrow">Mada Academy &middot; Case Math Mastery</p>
  <h1>Master the Math Behind Every Case</h1>
  <p class="lede">Timed questions on the math that case interviews turn on: growth, margins, breakeven, payback, compound growth, market sizing, mix and unit economics. Pick a difficulty and see a worked solution after every question.{lede_extra}</p>
</div></header>
<section>
  <div class="wrap">
    {free_note(ctx, 'Your first two Academy lessons.', 'case maths drills come with the whole of Mada Academy.', 'academy90') if gated else ''}
    <div id="maths-account"></div>
    <div id="maths-app"{attrs}><noscript><p>This page needs JavaScript.</p></noscript></div>
    {learn_footer(u)}
  </div>
</section>
'''
    page('ai/maths', 'Case Math Mastery',
         'Practise consulting case math with timed questions at three difficulty levels and worked solutions.',
         body, ctx, noindex=True, extra_js=js + ('js/buy-bar.js',))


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
  <p class="eyebrow">Mada Academy</p>
  <h1 class="h1-lines"><span>Master consulting.</span> <span>One lesson at a time.</span></h1>
  <p class="lede">Written lessons, animated videos, marked exercises, case maths drills and a tutor you can talk to.</p>
  <div class="btn-row" data-hero-cta><a class="btn btn-primary" href="#pricing" data-lp="get_academy">Get Academy Access</a><a class="btn btn-ghost" href="{u('ai/learn')}" data-lp="start">Try for Free</a></div>
</div></header>'''

    # ---- 2. What is actually in it. Verified counts only.
    stats = [(f'{A.MODULES}', 'modules', f'{A.LESSONS} written lessons, about {round(A.LESSON_MINUTES / 60)} hours'),
             (f'{A.VIDEOS}', 'animated videos', f'about {round(A.VIDEO_MINUTES / 60, 1)} hours, across six video modules'),
             (f'{A.EXERCISES}', 'exercises', 'marked on the server, with feedback on written answers'),
             ('Nour', 'your AI tutor', 'ask questions by voice or in writing, lesson by lesson')]
    stats_html = ''.join(f'<div class="ac-stat reveal"><b>{n}</b><span>{l}</span><p>{d}</p></div>' for n, l, d in stats)
    strip = f'''<section class="tight"><div class="wrap">
  <div class="ac-stats">{stats_html}</div>
  <p class="muted small ac-note">Everything listed here is published and open today. <a href="{u('see-mada#academy')}" data-lp="see_sample">Watch part of a video and try a question</a>, or <a href="{u('ai/readiness')}" data-lp="readiness">check how ready you are</a> first.</p>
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
             ['Speak or type', 'Context from the lesson you are on', 'Hints in steps, never the answer first', 'Works through business problems with you'], tk)]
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
    <article class="ac-do-card reveal">{icon('doc')}<h3>Assessments that find the gaps</h3>
      <p>Finish the foundations and the Mini Case Challenge opens: a short case worked in stages, from clarifying questions to a recommendation. It scores each foundation skill, so you can see what to revisit.</p></article>
    <article class="ac-do-card reveal">{icon('bolt')}<h3>Case maths drills</h3>
      <p>Timed questions on percentages, growth, margins, breakeven, payback and market sizing, at three levels, with a worked solution after each.</p></article>
    <article class="ac-do-card reveal">{icon('check') if 'check' in ICONS else icon('target')}<h3>Progress you can see</h3>
      <p>Lessons completed, exercise results and how far you are through each module, in one place.</p></article>
  </div>
</div></section>'''

    # ---- 6. The learning journey
    steps = [('01', 'book', 'Learn it', 'Read the lesson, watch the video, or both.'),
             ('02', 'chat', 'Understand it', 'Ask Nour what is still unclear, in your own words.'),
             ('03', 'target', 'Apply it', 'Work the exercises and the case checkpoints.'),
             ('04', 'refresh', 'Master it', 'Take what you have learned into an AI interview, and come back to what the feedback points at.')]
    journey = f'''<section class="tight"><div class="wrap">
  <div class="section-head reveal"><p class="eyebrow">The learning journey</p><h2>Every topic follows the same four steps</h2></div>
  <div class="journey">{''.join(f'<div class="step reveal"><div class="step-top">{icon(ic)}<span class="num">{n}</span></div><h3>{t}</h3><p>{d}</p></div>' for n, ic, t, d in steps)}</div>
</div></section>'''

    # ---- 7. Pricing
    pricing = offer_section(ctx, ('academy90', 'essential90', 'pro90'), 'Get Academy access', f'{PR.PAY_NOTE} Your first two lessons are free with an account, no card needed.', lead='academy90',
                            foot='Want interviews as well? The passes include the whole Academy. ')

    # ---- 8. Where it sits next to the other two pillars
    cross = f'''<section class="tight"><div class="wrap">
  <div class="section-head reveal"><h2>Ready to put your knowledge to the test?</h2>
    <p class="lede">The Academy teaches it. Mada AI Interviews makes you do it under interview conditions and tells you what to work on. A Mada expert helps when a person is what you need.</p></div>
  <div class="m-nav-grid m-nav-pair">
    <a class="m-nav-card" href="{u('ai')}">{icon('mic')}<span class="m-nav-body"><span class="m-nav-title">Practise with Mada AI Interviews</span><span class="m-nav-text">Realistic interviews, a readiness assessment and a scored report that says what to work on.</span><span class="m-nav-cta">Explore Mada AI Interviews</span></span></a>
    <a class="m-nav-card" href="{u('expert')}">{icon('people')}<span class="m-nav-body"><span class="m-nav-title">Refine with a Mada expert</span><span class="m-nav-text">One-to-one coaching from consultants who have sat on the other side of the table.</span><span class="m-nav-cta">Explore Mada Experts</span></span></a>
  </div>
</div></section>'''

    faqs = [('Do I need the Academy if I already practise interviews?',
             'They answer different questions. Practice tells you how you performed; the Academy is where you learn the thing you got wrong. Most people move between the two.'),
            ('How long does it take?',
             f'About {round(A.LESSON_MINUTES / 60)} hours of written lessons and {round(A.VIDEO_MINUTES / 60, 1)} hours of video, plus the exercises. Nobody does it in one run: the curriculum is built to be used a module at a time.'),
            ('Can I buy the Academy on its own?',
             f'Yes. It is ${price} for 90 days: every lesson, video and exercise, case maths drills and an hour of live voice with Nour. If you also want to practise interviews, the Essential Pass has both for ${C.ESSENTIAL_PRICE_USD}. One payment, no renewal.'),
            ('What can I see before paying?',
             'The first two lessons of Introduction to Case Solving, with an account. You can also see the whole curriculum, which is on this page.')]
    faq_html = ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in faqs)
    tail = f'''<section class="bg-mist"><div class="wrap">
  <div class="section-head reveal"><h2>Questions</h2></div>
  <div class="faq reveal">{faq_html}</div>
</div></section>
{recap('Start with the fundamentals.', f'Mada Academy is ${price} for 90 days: every lesson, video and exercise, case maths drills and an hour with Nour. {PR.PAY_NOTE}',
       f'<a class="btn btn-light" href="{checkout_url(ctx, "academy90")}" data-lp="recap_academy90" data-plan-cta="academy90">Get Mada Academy, ${price}</a><a class="btn btn-ghost" href="{u("ai/learn")}" data-lp="start_end">Try two lessons free</a>')}
{buy_bar('Mada Academy', f'${price} for 90 days, paid once', checkout_url(ctx, 'academy90'), 'Get Access', 'academy90')}'''

    page('academy', 'Mada Academy: learn consulting case solving',
         f'A case-solving curriculum: {A.MODULES} modules, {A.LESSONS} lessons, {A.VIDEOS} videos, {A.EXERCISES} marked exercises and an AI tutor. '
         f'${price} for 90 days, first two lessons free.',
         hero + pricing + strip + ways_sec + curriculum + doing + journey + cross + tail, ctx, extra_js=('js/ai-session.js', 'js/ai-landing.js', 'js/waitlist.js', 'js/buy-bar.js'),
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
  <p class="lede">A structured course that combines three ways of learning. Take a free look at the introduction, then open all of it for ${C.ACADEMY_PRICE_USD}, for 90 days.</p>
</div></header>
<section id="ln-pitch">
  <div class="wrap">
    <div class="journey three">
      <div class="step"><div class="step-top">{icon('book')}<span class="num">01</span></div><h3>Read &amp; Learn</h3><p>Structured written lessons with interactive exercises and specific AI feedback. The first two lessons are free.</p></div>
      <div class="step"><div class="step-top">{icon('play')}<span class="num">02</span></div><h3>Watch &amp; Learn</h3><p>Short animated videos that show each concept in action. Included with Mada Academy and every bundle.</p></div>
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
  <p class="eyebrow">Mada AI Interviews</p>
  <h1>Mada Readiness Assessment</h1>
  <p class="lede">Ten minutes on your applications, cases and fit interviews. Free, and you see your full report without creating an account. Sign in only if you want to save it.</p>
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
    page('ai/readiness', 'Consulting readiness assessment, free',
         'How ready are you for consulting interviews? A free ten-minute check of your applications, cases and fit, with a full report and no account needed.',
         body, ctx, extra_js=('js/pricing-data.js', 'js/mada-ui.js', 'js/ai-session.js', 'js/report-insights.js', 'js/readiness.js'),
         ld=SEO.crumbs('ai/readiness', 'Readiness Assessment', ('ai', 'Mada AI Interviews')))


# ---------------------------------------------------------------- Mada AI "My Mada" (one sign-in; everything the candidate has, in one place)
def product_catalog(u):
    """The Mada AI product catalog. My Mada is its source of truth: every tile (the ones a candidate owns and the Explore more
    ones) takes its name, text, icon, status, link, CTA label and price from here, so a change is made once. Coming-soon items
    have no link. 'plan' and 'service' entries are not products of their own but sit in the same grid."""
    def status(flag):
        return 'live' if flag else 'soon'
    start = u('ai/case-practice/start')
    maths_live = bool(C.MATHS_PAID_LIVE and C.SUPABASE_PUBLISHABLE_KEY)
    return [
        dict(id='pass', kind='plan', name='Mada passes', icon='unlimited', status='live', href=u('pricing'),
             cta='See prices', price=f'From ${C.ESSENTIAL_PRICE_USD}, one payment',
             text='Mada Academy and Mada AI Interviews together. 90 days, and nothing renews.'),
        dict(id='readiness', kind='product', name='Readiness Assessment', icon='gauge', status=status(C.READINESS_LIVE), href=u('ai/readiness'),
             cta='Take the assessment', price='Free',
             text='A free ten-minute assessment of where you stand, with a personal plan for what to work on next.'),
        dict(id='cv', kind='product', name='AI CV Review', icon='cv', status='soon', href='', cta='', price='',
             text='Upload your CV and get structured feedback on what consulting recruiters look for.'),
        dict(id='academy', kind='product', name='Mada Academy', icon='cap', status=status(C.LEARN_LIVE), href=u('ai/learn'),
             cta='Open Mada Academy', price=f'${C.ACADEMY_PRICE_USD}, or in every pass',
             text='Learn case solving step by step: lessons, videos and exercises, with Nour as your tutor.'),
        (dict(id='fit', kind='product', name='Fit Interview', icon='fit', status='live', href=u('ai/fit-interview'), cta='Start a fit interview',
              price='In every pass',
              text='Put your preparation to the test with a realistic AI interviewer and a detailed report.')
         if fit_listed() else
         dict(id='fit', kind='product', name='Fit Interviews', icon='fit', status='soon', href='', cta='', price='',
              text='Practise behavioural and motivation questions with an AI interviewer and get feedback on your stories.')),
        dict(id='case', kind='product', name='Case Interviews', icon='interview', status='live', href=start,
             cta='Practise a case', price='In every pass',
             text='Practise a real case with an AI interviewer and get a scored report.'),
        dict(id='maths', kind='product', name='Case Math Mastery', icon='maths', status=status(maths_live), href=u('ai/maths'),
             cta='See Case Math Mastery', price='With Mada Academy or any pass',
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
  <p class="eyebrow">My Mada</p>
  <h1 id="mm-title">My Mada</h1>
  <p class="lede" id="mm-lede" hidden></p>
</div></header>
<section>
  <div class="wrap narrow">
    <div id="account-app" data-api="{cfg_url}" data-key="{cfg_key}" data-maths="{maths}"
         data-maths-url="{u('ai/maths')}" data-start="{u('ai/case-practice/start')}" data-reports="{u('ai/reports')}" data-report="{u('ai/report')}" data-sample="{u('see-mada/sample-report')}" data-book="{u('expert')}" data-learn="{u('ai/learn')}" data-pricing="{u('pricing')}" data-email="{C.EMAIL}" data-catalog="{catalog}" aria-live="polite">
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
         'Your Academy progress, interviews and reports, stories, readiness and expert sessions, in one place.',
         body, ctx, noindex=True, extra_js=('js/pricing-data.js', 'js/upgrade-modal.js', 'js/mada-ui.js', 'js/ai-session.js', 'js/my-profile.js', 'js/my-hub.js', 'js/my-mada.js'))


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
    page('ai/admin', 'Dashboard', 'Mada team dashboard.', body, ctx, noindex=True, extra_js=('js/pricing-data.js', 'js/ai-session.js', 'js/admin.js'))


# ---------------------------------------------------------------- Mada AI "My reports" (signed-in list of all released reports)
def ai_reports():
    ctx = Ctx('ai/reports')
    u = ctx.url
    cfg_url = C.SUPABASE_URL if C.SUPABASE_PUBLISHABLE_KEY else ''
    cfg_key = C.SUPABASE_PUBLISHABLE_KEY or ''
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada AI Interviews &middot; My reports</p>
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
         'All your interview reports in one place.',
         body, ctx, noindex=True, extra_js=('js/pricing-data.js', 'js/upgrade-modal.js', 'js/mada-ui.js', 'js/ai-session.js', 'js/report-insights.js', 'js/my-reports.js'))


def ai_start():
    ctx = Ctx('ai/case-practice/start')
    u = ctx.url
    cfg_url = C.SUPABASE_URL if C.SUPABASE_PUBLISHABLE_KEY else ''
    cfg_key = C.SUPABASE_PUBLISHABLE_KEY or ''
    names = {k: p['name'] for k, p in PR.PASSES.items() if PR.on_sale(p)}
    names.update({old: names[new] for old, new in PR.REPLACED.items()})
    # Someone who pressed "Get Mada Academy" must never see "Your AI interview", not even while the page loads.
    first_paint = ('(function(){var n=' + json.dumps(names, separators=(',', ':')) + '[(/[?&]plan=([a-z0-9_]{1,30})/.exec(location.search)||[])[1]];if(!n)return;'
                   'var h=document.getElementById("cs-title");h.textContent=n;h.parentNode.querySelector(".eyebrow").textContent="Checkout";'
                   'document.getElementById("cs-lede").textContent="Sign in, then pay on Stripe\u2019s secure page.";document.title="Checkout: "+n+" | Mada Coaching";'
                   'document.documentElement.classList.add("is-checkout")})()')
    # Someone new, with no plan in the link, is here for the free interview: say so, and what it takes, before asking for an email.
    # Once they are signed in the page speaks for itself, so the usual heading comes back.
    welcome = ('(function(){var S="mada_ai_session",h=document.getElementById("cs-title"),l=document.getElementById("cs-lede"),a=h.textContent,b=l.textContent;'
               'function inn(){try{return !!localStorage.getItem(S)}catch(e){return false}}'
               'if(/[?&](plan|subscribe|paid|cancelled|case)=/.test(location.search)||inn())return;'
               'h.textContent="Your first interview is free";'
               'l.textContent="A short spoken case with Tatiana, an AI interviewer. About 12 minutes, then a scored report. No card, just a microphone. Free places are limited each day.";'
               'document.addEventListener("DOMContentLoaded",function(){var o=new MutationObserver(function(){if(inn()){h.textContent=a;l.textContent=b;o.disconnect()}});'
               'o.observe(document.getElementById("call-app"),{childList:true})})})()') if C.FREE_FIRST_LIVE else ''
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Mada AI Interviews</p>
  <h1 id="cs-title">Your AI interview</h1>
  <p class="lede" id="cs-lede">A spoken case interview, then a structured report on how you did.</p>
  <script>{first_paint};{welcome}</script>
</div></header>
<section>
  <div class="wrap">
    <div id="call-app" data-api="{cfg_url}" data-key="{cfg_key}" data-terms="{u('terms')}"{' data-free' if C.FREE_FIRST_LIVE else ''} aria-live="polite">
      <noscript><p>This page needs JavaScript and a microphone.</p></noscript>
      <p class="muted">Loading&hellip;</p>
    </div>
    <p class="call-help">Need help? <a href="mailto:{C.EMAIL}">{C.EMAIL}</a></p>
    <div class="m-info" data-mada-info data-reports="{u('ai/reports')}" data-support="mailto:{C.EMAIL}" data-privacy="{u('privacy')}" data-refunds="{u('refunds')}" data-home="{u('')}">
      <noscript><p class="muted">Your earlier reports: <a href="{u('ai/reports')}">My reports</a>. Problems with your call? <a href="mailto:{C.EMAIL}">{C.EMAIL}</a>. The report is a Mada developmental assessment, not official employer scoring. See our <a href="{u('privacy')}">privacy policy</a>.</p></noscript>
    </div>
  </div>
</section>
'''
    page('ai/case-practice/start', 'Start a case interview',
         'Sign in to My Mada, choose your interviewer, case type and difficulty, and start a spoken AI case interview.',
         body, ctx, noindex=True, extra_js=('js/pricing-data.js', 'js/upgrade-modal.js', 'js/mada-ui.js', 'js/vendor/elevenlabs-client.js', 'js/ai-session.js', 'js/case-library.js', 'js/report-insights.js', 'js/report-view.js', 'js/call.js'))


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

<section class="bg-mist" id="founder">
  <div class="wrap">
    <div class="ab-founder">
      <img src="{ctx.asset('img/' + HANI['photo'])}" alt="Hani Abi Khalil" width="220" height="220" loading="lazy">
      <div>
        <p class="eyebrow">Why Mada exists</p>
        <h2>Started by someone who has sat in all three chairs</h2>
        <p>Hani Abi Khalil has been the candidate, the consultant and the interviewer. He had little guidance when he applied. Once he was in, honest conversations with someone outside the firm were hard to find.</p>
        <p>Since then he has worked at Booz Allen Hamilton, Strategy&amp; and Oliver Wyman, where he is an Engagement Manager and official interviewer. He has run more than 200 interviews for the firm and coached more than 300 candidates. He founded Mada in the UAE in 2026 to give other people what he had been missing: a clear view of how the process works, and someone with no stake in the answer.</p>
        <p class="muted small">{HANI['education'][0]}. {HANI['education'][2]}.</p>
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
    <p class="muted">Short, practical emails on breaking into consulting, plus news about our coaching and online products. No spam, and you can unsubscribe at any time.</p>
    <form id="subscribe-form" class="sub-form" novalidate data-api="{C.SUPABASE_URL}" data-key="{C.SUPABASE_PUBLISHABLE_KEY}">
      <label class="wl-label" for="sub-email">Email address</label>
      <input class="wl-input" id="sub-email" name="email" type="email" autocomplete="email" inputmode="email" required maxlength="254">
      <label class="wl-consent"><input type="checkbox" id="sub-consent"><span>Send me emails from Mada Coaching: practical advice on breaking into consulting, and news about our coaching and online products. I can unsubscribe at any time.</span></label>
      <p class="wl-msg" id="sub-msg" role="status" aria-live="polite"></p>
      <button class="btn btn-primary" type="submit" id="sub-submit">Sign up</button>
      <p class="muted small">We use your email only to send you Mada emails. See our <a href="{u('privacy')}">Privacy Policy</a>. Mada Coaching FZE, Sharjah Publishing City Free Zone, United Arab Emirates.</p>
      <noscript><p class="muted small">JavaScript is needed for this form. Or write to <a href="mailto:{C.EMAIL}">{C.EMAIL}</a>.</p></noscript>
    </form>
  </div>
</section>'''


def resources():
    import guides as G
    ctx = Ctx('resources')
    u = ctx.url
    filters = '<button class="filter" type="button" data-cat="all" aria-pressed="true">All guides</button>' + ''.join(
        f'<button class="filter" type="button" data-cat="{c}" aria-pressed="false">{l}</button>' for c, l in G.NAMES.items())
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Resources</p>
  <h1>Free guides to consulting recruiting, written from the hiring side</h1>
  <p class="lede">CVs, cases, fit, networking, Middle East offices, offers and your first months in the job. No sign-up.</p>
</div></header>

<section>
  <div class="wrap narrow" id="guides" data-forward="{_html.escape(G.forwards(), quote=True)}">
    <div class="filters" role="group" aria-label="Filter guides">{filters}</div>
    {G.hub(u)}
    {callout('search', 'Not sure what to read first?', 'The free readiness check takes ten minutes and tells you what to work on.', f'<a class="btn btn-primary" href="{u("ai/readiness")}" data-lp="readiness">Take the assessment</a>')}
  </div>
</section>
{subscribe_block(ctx)}
{cta_band(ctx, 'Want this applied to your own situation?', 'A free 20-minute intro call is the quickest way to find out where to focus.')}
'''
    page('resources', 'Free consulting recruiting guides',
         'Free guides on consulting CVs, case and fit interviews, networking, Saudi and UAE recruiting, offers and your first 90 days in consulting.',
         body, ctx, extra_js=('js/subscribe.js', 'js/guides.js'), ld=SEO.guide_list([(G.SLUG[g['id']], g['title']) for g in G.GUIDES]))
    G.build(page, Ctx, SEO, icon)


# ---------------------------------------------------------------- book
def price_of(key):
    """Price of a service from the data file, as plain text (so the FAQ cards never drift from the services page)."""
    import re as _re
    for st in STAGES:
        for sv in st['services']:
            if sv['key'] == key:
                return _re.sub(r'<small>(.*?)</small>', r'\1', sv['expert']) + sv.get('per', '')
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


def see_mada():
    import see_mada as S
    S.pages(page, Ctx, SEO, PR, icon, recap, intro_btn)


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
    AC, ES, PRO, CO = (PR.PASSES[k] for k in PR.COMPARE_COLS)
    pro_on = PR.on_sale(PRO)
    E = C.EMAIL
    legal('privacy', 'Privacy Policy', [
        ('Who we are', f'<p>Mada Coaching (&ldquo;Mada&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) provides 1:1 career and interview coaching for consulting. This policy explains what personal information we collect when you use {C.DOMAIN} or book a session with us, why we collect it, and what rights you have over it. {ENTITY} For any question about this policy, or to exercise any of the rights below, contact us at <a href="mailto:{E}">{E}</a>.</p>'),
        ('What we collect', '<ul><li><strong>Booking information</strong>: your name, email address, time zone and any notes you give us when you book a session, by email or through our scheduling provider once online booking is live.</li><li><strong>Coaching materials</strong>: documents you choose to share with us, such as a CV, cover letter, LinkedIn profile, job descriptions or offer details.</li><li><strong>Session notes</strong>: our own working notes, so we can prepare for and follow up on your sessions.</li><li><strong>Payment information</strong>: payments are processed by our payment provider. We receive confirmation that a payment was made; we do not receive or store your full card details.</li><li><strong>Correspondence</strong>: emails and messages you send us.</li><li><strong>Your Mada profile</strong>: if you complete the profile in My Mada, we store what you enter (name, email, date of birth if you choose to give it, city, country, nationality, education, experience, universities, target firms and offices, and when you expect to interview). We use it to personalise your experience and to understand and support our candidates. The Mada team can see it; the AI interviewers do not read it. You can edit or delete it at any time in My Mada.</li><li><strong>AI tools</strong>: when you use our online products, the content you submit to them (for example a CV or practice answers) is processed to give you feedback. We will describe this in more detail here before any tool goes live.</li><li><strong>Sign-in security check</strong>: we use Cloudflare Turnstile to check that sign-in and sign-up requests come from a person, not a bot. Cloudflare processes your IP address and browser information for this check.</li><li><strong>Where you came from</strong>: when you first visit, your browser keeps the campaign or website that sent you and the page you landed on. If you then create an account, we save that with it, so we can see which channels bring candidates. It contains no personal details and you can clear it by clearing your browser data.</li><li><strong>Usage data</strong>: when you browse this site, our analytics provider collects the pages you visit, how you arrived, your approximate location from your IP address, and your device and browser. See the Cookies and analytics section below.</li></ul>'),
        ('Why we use it', '<p>We use this information to deliver the coaching you have booked, to prepare tailored feedback on your materials, to match you with a coach, to manage payments and scheduling, and to respond to your enquiries. We rely on the performance of our agreement with you as the basis for most of this processing, and on our legitimate interest in running and improving the service for the rest. Where we send you optional updates, such as waitlist emails, we rely on your consent, and you can withdraw it at any time.</p>'),
        ('Who we share it with', '<p>We share personal information only with the coach matched to you and the service providers we need to operate: scheduling, payment, email, file storage, analytics and AI providers, and professional advisers where required. Every Mada coach is bound to keep what you share confidential. We do not sell your personal information, and we do not share your CV, materials or session content with employers, recruiters or any third party without your explicit instruction.</p>'),
        ('Confidentiality of your job search', '<p>What you tell us about your current employer, your search, your compensation or your offers stays between you, your coach and Mada. We will never contact an employer about you, disclose that you are looking, or use your name or materials in marketing without your written permission.</p>'),
        ('International transfers', '<p>We work with candidates, coaches and providers in several countries, so your information may be processed outside your country of residence. Where that happens we rely on the safeguards offered by those providers, including standard contractual clauses where applicable.</p>'),
        ('Voice interviews', f'<p>When you use Case Interviews, you speak with an AI interviewer (Tatiana, Faisal, Arthur, Layal, Joe or Mona). We collect your email address, a recording of your voice during the call that is turned into a transcript, and the scores and report generated from it. You accept a recording and scoring notice before every call.</p><ul><li><strong>Why</strong>: to run the interview, assess it and send you your report. We rely on your consent and on providing the service you chose.</li><li><strong>Automated scoring</strong>: an AI scores the transcript against Mada&rsquo;s rubric. The report is developmental feedback, not official employer scoring, and it is not used to make decisions about you with legal or similar effect. A Mada coach checks a small number of reports. Ask us at <a href="mailto:{E}">{E}</a> for a human review of yours.</li><li><strong>Who processes it</strong>: ElevenLabs runs the voice call, Anthropic scores the transcript, Supabase stores the data (in Frankfurt, Germany) and our email provider sends your report link. We store the transcript, not the audio; our voice provider may hold the conversation for a limited period under its own settings and terms.</li><li><strong>How long</strong>: we delete the transcript 90 days after your call. We keep your scores and report so you can come back to them until you ask us to delete them.</li><li><strong>Who sees it</strong>: you, and Mada staff where needed to run, check and improve the service. We never share it with employers or recruiters.</li></ul>'),
    ] + ([
        ('Fit interview preparation', '<p>When you use Craft Your Stories with Nour, we keep what you tell Nour, the answers drafted from it, their earlier versions and, if you upload your CV, its text with contact details removed (not the file itself), in your account, until you delete them or your account. Nour&rsquo;s replies and drafts are generated by Anthropic&rsquo;s models, which process that text. Coaches cannot open your stories or CV in Mada&rsquo;s tools, and the fit interviewer and its scoring never read your stories. If you press &ldquo;send to Nour&rdquo; on a fit report, the questions to work on, your answers from that interview and the feedback are added to your stories.</p><p>If you choose to talk a story through with Nour out loud, ElevenLabs runs the voice call: your voice is recorded and transcribed, and the call is kept for up to 90 days and then deleted. The words from the call are saved in your story like typed answers. You accept a recording notice before each call, nothing is scored, and typing is always available instead.</p><p>When you take a fit interview you speak with an AI interviewer, Alex. The recording notice, the 90-day transcript retention, AI scoring and providers are as described for voice interviews above. If you choose a CV interview, or let the interviewer read your CV, the CV text you shared is given to the interviewer for that call. A Mada coach may review a report and its transcript before it is released.</p>'),
    ] if stories_listed() or fit_listed() else []) + [
        ('Voice coach in the course', f'<p>In Mada Academy (the course Introduction to Case Solving) you can talk through a module with Nour, an AI voice coach. We collect your email address and a recording of your voice during the call, which is turned into a transcript to run the conversation. You accept a recording notice before every call and you must be 18 or over.</p><ul><li><strong>Why</strong>: to teach you the module and answer your questions. We rely on your consent and on providing the service you chose.</li><li><strong>Not scored</strong>: a coach call is a teaching conversation. Nothing you say is scored and it does not affect your Foundations Score.</li><li><strong>Who processes it</strong>: ElevenLabs runs the voice call, Anthropic provides the AI that generates Nour&rsquo;s replies and Supabase stores the data (in Frankfurt, Germany).</li><li><strong>How long</strong>: the conversation is kept for up to 90 days and then deleted. We keep a record that a call took place, its length and the module, without the content.</li><li><strong>Who sees it</strong>: you, and Mada staff where needed to run and improve the service. We never share it with employers or recruiters.</li></ul>'),
        ('AI-generated reviews', '<p>Your CV review score and findings are generated by an AI model. Mada coaches review a sample of AI-generated reviews to check their quality. If you would like a coach to look at your CV directly, it is reviewed live in a Career &amp; Positioning Strategy session.</p>'),
        ('Payments and deleting your account', f'<p>Payments are processed by Stripe. We do not receive or store your full card number.</p><p>When you delete your Mada account, we cancel any active subscription straight away and delete your account data, apart from records we must keep (for example, payment records for accounting and tax).</p><p>Stripe keeps its own records of your payments, and it may keep your customer record, including your email address and saved card details, as needed for payment processing, tax, and fraud prevention. These are held under Stripe&rsquo;s own privacy policy. If you want your Stripe customer record erased as well, contact <a href="mailto:{E}">{E}</a>.</p>'),
        ('How long we keep it', '<p>We keep booking and payment records for as long as required for tax and accounting purposes. We keep coaching materials and session notes for up to 24 months after your last session so we can pick up where we left off, unless you ask us to delete them sooner.</p>'),
        ('Your rights', f'<p>You can ask us for a copy of the personal information we hold about you, ask us to correct it, ask us to delete it, object to how we use it, or ask us to restrict its use. Write to <a href="mailto:{E}">{E}</a> and we will respond within 30 days. If you are not satisfied with our response, you may complain to the data protection authority where you live.</p>'),
        ('Marketing emails', f'<p>If you tick the box on a sign-up form or on our booking page, we send you occasional emails with advice on consulting recruiting and news about our coaching and online products. We rely on your consent, which you can withdraw at any time with the unsubscribe link in every marketing email, or by writing to <a href="mailto:{E}">{E}</a>. We keep a record of when and how you agreed. If you book or buy from us, we still send you the emails about that booking or purchase, which are not marketing. We never sell your email address.</p>'),
        ('Cookies and analytics', f'<p>This site sets no cookies of its own, but we use Google Analytics to measure how the site is used. It sets cookies in your browser and sends Google information about your visit, including your approximate location based on your IP address. We rely on our legitimate interest in understanding and improving the site, we have not enabled Google&rsquo;s advertising features, and we do not use this data to identify you individually. Our <a href="../cookies/">Cookie Policy</a> sets out exactly what is set and how to opt out.</p>'),
        ('Changes', '<p>If we change this policy we will update the date at the top of this page.</p>'),
    ], 'How Mada Coaching collects, uses and protects your personal information.')

    legal('terms', 'Terms &amp; Conditions', [
        ('Who can use Mada online', '<p>You must be 18 or over to create a Mada account. When you sign up, you confirm that you are 18 or over.</p>'),
        ('These terms', f'<p>These terms apply when you book or receive coaching from Mada Coaching. {ENTITY} By booking a session you agree to them. If you are booking on behalf of someone else, you confirm you have their authority to do so.</p>'),
        ('What we provide', '<p>We provide 1:1 career and interview coaching for consulting: advice, structured preparation, feedback on your materials, mock interviews and guidance through the stages of a job search and the early years of a consulting career. Sessions are delivered remotely by video call unless we agree otherwise. Sessions may be delivered by the founder or by a coach from the Mada bench, matched to you by Mada.</p>'),
        ('Our online products', '<p>Mada Academy and Mada AI Interviews are self-serve products rather than live sessions. AI-generated feedback can be wrong or incomplete; use it as one input to your own judgement. Specific terms for each tool will be shown before you buy or use it.</p>'),
        ('AI-generated reviews', '<p>AI-generated CV scores and feedback are guidance, not a guarantee of any hiring outcome. Mada coaches review a sample of them for quality.</p>'),
        ('Deleting your account', f'<p>You can delete your account at any time. When you do:</p><ul><li>any active subscription is cancelled immediately, and anything you bought online for a fixed period ends;</li><li>we do not refund amounts you have already paid, including the unused part of a billing period;</li><li>you cannot delete your account while an AI interview call is in progress (up to ' + ('40' if fit_listed() else '20') + ' minutes). Finish or end the call, then try again.</li></ul><p>If you make a one-off purchase and your account is deleted before the credit is applied, contact <a href="mailto:{E}">{E}</a>.</p>'),
        ('What we do not provide', '<p>We are not a recruitment agency and we do not place candidates into jobs. We have no role in any employer&rsquo;s hiring decision, and we cannot and do not guarantee an interview, an offer, a salary level, a promotion or any other outcome. Nothing on this website or in a session should be read as a promise of employment. We do not provide legal, immigration, tax or financial advice, and any commentary on an offer is general information for your own decision-making, not professional advice in those fields.</p>'),
        ('What you can buy online', f'<p>{AC["name"]}, the {ES["name"]}{", the " + PRO["name"] if pro_on else ""} and the {CO["name"]} are single payments for {CO["days"]} days of access. They do not renew. {AC["name"]} opens the course and case maths drills. The passes also open case and fit interviews and story coaching. Each includes a set number of AI mock interviews (none in {AC["name"]}, {ES["interviews"]} in the {ES["name"]}, {CO["interviews"]} in the {"" if not pro_on else PRO["name"] + " and the "}{CO["name"]}) and a separate amount of live voice time with Nour, all shown before you buy. The {"" if not pro_on else PRO["name"] + " and the "}{CO["name"]} also {"add" if pro_on else "adds"} an improvement plan to each report and a fuller view of your progress; the pricing page lists the differences. A mock interview can be a case or a fit interview. Each scored interview comes with a report at no further cost. An interview counts once you have started it and spoken, including if you leave early; if it does not connect or fails on our side, you get it back. Voice time is used when you talk to Nour about a lesson or a story. Unused interviews and voice time end with the access they came with. Up to 3 interviews can be started in 24 hours, and text chat has daily fair-use limits. If you buy again something you already have, or a pass that includes it, the new days are added after the ones you have left. Voice time you have not used is always added to the new purchase, and unused interviews are added when it includes interviews. You can also move up to a larger pass by paying the difference between what you paid and its price: your end date then stays the same, only what the larger pass has on top is added, and discount codes do not apply. Features marked as coming soon are not part of what you buy until they open. Access is personal and cannot be shared.</p><p>The {CO["name"]} includes {CO["coach_sessions"]} one-to-one 60-minute sessions with a Mada coach. You request them from My Mada, and we match you with a coach and agree a time. Sessions can be used for {PR.COACH_SESSION_VALID_DAYS} days from purchase, including after the pass has ended. A session you cancel at least {PR.COACH_CANCEL_NOTICE_HOURS} hours before it starts is returned to you; a later cancellation or a missed session counts as taken. The rescheduling and no-show rules for sessions apply.</p><p><strong>Add-ons.</strong> While your access is running you can add hours of live voice with Nour, a single expert coaching session and, if you have interviews, more AI mock interviews. The price and what you receive are shown before you pay. Added interviews and voice time end when the access they were added to ends, and they never extend it; an expert coaching session can be used for {PR.COACH_SESSION_VALID_DAYS} days from purchase. Nothing you already have is reduced when you buy an add-on or a new pass.</p><p><strong>Prep Passes bought earlier.</strong> The 30-Day Prep Pass, the 90-Day Prep Pass and Prep Pass + Coach are no longer sold. If you bought one, you keep the days, interviews, voice time, coaching sessions and reports it came with, on the terms that applied when you bought it.</p>'),
        ('Booking and payment', '<p>Sessions are paid in advance unless agreed otherwise. Prices are shown in US dollars on the Mada Experts and pricing pages. Sessions booked on our booking page carry a 1% booking fee, shown before you pay. Where a multi-session package is purchased, sessions must be scheduled within 6 months of purchase. Memberships, and online subscriptions bought before we sold passes, are billed monthly and renew automatically; they can be cancelled before the next billing date. We may change our prices at any time, but never for a session you have already paid for.</p>'),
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
        ('Earlier subscriptions', '<p>Case Math Mastery and the Practice Pass were monthly subscriptions and are no longer sold: Case Math drills and the Academy are now part of Mada Academy and of every bundle. If you still hold one of those subscriptions, you can cancel it at any time before your next billing date and you will not be charged again. Cancel from the billing page linked in My Mada. Months already started are not refunded.</p>'),
        ('Mada Academy and passes', f'<p>You can have a full refund within <strong>7 days</strong> of buying if you have used no more than one AI interview on it. After that it is not refundable. What was refunded ends straight away. If you moved up by paying the difference, both payments can be refunded together under the same rule. For the {CO["name"]}, the same rule applies as long as no coach session has been taken. An add-on can be refunded in full within 7 days of buying it if none of it has been used; an expert coaching session can be refunded until it has been scheduled. The same rules apply to Prep Passes bought earlier.</p>'),
        ('CV Review', '<p>Once your recorded review has been delivered, CV Review is not refundable, but if it did not deliver what we said it would, see below.</p>'),
        ('The free intro call', '<p>The introductory call is free and carries no obligation. Cancel or reschedule it whenever you need to.</p>'),
        ('If you are not satisfied', '<p>If a session did not deliver what we said it would, tell us within 7 days and we will either redo it at no cost or refund it. We would rather fix it than keep money we did not earn.</p>'),
        ('How to request a refund', f'<p>Email <a href="mailto:{E}">{E}</a> with your name and your session or purchase date. We will respond within 5 working days, and refunds are returned to the original payment method within 10 working days of approval.</p>'),
        ('Statutory rights', '<p>This policy sits alongside, and does not limit, any rights you have under the consumer law of your country.</p>'),
    ], 'Rescheduling, cancellation and refund terms for Mada Coaching sessions, packages and memberships.')

    legal('cookies', 'Cookie Policy', [
        ('What cookies are', '<p>Cookies are small text files a website stores on your device. They are used to make a site work, to remember your preferences, and in some cases to measure how the site is used.</p>'),
        ('What this site uses', '<p>We keep this deliberately minimal.</p><ul><li><strong>The site itself</strong>: sets no cookies of its own. Our fonts and files are served from this site, not from third parties.</li><li><strong>Analytics</strong>: we use Google Analytics to understand which pages are visited and how people find us. It sets its own cookies in your browser, named <code>_ga</code> and <code>_ga_&hellip;</code>, which last up to two years, and it sends Google information about your visit: the pages you view, the site or search that brought you here, your approximate location based on your IP address, and your device and browser. Google processes this on our behalf. We have not turned on Google&rsquo;s advertising features or cross-site signals, so this is not used to build advertising profiles about you.</li><li><strong>Sign-in security check</strong>: when you sign in or sign up, Cloudflare Turnstile runs a check that the request comes from a person, not a bot. Cloudflare processes your IP address and browser information for this check, and may use a cookie or similar technology to do so. Cloudflare&rsquo;s own notices govern this.</li><li><strong>Scheduling and payment</strong>: when online booking and payment go live, our providers will set their own cookies when you use them. Their cookie notices govern those.</li></ul>'),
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


def _guide_paths():
    from guides import SLUG
    return [f'resources/{s}' for s in SLUG.values()]


def build_all():
    not_found()
    home(); how_it_works(); services(); academy(); ai(); pricing(); ai_case_practice(); ai_start(); ai_stories(); ai_fit_interview(); ai_report(); ai_reports(); ai_account(); ai_admin(); ai_maths(); ai_learn(); ai_readiness(); coaches(); about(); resources(); book(); see_mada(); legal_pages(); thank_you()
    root_files()
    return ['', 'how-it-works', 'expert', 'academy', 'ai', 'pricing', 'ai/case-practice', 'ai/case-practice/start', 'ai/stories', 'ai/fit-interview', 'ai/report', 'ai/reports', 'ai/account', 'ai/readiness', 'coaches', 'about', 'resources', *_guide_paths(), 'book', 'see-mada', 'see-mada/sample-report',
            'privacy', 'terms', 'refunds', 'cookies', 'thank-you', '404']


def root_files():
    import os
    from build import ROOT
    from guides import SLUG, UPDATED as GUIDES_UPDATED
    GUIDE_SLUGS = list(SLUG.values())
    # Every public page, with the date its content last actually changed. Keep these honest: a sitemap that claims
    # everything changed today is ignored. Update a page's date when you change what it says.
    pages_ = [('', '2027-01-02'), ('how-it-works/', '2027-01-02'), ('expert/', '2027-01-02'),
              ('academy/', '2026-12-31'), ('ai/', '2026-12-31'), ('ai/readiness/', '2027-01-02'), ('pricing/', '2026-12-31'), ('coaches/', '2026-12-05'),
              ('about/', '2027-01-02'), ('see-mada/', '2027-01-02'), ('see-mada/sample-report/', '2027-01-02'), ('resources/', '2027-01-02'), *((f'resources/{s}/', GUIDES_UPDATED) for s in GUIDE_SLUGS), ('book/', '2027-01-02'),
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
