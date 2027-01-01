"""Site-wide settings. Edit here, then run:  python _src/build.py"""

DOMAIN = 'mada-coaching.com'
EMAIL = 'hello@mada-coaching.com'
VERSION = '214'   # bump to force browsers to reload CSS/JS after changes

GA_ID = 'G-0JW66CX0T1'   # Google Analytics 4 measurement ID

# Online booking links. Single sessions and packages: TidyCal (TidyCal collects payment via Stripe).
# CV Review (async) and Mentorship membership: TidyCal booking types.
# While a value is None, the button opens a pre-filled email to EMAIL instead.
# Retired 5 Dec 2026 and folded into other offerings: cv-linkedin and cv-review (now part of career-strategy) and
# offer (now part of mock). Archive those TidyCal booking types rather than deleting them, so past bookings keep their history.
BOOKING = {
    'intro': 'https://tidycal.com/mada-coaching/intro-call',   # free 20-min intro call
    'career-strategy': 'https://tidycal.com/mada-coaching/career-strategy',
    'apply-network': 'https://tidycal.com/mada-coaching/application-networking',
    'mock': 'https://tidycal.com/mada-coaching/mock-interview',
    'mock-4': 'https://tidycal.com/mada-coaching/mock-interview-4-pack',
    'progress-session': 'https://tidycal.com/mada-coaching/progress-session',
    'membership': 'https://tidycal.com/mada-coaching/mentorship',
    'full-journey': 'https://tidycal.com/mada-coaching/full-journey',
}

# AI case practice (ai/case-practice/). While AI_PRACTICE_LIVE is False the interviewer page is
# informational and Tatiana's button opens a waitlist email. Flip to True only after the voice
# session, payment and report flow are built and tested end to end.
AI_PRACTICE_LIVE = True
AI_PRACTICE_PRICE_USD = 19   # one AI interview. Must match SINGLE_INTERVIEW_CENTS in mada-ai.
FREE_FIRST_LIVE = True      # The first AI case interview is free (one per account, limited places per day). Set False to hide the free-interview wording; also set the FREE_FIRST_DAILY_LIMIT secret to 0.
# Mada Academy and the Essential, Pro and Complete passes: one payment, 90 days, no renewal. The figures live in _src/pricing.py (the only place they are typed) and are tested against
# the backend's PREP_PLANS (mada-ai, interview/prep.ts) by tests/pricing_contract_test.py. The server charges and grants its own.
import pricing as _PR
ACADEMY_PRICE_USD = _PR.PASSES['academy90']['price']
ESSENTIAL_PRICE_USD = _PR.PASSES['essential90']['price']
PRO_PRICE_USD = _PR.PASSES['pro90']['price']
PREP_COACH_LIVE = True     # The coach bundle: coaches agreed the rate (17 Dec). Turn off together with COACH_BUNDLE_ON_SALE in mada-ai.
# Retired 20 Dec 2026: the Unlimited Prep Pass and the single $19 interview are no longer sold (mada-ai: UNLIMITED_ON_SALE and SINGLE_INTERVIEW_ON_SALE are false).
# AI_PRACTICE_PRICE_USD stays only so older code that formats it keeps building; nothing on the site offers it.

# Mada AI maths drills (ai/maths/). While MATHS_PAID_LIVE is False the page is the open, free practice page (unlinked,
# hidden from search). Flip to True only after the backend is deployed and the Stripe price, webhook events and
# customer portal are set up and tested: then visitors sign in; the drills are part of Mada Academy and of every bundle.
MATHS_PAID_LIVE = True

# Mada AI Introduction to Case Solving (ai/learn/). Modules 1 and 2 are free with sign-in; the rest comes with Mada Academy or any bundle.
# Flip to True only after the learn-state and learn-tutor functions and the learn_* migration are deployed.
LEARN_LIVE = True      # the course works at /ai/learn/ (noindex, not in the sitemap)
READINESS_LIVE = True     # the assessment works at /ai/readiness/ (noindex, not in the sitemap)
READINESS_LISTED = True   # adds the journey section and "Assess my readiness" button on /ai/ (listed 15 Nov at Hani's go-ahead)
LEARN_LISTED = True    # Academy listed on /ai/ and elsewhere (15 Nov, at Hani's go-ahead)
# The voice coach on each module ("Talk it through"). Needs the learn-voice and learn-voice-lesson functions deployed, the coach agent created in
# ElevenLabs with ELEVENLABS_LEARN_COACH_AGENT_ID set, and the recording notice added to the Privacy page. Keep False until all three are done.
LEARN_VOICE_LIVE = True
LEARN_VOICE_PUBLIC = True  # True: Talk with Nour shows to every signed-in learner. False: only on the private link /ai/learn/?coach=nour.

# Fit interview preparation: Craft Your Stories with Nour (ai/stories/) and the Fit Interview (ai/fit-interview/).
# FIT_PREP_LIVE builds the two pages (noindex and linked from nowhere) so they can be tried on the live site. It needs the
# `stories` function and the fit migration deployed. Fit interviews also need the fit interviewer agent in ElevenLabs and the
# ELEVENLABS_FIT_AGENT_ID secret (mada-ai docs/fit-interviewer-agent.md). Set a LISTED flag to True to show that one to
# candidates: links, My Mada tiles, page copy and the matching privacy wording.
FIT_PREP_LIVE = True
STORIES_LISTED = True     # Craft Your Stories with Nour, shown on the Academy page and in My Mada
FIT_LISTED = True         # the Fit Interview, shown on the Mada AI Interviews page and in My Mada

# Product previews (/see-mada/). Real recordings only. Each demo stays None, and nothing is drawn for it, until its file exists:
# dict(src='video/<file>.mp4', poster='video/<file>.jpg', captions='video/<file>.vtt', seconds=75). Put the files in assets/video/ (25 MB at most).
SAMPLE_VIDEO = dict(src='video/academy-sample.mp4', poster='video/academy-sample.jpg', captions=None, seconds=80)   # the opening of Video 32
DEMO_ACADEMY = None      # 60 to 90 seconds: a lesson, a video, an exercise, Nour
DEMO_INTERVIEW = None    # a short exchange with an interviewer

# Mada AI interview reports (ai/report/). Both values are public by design (the publishable key is
# meant for browsers). Leave the key as None until the Phase A functions are deployed: the report
# page then shows "not available yet" and makes no network calls. Never put a secret key here.
SUPABASE_URL = 'https://gjijobwtergfgeaaildq.supabase.co'
SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_bQyU2LHpTxWVnqBN1eMoNA_LBozNVx6'
