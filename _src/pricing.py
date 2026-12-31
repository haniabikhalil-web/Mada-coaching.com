"""The one place the website's Mada AI prices and allowances are written (agreed 20 Dec 2026).

Everything customer-facing reads from here: the pricing cards, the Mada AI and pricing pages, the checkout page, My Mada, the
upgrade modal, the structured data and the terms. assets/js/pricing-data.js is generated from it by the build, so the scripts
never type a figure of their own.

The server charges and grants its own figures (mada-ai, supabase/functions/_shared/interview/prep.ts). tests/pricing_contract.json
is an identical copy of that repository's supabase/tests/pricing_contract.json and tests/pricing_contract_test.py fails the
build if this file and that one disagree. Change them together, with approval.

This module imports nothing from the site so config.py can read it.
"""

# All payments are one-time and in US dollars. Nothing renews.
CURRENCY = 'USD'

# id: price, access days, interviews, Nour live voice minutes, expert coaching sessions.
# depth: how far reports and progress go. The server decides it (mada-ai, interview/depth.ts); it is here so the pages can describe it.
PASSES = {
    'academy90': dict(id='academy90', name='Academy Pass', short='Academy', price=99, days=90, interviews=15, nour_minutes=120, coach_sessions=0, depth='standard',
                      cta='Get the Academy Pass', blurb='Learn the fundamentals and put them into practice.'),
    'pro90': dict(id='pro90', name='Pro Pass', short='Pro', price=199, days=90, interviews=40, nour_minutes=240, coach_sessions=0, depth='advanced',
                  cta='Get the Pro Pass', blurb='Practise intensively, understand your weaknesses and master your interview performance.', recommended=True),
    'pro_coach90': dict(id='pro_coach90', name='Pro Pass + Expert Coaching', short='Pro + Expert Coaching', price=499, days=90, interviews=40, nour_minutes=240, coach_sessions=2, depth='advanced',
                        cta='Get Pro + Expert Coaching', blurb='Practise as much as you need, then have a consultant tell you what a real interviewer would.'),
}
# What an old link or an email may still ask for, and the pass that took its place. Whoever bought an old pass keeps it (My Mada shows its own name).
REPLACED = {'pass30': 'academy90', 'pass90': 'pro90', 'coach90': 'pro_coach90', 'unlimited90': 'pro90'}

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

# The Academy and Pro comparison, in the order it is read. Only what works today may be listed here: a planned feature is added on the day it is live.
# (what, Academy, Pro). True and False are drawn as a tick and a dash.
COMPARE = (
    ('Access', '90 days', '90 days'),
    ('AI mock interviews, case or fit', '15', '40'),
    ('Scored report after each interview', True, True),
    ('What you missed and a stronger answer, for every skill', True, True),
    ('Live voice with Nour', '2 hours', '4 hours'),
    ('Mada Academy: every lesson, video and exercise', True, True),
    ('Story coaching and case maths drills', True, True),
    ('Score history across your interviews', True, True),
    ('Improvement plan: your priorities in order, with an exercise for each', False, True),
    ('Progress by skill, first interview to latest', False, True),
    ('How you compare with other candidates', False, True),
    ('Which type of case to practise next, and why', False, True),
)


def hours(minutes):
    """120 -> '2 hours', 60 -> '1 hour', 90 -> '1.5 hours'."""
    h = minutes / 60
    n = int(h) if h == int(h) else round(h, 1)
    return f'{n} hour' + ('' if n == 1 else 's')


def pass_list():
    return [PASSES[k] for k in ('academy90', 'pro90', 'pro_coach90')]


def ai_passes():
    """The two sold as Mada AI on its own."""
    return [p for p in pass_list() if not p['coach_sessions']]


def bundle():
    return PASSES['pro_coach90']


def bundle_separately():
    """What the bundle's parts cost on their own: the Pro Pass and each session as the add-on it can be bought as."""
    return PASSES['pro90']['price'] + bundle()['coach_sessions'] * ADDONS['coach_session']['price']


def addon_list():
    return [ADDONS[k] for k in ('interviews5', 'interviews10', 'hour', 'coach_session')]


def lowest_pass_price():
    return min(p['price'] for p in PASSES.values())


def js_data():
    """The figures the browser needs, as plain data. Written to assets/js/pricing-data.js by the build."""
    return dict(
        currency=CURRENCY,
        passes={k: dict(name=v['name'], short=v['short'], price=v['price'], days=v['days'], interviews=v['interviews'],
                        nourMinutes=v['nour_minutes'], coachSessions=v['coach_sessions'], depth=v['depth'], cta=v['cta']) for k, v in PASSES.items()},
        order=[p['id'] for p in pass_list()],
        replaced=REPLACED,
        addons={k: dict(name=v['name'], price=v['price'], interviews=v['interviews'], nourMinutes=v['nour_minutes'], coachSessions=v['coach_sessions'])
                for k, v in ADDONS.items()},
        coachSessionValidDays=COACH_SESSION_VALID_DAYS,
        coachCancelNoticeHours=COACH_CANCEL_NOTICE_HOURS,
        free=dict(interviews=FREE['interviews'], academyLessons=FREE['academy_lessons'], stories=FREE['stories']),
    )
