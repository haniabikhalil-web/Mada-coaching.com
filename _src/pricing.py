"""The one place the website's Mada AI prices and allowances are written (agreed 20 Dec 2026).

Everything customer-facing reads from here: the pricing cards, the product and pricing pages, the checkout page, My Mada, the
upgrade modal, the structured data and the terms. assets/js/pricing-data.js is generated from it by the build, so the scripts
never type a figure of their own.

The server charges and grants its own figures (mada-ai, supabase/functions/_shared/interview/prep.ts). tests/pricing_contract.json
is an identical copy of that repository's supabase/tests/pricing_contract.json and tests/pricing_contract_test.py fails the
build if this file and that one disagree. Change them together, with approval.

This module imports nothing from the site so config.py can read it.
"""

# All payments are one-time and in US dollars. Nothing renews.
CURRENCY = 'USD'

# Three products (Mada Academy, Mada AI Interviews, Mada Experts) and what can be bought: Mada Academy on its own, or a pass with both online products.
# Mada AI Interviews is not sold alone (Hani, 31 Dec 2026).
#
# PRO_ON_SALE: on sale since 31 Dec 2026 (Hani), listing only what works. False shows it as coming soon. Change it together with
# PRO_ON_SALE in the backend (interview/prep.ts) and "on_sale" in both copies of pricing_contract.json: the badge, the buttons, the saving
# on Complete and the upgrade dialog all follow from it.
PRO_ON_SALE = True
# id: price, access days, interviews, Nour live voice minutes, expert coaching sessions.
# opens: academy and maths are Mada Academy; mocks and stories are Mada AI Interviews. The server decides access (mada-ai, interview/prep.ts).
# depth: how far reports and progress go. The server decides it too (interview/depth.ts); both are here so the pages can describe them.
# lines: what the checkout page lists. Only what works today.
_BOTH = ('academy', 'maths', 'mocks', 'stories')
PASSES = {
    'essential90': dict(id='essential90', name='Essential Pass', short='Essential', price=99, days=90, interviews=15, nour_minutes=120, coach_sessions=0, depth='standard', opens=_BOTH, recommended=not PRO_ON_SALE,
                        cta='Get Essential', blurb='Build your foundations and put them into practice.', made_of='Mada Academy + Mada AI Interviews',
                        lines=('Full Mada Academy, with case maths drills.', '15 AI mock interviews, case or fit, with a report for each.', 'Craft Your Stories, and 2 hours of live voice with Nour.')),
    'pro90': dict(id='pro90', name='Pro Pass', short='Pro', price=199, days=90, interviews=40, nour_minutes=240, coach_sessions=0, depth='advanced', opens=_BOTH, recommended=PRO_ON_SALE, on_sale=PRO_ON_SALE,
                  cta='Get Pro', blurb='Master your interview performance through intensive practice and advanced analytics.', made_of='Mada Academy + Mada AI Interviews',
                  lines=('Everything in the Essential Pass.', '40 AI mock interviews in total, with a detailed report for each.', 'An improvement plan in every report, and your progress by skill.', '4 hours of live voice with Nour in total.')),
    'complete90': dict(id='complete90', name='Complete Pass', short='Complete', price=499, days=90, interviews=40, nour_minutes=240, coach_sessions=2, depth='advanced', opens=_BOTH,
                       cta='Get Complete', blurb='Combine technology-enabled preparation with personalised expert guidance.', made_of='Mada Academy + Mada AI Interviews + Mada Experts',
                       lines=('Full Mada Academy, with case maths drills, and Craft Your Stories.', '40 AI mock interviews, with a detailed report for each.', 'An improvement plan in every report, and your progress by skill.', '4 hours of live voice with Nour.', '2 one-to-one sessions of 60 minutes with a Mada expert. Request them from My Mada after paying.')),
    'academy90': dict(id='academy90', name='Mada Academy', short='Academy', price=59, days=90, interviews=0, nour_minutes=60, coach_sessions=0, depth='standard', opens=('academy', 'maths'),
                      cta='Get Mada Academy', blurb='Learn the skills.', lines=('Every lesson, video and marked exercise.', 'Case maths drills.', '1 hour of live voice with Nour, your tutor.')),
}
BUNDLES = ('essential90', 'pro90', 'complete90')
SOLO = ('academy90',)
# What an old link or an email may still ask for, and what took its place. Whoever bought an old pass keeps it (My Mada shows its own name).
REPLACED = {'pass30': 'essential90', 'pass90': 'pro90' if PRO_ON_SALE else 'essential90', 'coach90': 'complete90', 'unlimited90': 'pro90' if PRO_ON_SALE else 'essential90'}
# What the upgrade dialog offers, by the moment it opens at: never something that would not open the thing the person just asked for.
OFFERS = {
    'academy_lesson': ('academy90', 'essential90', 'pro90'),
    'academy_from_report': ('academy90', 'essential90', 'pro90'),
    'second_story': ('essential90', 'pro90', 'complete90'),
    # After the free interview, and on its locked choices: the Essential Pass alone (Hani, 31 Dec 2026). "Compare everything" leads to the rest.
    'free_report': ('essential90',),
    'free_choice': ('essential90',),
    'pass_ended': ('essential90', 'pro90', 'complete90'),
    'pro_report': ('pro90', 'complete90'),
}

