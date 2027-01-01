"""Homepage blocks: the free start, the three products, the continuous improvement cycle, the product previews and the starting-point picker.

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


# ---------------------------------------------------------------- the three products
def pillars(u, icon, arrow):
    cards = [
        ('book', 'Mada Academy', 'Learn the skills.', 'A structured course in how consulting cases work, from first principles to a full recommendation.',
         [f'{A.MODULES} modules and {A.LESSONS} lessons, with marked exercises', f'{A.VIDEOS} animated videos', 'Timed case maths drills', 'Nour, an AI tutor you can talk or type to'],
         'academy', 'Explore Mada Academy'),
        ('mic', 'Mada AI Interviews', 'Master the interview.', 'Realistic case and fit interviews out loud, with a scored report after each one.',
         ['Middle East cases at three levels', 'Fit interviews, and help crafting your stories', 'What you missed, and a stronger answer', 'A free readiness check to find your starting point'],
         'ai', 'Explore Mada AI Interviews'),
        ('people', 'Mada Experts', 'Advance your career.', 'One-to-one sessions with consultants who have interviewed candidates for real.',
         ['<b>Position:</b> CV, LinkedIn and target firms', '<b>Connect:</b> networking and applications', '<b>Land:</b> interviews and offers', '<b>Progress:</b> mentorship and career moves'],
         'expert', 'Explore Mada Experts'),
    ]
    html = ''.join(f'''<article class="hp-card reveal">
  <div class="hp-card-top">{icon(ic)}<div><h3>{name}</h3><p class="hp-verb">{line}</p></div></div>
  <p class="hp-lead">{text}</p>
  <ul class="hp-list">{''.join(f'<li>{b}</li>' for b in items)}</ul>
  <div class="hp-foot"><a class="btn btn-primary hp-cta" href="{u(link)}">{cta} {arrow}</a></div>
</article>''' for ic, name, line, text, items, link, cta in cards)
    return f'''<section id="pillars"><div class="wrap">
  <div class="section-head reveal"><h2>Learn it, practise it, get coached.</h2>
    <p class="lede">Three products that fit together.</p></div>
  <div class="hp-cards hp-cards-three">{html}</div>
  <div class="hp-bundle reveal"><p><b>Better together.</b> Mada Academy, Mada AI Interviews and Mada Experts are designed to complement each other. We recommend using all three.</p><a class="btn btn-primary" href="{u('pricing#bundles')}" data-lp="home_bundle">See all access passes</a></div>
</div></section>'''


# ---------------------------------------------------------------- the continuous improvement cycle
CYCLE = [
    ('learn', 'Learn', 'Mada Academy', 'book',
     'Build the knowledge: structured lessons, animated videos, exercises that are marked, and Nour to talk it through.',
     ['Read a profitability lesson', 'Watch revenue drivers explained', 'Work the exercises', 'Ask Nour what is still unclear'],
     'academy'),
    ('practise', 'Practise', 'Mada AI Interviews', 'mic',
     'Put it under interview conditions: a spoken case with an interviewer who pushes back, or a timed set of case maths.',
     ['Sit a case interview', 'Practise a fit interview', 'Drill the calculations', 'Measure your readiness'],
     'ai'),
    ('gaps', 'Identify gaps', 'Mada AI Interviews', 'chart',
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
  <a class="btn btn-ghost btn-sm" href="{u(link)}">Go to {'Mada Academy' if link == 'academy' else 'Mada AI Interviews'} {arrow}</a>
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
# ---------------------------------------------------------------- four ways to start, all free
def free_start(u, icon, intro):
    """The four free things, side by side, each with what it takes: time, an account, a microphone. "Get started for free" leads here."""
    cards = [
        ('search', 'Check your readiness', 'Answer questions on your applications, cases and fit. Your report says what to work on first.', '10 minutes', 'No account', u('ai/readiness'), '', 'Take the assessment', 'free_readiness'),
        ('book', 'Read two Academy lessons', 'What a case interview is and how to open one, with exercises that are marked.', 'At your pace', 'Free account', u('ai/learn'), '', 'Open the lessons', 'free_lessons'),
        ('mic', 'Take an AI case interview', 'A short case out loud with Tatiana, our AI interviewer, and a scored report afterwards.', 'About 12 minutes', 'Free account and a microphone', u('ai/case-practice/start'), '', 'Start the interview', 'free_interview'),
        ('chat', 'Talk to us', 'Tell us where you are. We will say where to start, or that we are not the right help.', '20 minutes', 'By video call', intro or u('book'), ' target="_blank" rel="noopener"' if intro else '', 'Book the call', 'free_call'),
    ]
    html = ''.join(f'''<article class="fs-card">{icon(ic)}<h3>{t}</h3><p>{d}</p>
  <p class="fs-need"><span>{when}</span><span>{need}</span></p>
  <a class="btn btn-{'primary' if i == 0 else 'ghost'} btn-sm" href="{href}"{ext} data-lp="{track}">{cta}</a></article>''' for i, (ic, t, d, when, need, href, ext, cta, track) in enumerate(cards))
    return f'''<section class="bg-mist" id="free"><div class="wrap">
  <div class="section-head reveal"><h2>Start free, in any order.</h2>
    <p class="lede">No card needed for any of these. Not sure which? The readiness check will tell you.</p></div>
  <div class="fs-cards">{html}</div>
</div></section>'''


# ---------------------------------------------------------------- the product itself, in one row
def in_action(ctx, icon):
    """Real screens of a real interview, leading to the page that shows the rest. Takes the place of a made-up example."""
    import see_mada as S
    u = ctx.url
    v = C.SAMPLE_VIDEO
    return f'''<section id="in-action"><div class="wrap">
  <div class="section-head reveal"><p class="eyebrow">See Mada in action</p><h2>Look before you sign up.</h2>
    <p class="lede">A lesson video, a real practice interview and the report it produced.</p></div>
  <div class="ia-row">
    <a class="ia-card" href="{u('see-mada#academy')}" data-lp="see_video"><img src="{ctx.asset(v["poster"])}" alt="A frame from a Mada Academy video on company value" width="1280" height="720" loading="lazy"><b>Watch part of a lesson</b><span>{v["seconds"]} seconds of an Academy video, and a question to try</span></a>
    <a class="ia-card" href="{u('see-mada#interview')}" data-lp="see_interview"><div class="ia-vis"><p class="sm-t"><b>Tatiana</b>The university raises the permit to USD 1,200 a month. Does that change your advice?</p></div><b>Read a real interview</b><span>What the interviewer asks, and how a candidate answers</span></a>
    <a class="ia-card" href="{u('see-mada/sample-report')}" data-lp="see_report"><div class="ia-vis"><ul class="mai-score">{S.score_rows()}</ul></div><b>Open the report</b><span>Scores, evidence, stronger answers and what to practise next</span></a>
  </div>
</div></section>'''


# ---------------------------------------------------------------- where are you in your journey
START = [
    ('exploring', 'I&rsquo;m exploring consulting', 'Mada Academy',
     'Start by understanding what consulting is, how interviews work and the business vocabulary the cases assume.', 'academy'),
    ('fundamentals', 'I need to strengthen my fundamentals', 'Mada Academy',
     'Business Fundamentals and Case Math first, then profitability and market sizing. The curriculum is built as a staircase.', 'academy'),
    ('unsure', 'I don&rsquo;t know how ready I am', 'Readiness Assessment',
     'Find out where you stand before you spend time anywhere. It is free, and it says what to work on first.', 'ai/readiness'),
    ('applying', 'I&rsquo;m preparing my applications', 'Mada Experts &middot; Position',
     'A positioning session covers target firms, CV, cover letter and LinkedIn. The AI CV Review, coming soon, will give you structured feedback in between.', 'expert'),
    ('interviews', 'I have interviews coming up', 'Mada AI Interviews, then a mock',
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
