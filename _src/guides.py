"""The guides: one page each, at /resources/<slug>/, and the list of them at /resources/.

The text lives in guides_data.py and is used as it is. This file adds what a page needs around it: an address, a title and description for search,
the next step that fits the subject, and three related guides. The old addresses (/resources/#guide-...) still work: assets/js/guides.js forwards them.
"""
import re

from guides_data import GUIDES

UPDATED = '2027-01-02'   # the day these pages were made; change a guide's own date in META when its text changes

# id -> (slug, title for search (60 at most), description (160 at most), next step, related ids)
# next step: one of NEXT below, chosen for what the reader of that guide is trying to do.
META = {
    'guide-consulting-interviews-in-dubai-and-saudi-arabia': ('consulting-interviews-dubai-saudi-arabia', 'Consulting interviews: Dubai, Saudi Arabia', 'What to expect in a consulting interview for a Dubai or Riyadh office, how to prepare for the case and the fit, and the questions about the region.', 'interview',
        ('guide-dubai-vs-riyadh-consulting-recruiting', 'guide-consulting-case-interview-preparation-plan', 'guide-fit-interview-questions-and-how-to-structure-answers')),
    'guide-how-to-write-a-consulting-cv-for-mbb-and-tier-2-firms': ('consulting-cv', 'How to write a consulting CV for MBB', 'What consulting screeners look for in a CV, how to write each bullet, and what changes between MBB and Tier 2 firms.', 'position',
        ('guide-networking-for-gcc-consulting-roles', 'guide-should-you-move-from-big-four-to-strategy-consulting', 'guide-consulting-case-interview-preparation-plan')),
    'guide-consulting-case-interview-preparation-plan': ('case-interview-preparation', 'Case interview preparation: a 6 to 8 week plan', 'A three-phase plan for consulting case interviews: foundations, practice with a partner and pressure-testing, and how to know you are ready.', 'academy',
        ('guide-consulting-interviews-in-dubai-and-saudi-arabia', 'guide-fit-interview-questions-and-how-to-structure-answers', 'guide-how-to-build-a-star-story-bank')),
    'guide-fit-interview-questions-and-how-to-structure-answers': ('fit-interview-questions', 'Consulting fit interview questions and answers', 'The fit questions consulting firms ask, a structure that works, and how to answer why consulting, why this firm and the follow-ups.', 'stories',
        ('guide-how-to-build-a-star-story-bank', 'guide-consulting-case-interview-preparation-plan', 'guide-consulting-interviews-in-dubai-and-saudi-arabia')),
    'guide-how-to-build-a-star-story-bank': ('star-story-bank', 'How to build a STAR story bank for consulting', 'Turn your experience into 12 to 15 STAR stories you can adapt to any fit question, in four steps, and test them before the interview.', 'stories',
        ('guide-fit-interview-questions-and-how-to-structure-answers', 'guide-how-to-write-a-consulting-cv-for-mbb-and-tier-2-firms', 'guide-consulting-case-interview-preparation-plan')),
    'guide-experienced-hire-consulting-recruiting-in-the-gcc': ('experienced-hire-consulting-middle-east', 'Experienced-hire consulting in the Middle East', 'How experienced-hire consulting recruiting works in the Middle East: how roles are filled, how to position your experience, and why level matters.', 'position',
        ('guide-should-you-move-from-big-four-to-strategy-consulting', 'guide-how-consulting-recruiting-works-in-saudi-arabia', 'guide-how-to-negotiate-a-gcc-offer')),
    'guide-how-consulting-recruiting-works-in-saudi-arabia': ('consulting-recruiting-saudi-arabia', 'Consulting recruiting in Saudi Arabia', 'Who is hiring consultants in Saudi Arabia, how graduates, experienced hires and returning Saudis get in, and what is different about Riyadh.', 'position',
        ('guide-consulting-interviews-in-dubai-and-saudi-arabia', 'guide-dubai-vs-riyadh-consulting-recruiting', 'guide-networking-for-gcc-consulting-roles')),
    'guide-dubai-vs-riyadh-consulting-recruiting': ('dubai-vs-riyadh-consulting', 'Dubai vs Riyadh consulting recruiting', 'How consulting offices in Dubai and Riyadh differ in clients, hiring and language, and three questions to help you choose where to apply.', 'readiness',
        ('guide-consulting-interviews-in-dubai-and-saudi-arabia', 'guide-how-consulting-recruiting-works-in-saudi-arabia', 'guide-networking-for-gcc-consulting-roles')),
    'guide-networking-for-gcc-consulting-roles': ('consulting-networking-middle-east', 'Consulting networking in the Middle East', 'Who to contact at consulting firms in the Middle East, what to write, what to ask, and how a conversation becomes a referral.', 'connect',
        ('guide-how-to-write-a-consulting-cv-for-mbb-and-tier-2-firms', 'guide-how-to-return-to-the-gcc-after-studying-abroad', 'guide-dubai-vs-riyadh-consulting-recruiting')),
    'guide-how-to-return-to-the-gcc-after-studying-abroad': ('return-to-middle-east-after-studying-abroad', 'Back to the Middle East after study abroad', 'Recruiting for a consulting office in the Middle East while you study elsewhere: timing, channels, your reason to return and the logistics.', 'readiness',
        ('guide-networking-for-gcc-consulting-roles', 'guide-dubai-vs-riyadh-consulting-recruiting', 'guide-consulting-interviews-in-dubai-and-saudi-arabia')),
    'guide-should-you-move-from-big-four-to-strategy-consulting': ('big-four-to-strategy-consulting', 'Moving from Big Four to strategy consulting', 'When the move from Big Four to strategy consulting makes sense, when to pause, and the gap most advisory candidates need to close.', 'academy',
        ('guide-experienced-hire-consulting-recruiting-in-the-gcc', 'guide-how-to-write-a-consulting-cv-for-mbb-and-tier-2-firms', 'guide-consulting-case-interview-preparation-plan')),
    'guide-your-first-90-days-in-consulting': ('first-90-days-in-consulting', 'Your first 90 days in consulting', 'What to focus on in each of your first three months as a consultant, and the one thing that gets new joiners into trouble.', 'mentor',
        ('guide-how-to-negotiate-a-gcc-offer', 'guide-should-you-move-from-big-four-to-strategy-consulting', 'guide-experienced-hire-consulting-recruiting-in-the-gcc')),
    'guide-how-to-negotiate-a-gcc-offer': ('negotiate-consulting-offer-middle-east', 'Negotiate a consulting offer in the Gulf', 'How Middle East offers are built, from basic salary to gratuity and allowances, three questions to answer first, and how to ask.', 'land',
        ('guide-your-first-90-days-in-consulting', 'guide-experienced-hire-consulting-recruiting-in-the-gcc', 'guide-dubai-vs-riyadh-consulting-recruiting')),
}