# Bought from My Mada or a limit screen while a pass is running. They never extend a pass: they end with it.
# (Coaching sessions stay usable for COACH_SESSION_VALID_DAYS after purchase, even after the pass has ended.)
ADDONS = {
    'interviews5': dict(id='interviews5', name='5 AI mock interviews', price=29, interviews=5, nour_minutes=0, coach_sessions=0),
    'interviews10': dict(id='interviews10', name='10 AI mock interviews', price=49, interviews=10, nour_minutes=0, coach_sessions=0),
    'hour': dict(id='hour', name='1 hour with Nour', price=19, interviews=0, nour_minutes=60, coach_sessions=0),
    'coach_session': dict(id='coach_session', name='1 expert coaching session', price=199, interviews=0, nour_minutes=0, coach_sessions=1),
}

COACH_SESSION_VALID_DAYS = 180
COACH_CANCEL_NOTICE_HOURS = 24

# The free start. Nothing is charged and nothing is asked for beyond an account.
FREE = dict(interviews=1, reports=1, academy_lessons=2, stories=1)

# Everything side by side, in the order it is read, under short headings. SOON marks what is being built: it is drawn as "Soon", never as a tick,
# and those rows disappear when the Pro Pass goes on sale, because a pass on sale only lists what works.
# (heading, ((what, Academy, Essential, Pro, Complete), ...)). True and False are drawn as a tick and a dash.
SOON = 'soon'
COMPARE_COLS = ('academy90', 'essential90', 'pro90', 'complete90')
COMPARE = (
    ('Access and payment', (
        ('Access', *('90 days',) * 4),
        ('Payment', *('Once',) * 4))),
    ('Learn, with Mada Academy', (
        ('Every lesson, video and exercise', True, True, True, True),
        ('Case maths drills', True, True, True, True),
        ('Live voice with Nour', '1 hour', '2 hours', '4 hours', '4 hours'))),
    ('Practise, with Mada AI Interviews', (
        ('AI mock interviews, case or fit', False, '15', '40', '40'),
        ('Craft Your Stories and your story library', False, True, True, True))),
    ('Improve, from your reports', (
        ('Scored report after each interview', False, True, True, True),
        ('Lessons to study, named in each report', False, True, True, True),
        ('Score history across your interviews', False, True, True, True),
        ('Improvement plan in each report', False, False, True, True),
        ('Progress by skill, and which case to practise next', False, False, True, True),
        *(() if PRO_ON_SALE else (
            ('Interview review, moment by moment', False, False, SOON, SOON),
            ('Retry a weak moment', False, False, SOON, SOON),
            ('How you compare with other candidates', False, False, SOON, SOON))))),
    ('Get coached, with Mada Experts', (
        ('One-to-one expert sessions, 60 minutes', False, False, False, '2'),)),
)
# The same facts in a few words, for the compact offers under each product page's hero. (label, Academy, Essential, Pro, Complete); None: not included.
FACTS = (
    ('Mada Academy', 'Everything', 'Everything', 'Everything', 'Everything'),
    ('AI interviews', None, '15', '40', '40'),
    ('Reports', None, 'Scored', 'Detailed, with a plan', 'Detailed, with a plan'),
    ('Voice with Nour', '1 hour', '2 hours', '4 hours', '4 hours'),
    ('Expert sessions', None, None, None, '2'),
)
# What a pass leaves out, said on its card so nobody finds out after paying.
NOT_INCLUDED = {
    'academy90': 'AI interviews, Craft Your Stories and expert sessions.',
    'essential90': 'Improvement plans, progress by skill and expert sessions.',
    'pro90': 'Expert sessions.',
    'complete90': None,
}
PAY_NOTE = 'One payment for 90 days. No automatic renewal.'


