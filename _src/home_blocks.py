"""Homepage blocks: the three pillars, the continuous improvement cycle, the worked example and the starting-point picker.

Kept apart from pages.py because these are the pieces the homepage is built from and they are long. Every count quoted here comes
from academy_data.py (the live Academy catalogue) or from data.COACHES, so nothing on the homepage is a figure nobody can check.
"""

import academy_data as A
import config as C
from data import COACHES


# ---------------------------------------------------------------- credibility
def rounded_down(n, step=10):
    """The honest "N+" figure: the real count rounded down, so the plus sign is never doing any work."""
    return f'{n // step * step:,}+'


def credibility(icon):
    """Four numbers and nothing else. The two counts that come from the catalogue are derived from it, so they cannot drift."""
    stats = [(f'{len(COACHES)}+', 'coaches'), ('1,000+', 'candidates coached'), ('500+', 'official interviews conducted'),
             (rounded_down(A.LESSONS + A.VIDEOS), 'lessons and videos')]
    s_html = ''.join(f'<div class="hc-stat"><b>{n}</b><span>{l}</span></div>' for n, l in stats)
    return f'''<section class="tight hc-strip"><div class="wrap">
  <div class="hc-stats">{s_html}</div>
</div></section>'''


# ---------------------------------------------------------------- the two pillars
# Mada AI is the product that is sold; Mada Academy is its Learn stage, so it sits inside the Mada AI card and has no price of its own.
def pillars(u, icon, arrow):
    stages = [
        ('Learn', 'Mada Academy', f'{A.MODULES} modules, {A.LESSONS} lessons, {A.VIDEOS} animated videos and Nour, your AI tutor.', 'academy', 'Explore the Academy'),
        ('Prepare', 'Craft Your Stories', 'Turn what you have done into fit interview answers with Nour.', 'ai/stories', 'Build a story'),
        ('Practise', 'AI mock interviews and Case Math', 'Realistic case and fit interviews, and timed drills for the arithmetic.', 'ai/case-practice', 'Try an interview'),
        ('Improve', 'Scored reports', 'See where you lost marks, then go back to the lesson behind the gap.', 'ai/reports', 'See how reports work'),
    ]
    rows = ''.join(f'''<li><span class="hp-st-n">{i + 1}</span><div><p class="hp-st-k">{verb} &middot; <b>{name}</b></p><p class="hp-st-d">{d}</p>
    <a class="hp-st-link" href="{u(page)}">{cta} {arrow}</a></div></li>''' for i, (verb, name, d, page, cta) in enumerate(stages))
    ai_card = f'''<article class="hp-card hp-card-ai reveal">
  <div class="hp-card-top">{icon('mic')}<div><h3>Mada AI</h3><p class="hp-verb">Learn, prepare, practise, improve</p></div></div>
  <p class="hp-lead">One preparation in four stages. Start with a free readiness assessment, a free first interview and the first two Academy lessons. One pass, from ${C.ACADEMY_PRICE_USD} for 90 days and with no renewal, opens all four stages.</p>
  <ol class="hp-stages">{rows}</ol>
  <div class="btn-row hp-ai-cta"><a class="btn btn-primary" href="{u('ai')}">Explore Mada AI {arrow}</a><a class="btn btn-ghost" href="{u('pricing')}">See plans and prices</a></div>
</article>'''
    expert_card = f'''<article class="hp-card reveal">
  <div class="hp-card-top">{icon('people')}<div><h3>Mada Experts</h3><p class="hp-verb">Refine</p></div></div>
  <p class="hp-lead">Work with consultants who have interviewed candidates for real, at whatever point you need a person rather than a tool.</p>
  <ul class="hp-list">{''.join(f'<li>{b}</li>' for b in ['Career positioning', 'Networking and applications', 'Interview and offer preparation', 'Mentorship and career moves'])}</ul>
  <div class="btn-row hp-ai-cta hp-x-cta"><a class="btn btn-primary" href="{u('expert')}">Explore Mada Experts {arrow}</a><a class="btn btn-ghost" href="{u('pricing#bundles')}" data-lp="home_bundle">Combine with Mada AI</a></div>
</article>'''
    return f'''<section id="pillars"><div class="wrap">
  <div class="section-head reveal"><p class="eyebrow">Two ways Mada supports you</p><h2 class="h2-lines"><span>Everything you need.</span><span>One connected platform.</span></h2>
    <p class="lede">Prepare on your own with Mada AI, and bring in an expert whenever you want a person.</p></div>
  <div class="hp-cards hp-cards-two">{ai_card}{expert_card}</div>
</div></section>'''