# (icon, title, one line, page, button, tracking name). Free first steps where there is one.
NEXT = {
    'interview': ('mic', 'Practise one out loud, free', 'A short case with an AI interviewer, and a scored report.', 'ai/case-practice/start', 'Start a free interview', 'interview'),
    'academy': ('book', 'Start with two free lessons', 'Mada Academy teaches the method step by step, with exercises that are marked.', 'ai/learn', 'Open the lessons', 'academy'),
    'stories': ('chat', 'Build your first story free', 'Nour asks the questions an interviewer would, and helps you shape the answer.', 'ai/stories', 'Build a story', 'stories'),
    'readiness': ('search', 'Find out where you stand', 'A free ten-minute check of your applications, cases and fit. No account needed.', 'ai/readiness', 'Take the assessment', 'readiness'),
    'position': ('people', 'Get your target list and CV right', 'One session with a consultant: which firms and level to aim for, and your CV reviewed live.', 'expert#position', 'See the session', 'position'),
    'connect': ('people', 'Plan who to contact', 'One session: a referral and outreach plan for each firm on your list.', 'expert#connect', 'See the session', 'connect'),
    'land': ('people', 'Talk the offer through', 'One session with a consultant on level, package and how to ask.', 'expert#land', 'See the session', 'land'),
    'mentor': ('people', 'Have someone outside the firm', 'Career Mentorship is one session a month with a consultant who has been there.', 'expert#membership', 'See Career Mentorship', 'mentor'),
}
NAMES = {'consulting': 'Interviews and applications', 'gcc': 'Recruiting in the Middle East', 'career': 'Your career in consulting'}
BY_ID = {g['id']: g for g in GUIDES}
SLUG = {k: v[0] for k, v in META.items()}


def minutes(g):
    """Reading time at 200 words a minute, from the text itself."""
    return max(1, round(len(re.sub(r'<[^>]+>', ' ', g['body']).split()) / 200))


def body_html(g, u):
    """The guide's own text. Its sections become the page's second level, and links to other guides go to their pages."""
    def link(m):
        t = m.group(1)
        if t.startswith('resources#guide-'):
            return u('resources/' + SLUG[t.split('#', 1)[1]])
        return u(t)
    h = re.sub(r'\{\{([^}]*)\}\}', link, g['body'])
    return h.replace('<h4>', '<h2>').replace('</h4>', '</h2>')


def card(g, u):
    slug, _t, desc, _n, _r = META[g['id']]
    return f'<li><a href="{u("resources/" + slug)}" data-lp="guide" data-lp-value="{slug}"><b>{g["title"]}</b><span>{desc}</span><em>{minutes(g)} min read</em></a></li>'


def hub(u):
    """Every guide, by subject."""
    return ''.join(
        f'<div class="guide-cat" data-cat="{cat}"><h2>{label}</h2><ul class="gd-list">{"".join(card(g, u) for g in GUIDES if g["cat"] == cat)}</ul></div>'
        for cat, label in NAMES.items())


def forwards():
    """Old anchor -> new folder, for assets/js/guides.js."""
    import json
    return json.dumps(SLUG, separators=(',', ':'))


def build(page, Ctx, SEO, icon):
    assert set(BY_ID) == set(META), 'every guide needs an address, and every address a guide'
    for gid, (slug, title, desc, nxt, related) in META.items():
        g, path = BY_ID[gid], 'resources/' + slug
        ctx = Ctx(path)
        u = ctx.url
        ic, nt, nd, href, cta, track = NEXT[nxt]
        rel = ''.join(card(BY_ID[r], u) for r in related)
        page(path, title, desc, f'''
<header class="subhero gd-hero"><div class="wrap">
  <p class="eyebrow"><a href="{u('resources')}">Guides</a></p>
  <h1>{g["title"]}</h1>
  <p class="gd-meta">{minutes(g)} min read</p>
</div></header>
<section><div class="wrap narrow">
  <article class="guide-body gd-body">{body_html(g, u)}</article>
  <div class="callout gd-next">{icon(ic)}<div class="callout-body"><h3>{nt}</h3><p>{nd}</p></div><div class="callout-act"><a class="btn btn-primary" href="{u(href)}" data-lp="next_{track}">{cta}</a></div></div>
  <h2 class="gd-h">Read next</h2>
  <ul class="gd-list">{rel}</ul>
  <p class="gd-all"><a href="{u('resources')}">All guides</a></p>
</div></section>''', ctx, ld=SEO.guide(path, g['title'], desc, UPDATED))