def hours(minutes):
    """120 -> '2 hours', 60 -> '1 hour', 90 -> '1.5 hours'."""
    h = minutes / 60
    n = int(h) if h == int(h) else round(h, 1)
    return f'{n} hour' + ('' if n == 1 else 's')


def pass_list():
    """Everything sold online for a fixed period: the three passes, then the Academy on its own. Includes Pro while it is coming soon (on_sale)."""
    return [PASSES[k] for k in BUNDLES + SOLO]


def on_sale(p):
    return p.get('on_sale', True)


def complete():
    return PASSES['complete90']


def apart(pid):
    """What a pass's parts cost on their own, or None when they cannot be bought that way. Complete: the Pro Pass and each session at the
    price it can be added for, so only while Pro is on sale. Never typed, so a saving shown is always a real one."""
    if pid == 'complete90' and on_sale(PASSES['pro90']):
        return PASSES['pro90']['price'] + PASSES[pid]['coach_sessions'] * ADDONS['coach_session']['price']
    return None


def addon_list():
    return [ADDONS[k] for k in ('interviews5', 'interviews10', 'hour', 'coach_session')]


def lowest_pass_price():
    return min(p['price'] for p in PASSES.values() if on_sale(p))


def js_data():
    """The figures the browser needs, as plain data. Written to assets/js/pricing-data.js by the build."""
    return dict(
        currency=CURRENCY,
        passes={k: dict(name=v['name'], short=v['short'], price=v['price'], days=v['days'], interviews=v['interviews'],
                        nourMinutes=v['nour_minutes'], coachSessions=v['coach_sessions'], depth=v['depth'], left=NOT_INCLUDED[k], opens=list(v['opens']), cta=v['cta'], lines=list(v['lines']), onSale=on_sale(v)) for k, v in PASSES.items()},
        order=[p['id'] for p in pass_list() if on_sale(p)],
        recommended=next(p['id'] for p in pass_list() if p.get('recommended')),
        replaced=REPLACED,
        offers={k: [i for i in v if on_sale(PASSES[i])] for k, v in OFFERS.items()},
        addons={k: dict(name=v['name'], price=v['price'], interviews=v['interviews'], nourMinutes=v['nour_minutes'], coachSessions=v['coach_sessions'])
                for k, v in ADDONS.items()},
        coachSessionValidDays=COACH_SESSION_VALID_DAYS,
        coachCancelNoticeHours=COACH_CANCEL_NOTICE_HOURS,
        free=dict(interviews=FREE['interviews'], academyLessons=FREE['academy_lessons'], stories=FREE['stories']),
    )