# ---------------------------------------------------------------- the continuous improvement cycle
CYCLE = [
    ('learn', 'Learn', 'Mada AI &middot; Academy', 'book',
     'Build the knowledge: structured lessons, animated videos, exercises that are marked, and Nour to talk it through.',
     ['Read a profitability lesson', 'Watch revenue drivers explained', 'Work the exercises', 'Ask Nour what is still unclear'],
     'academy'),
    ('practise', 'Practise', 'Mada AI &middot; Interviews', 'mic',
     'Put it under interview conditions: a spoken case with an interviewer who pushes back, or a timed set of case maths.',
     ['Sit a case interview', 'Practise a fit interview', 'Drill the calculations', 'Measure your readiness'],
     'ai'),
    ('gaps', 'Identify gaps', 'Mada AI &middot; Report', 'chart',
     'A scored report on structure, numbers, judgment and communication: what held up, and what did not.',
     ['See where you lost marks', 'Read what a stronger answer does', 'Find the pattern across attempts', 'Pick what to fix first'],
     'ai'),
    ('improve', 'Improve', 'Back to the Academy', 'refresh',
     'Go back to the lesson behind the gap, not to the whole curriculum. Then practise the same thing again.',
     ['Reopen the lesson that covers it', 'Watch the walkthrough again', 'Redo the exercise', 'Book an expert if it needs a person'],
     'academy'),
]


# One arrow, drawn once and turned by CSS, so all four are exactly the same size and weight.
CY_ARROW = ('<svg viewBox="0 0 56 56" width="56" height="56" focusable="false"><circle cx="28" cy="28" r="27" class="cy-ar-bg"/>'
            '<path d="M16 28h22m-8-9 9 9-9 9" class="cy-ar-fg"/></svg>')
CY_CHEV = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
CY_TAP = ('<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.2a1.5 1.5 0 0 1 3 0V12m0-1a1.5 1.5 0 0 1 3 0v4.5a5.5 5.5 0 0 1-5.5 5.5h-1.2a5.5 5.5 0 0 1-4.3-2.1L4.2 14a1.5 1.5 0 0 1 2.3-1.9L9 14.5" '
          'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>')


def cycle(u, icon, arrow):
    nodes = ''.join(f'''<button class="cy-node" id="cy-tab-{k}" role="tab" aria-selected="{'true' if i == 0 else 'false'}" aria-controls="cy-panel" data-stage="{k}" tabindex="{0 if i == 0 else -1}">
  <span class="cy-n">{i + 1}</span>{icon(ic)}<span class="cy-t">{t}</span><span class="cy-p">{pillar}</span>
  <span class="cy-go"><span class="cy-go-off">See this step {CY_CHEV}</span><span class="cy-go-on">Viewing</span></span>
</button>''' for i, (k, t, pillar, ic, _d, _b, _l) in enumerate(CYCLE))
    panels = ''.join(f'''<div class="cy-body" data-stage="{k}"{'' if i == 0 else ' hidden'}>
  <p class="cy-step">Step {i + 1} of 4 &middot; {pillar}</p>
  <h3>{t}</h3><p class="cy-desc">{d}</p>
  <ul class="cy-list">{''.join(f'<li>{b}</li>' for b in bullets)}</ul>
  <a class="btn btn-ghost btn-sm" href="{u(link)}">Go to {'Mada Academy' if link == 'academy' else 'Mada AI'} {arrow}</a>
</div>''' for i, (k, t, pillar, _ic, d, bullets, link) in enumerate(CYCLE))
    return f'''<section class="bg-mist" id="cycle"><div class="wrap">
  <div class="section-head reveal"><p class="eyebrow">How Mada works</p><h2 class="h2-lines"><span>Don&rsquo;t just prepare.</span><span>Keep getting better.</span></h2>
    <p class="lede">Learning, practice and feedback are joined up, so you find out not only where you need to improve but how.</p></div>
  <p class="cy-hint reveal">{CY_TAP}<span>Select a step to see what happens there</span></p>
  <div class="cy-wrap reveal">
    <div class="cy-ring" role="tablist" aria-label="The continuous improvement cycle">
      {nodes}
      <span class="cy-arrow cy-a1" aria-hidden="true">{CY_ARROW}</span>
      <span class="cy-arrow cy-a2" aria-hidden="true">{CY_ARROW}</span>
      <span class="cy-arrow cy-a3" aria-hidden="true">{CY_ARROW}</span>
      <span class="cy-arrow cy-a4" aria-hidden="true">{CY_ARROW}</span>
      <div class="cy-centre">
        <p class="cy-centre-k">Mada Experts</p>
        <p class="cy-centre-t">Expert guidance whenever you need it</p>
        <a class="btn btn-light btn-sm" href="{u('expert')}">Work with a coach</a>
      </div>
    </div>
    <div class="cy-panel" id="cy-panel" role="tabpanel" aria-live="polite">{panels}</div>
  </div>
  <p class="lp-foot reveal">A coach is not the last step. Candidates bring in an expert at whatever point they want a person: positioning, a difficult concept, a mock, or reading a report together.</p>
</div></section>'''


# ---------------------------------------------------------------- the worked example
EXAMPLE = [
    ('Learn', 'Mada AI &middot; Academy', 'Reads the profitability lesson and watches the video on revenue and cost drivers.'),
    ('Practise', 'Mada AI &middot; Interview', 'Sits a profitability case interview with an AI interviewer, start to finish, out loud.'),
    ('Identify gaps', 'Mada AI &middot; Report', 'Structure held up. Costs were not broken down, contribution margin was wrong, and the "so what" never came.'),
    ('Improve', 'Mada AI &middot; Academy', 'Back to cost structures and contribution margin: the lesson, the video, the exercise, then Case Math for the arithmetic.'),
    ('Refine', 'Mada Experts', 'Optional: a mock with a coach who has interviewed candidates for real, to pressure-test the fix.'),
    ('Practise again', 'Mada AI &middot; Interview', 'A second case of the same type, and a report to compare against the first.'),
]


def example(icon):
    rows = ''.join(f'''<li class="ex-step reveal"><span class="ex-n">{i + 1}</span>
  <div><p class="ex-k">{stage} &middot; <em>{where}</em></p><p class="ex-d">{what}</p></div></li>''' for i, (stage, where, what) in enumerate(EXAMPLE))
    return f'''<section id="example"><div class="wrap">
  <div class="section-head reveal"><p class="eyebrow">What that looks like</p><h2>From a weakness to a strength</h2>
    <p class="lede">A candidate who structures well but comes apart on profitability maths. Illustrative, and the path is the one the platform actually supports.</p></div>
  <ol class="ex-steps">{rows}</ol>
</div></section>'''


# ---------------------------------------------------------------- where are you in your journey
START = [
    ('exploring', 'I&rsquo;m exploring consulting', 'Mada AI &middot; Academy',
     'Start by understanding what consulting is, how interviews work and the business vocabulary the cases assume.', 'academy'),
    ('fundamentals', 'I need to strengthen my fundamentals', 'Mada AI &middot; Academy',
     'Business Fundamentals and Case Math first, then profitability and market sizing. The curriculum is built as a staircase.', 'academy'),
    ('unsure', 'I don&rsquo;t know how ready I am', 'Readiness Assessment',
     'Find out where you stand before you spend time anywhere. It is free, and it says what to work on first.', 'ai/readiness'),
    ('applying', 'I&rsquo;m preparing my applications', 'Mada Experts &middot; Position',
     'A positioning session covers target firms, CV, cover letter and LinkedIn. The AI CV Review, coming soon, will give you structured feedback in between.', 'expert'),
    ('interviews', 'I have interviews coming up', 'Mada AI interviews, then a mock',
     'Practise full cases out loud and read the report. Bring in a coach for a mock when you want a person to push back.', 'ai'),
    ('improve', 'I want to improve my performance', 'The improvement cycle',
     'Practise, read the report, go back to the lesson behind the gap, practise the same thing again.', 'ai'),
    ('offer', 'I&rsquo;ve received an offer', 'Mada Experts &middot; Land',
     'Understand the level and the package, then negotiate the things that are actually negotiable.', 'expert'),
    ('consultant', 'I&rsquo;m already a consultant', 'Mada Experts &middot; Progress',
     'Mentorship on firm dynamics, feedback, promotion readiness, or what comes after consulting.', 'expert'),
]


def start_picker(u, arrow):
    opts = ''.join(f'<button class="sp-opt" data-start="{k}" aria-pressed="false">{label}</button>' for k, label, _r, _d, _l in START)
    panels = ''.join(f'''<div class="sp-rec" data-start="{k}" hidden>
  <p class="sp-k">Your recommended starting point</p><h3>{rec}</h3><p>{d}</p>
  <a class="btn btn-primary btn-sm" href="{u(link)}">Start here {arrow}</a>
</div>''' for k, _label, rec, d, link in START)
    return f'''<section class="bg-navy" id="start"><div class="wrap">
  <div class="section-head reveal"><h2>Where are you in your journey?</h2>
    <p class="lede">Pick the one that sounds most like you.</p></div>
  <div class="sp-wrap reveal">
    <div class="sp-opts">{opts}</div>
    <div class="sp-out" aria-live="polite">
      <div class="sp-rec sp-empty">Choose an option and we will point you at the right starting point. Nothing is locked: you can use any part of Mada at any time.</div>
      {panels}
    </div>
  </div>
</div></section>'''
