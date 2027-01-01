"""See Mada in action (/see-mada/) and the sample report (/see-mada/sample-report/).

Everything shown here is the product itself: a video from the Academy, a question from the drills' own engine, words from a real practice
interview and the report that interview produced, drawn by the same script that draws a candidate's report. The interview was taken by a
member of the Mada team, not by a customer. Nothing is staged and nothing claims a result. A demo that has not been recorded yet is left
out (config.DEMO_ACADEMY, config.DEMO_INTERVIEW), never shown as an empty player.
"""
import json
import os

import config as C

SRC = os.path.dirname(os.path.abspath(__file__))
REPORT = json.load(open(os.path.join(SRC, 'sample_report.json'), encoding='utf-8'))

# Word for word from that interview. [...] marks a cut. (speaker, words)
EXCERPT = (
    ('t', 'The campus has about 10,000 students and 1,500 staff. How many would buy is not known. It&rsquo;s a guess until he tries, so state an estimate if you want to use one.'),
    ('c', 'I would estimate demand using a top-down approach. So I&rsquo;ll make three assumptions. [&hellip;]'),
    ('t', 'So you&rsquo;re assuming 70% present, 50% passing by, and 5% buying, which gives about 200 hot dogs a day. Is that right?'),
    ('c', 'Yes, exactly, but it&rsquo;s not enough because 200 hot dogs per day is, um, potentially too ambitious for a single university student working alone. [&hellip;] So realistically, I need to look at his sales capacity because he&rsquo;s alone.'),
    ('t', 'So you&rsquo;re capping him at 30 an hour, which is 120 hot dogs a day at maximum capacity. Understood. Continue.'),
    ('gap', 'Later in the same interview'),
    ('t', 'The university raises the permit to USD 1,200 a month. Does that change your advice?'),
    ('c', 'Oh, 100% it changes the advice. [&hellip;] We look at $1,400 divided by the 1.8 times 20, and we get, uh, 39 or 40 hot dogs per day to just cover the operating cost compared with the 23 that we had previously.'),
)


def video(ctx, v, label, track):
    """A real recording, loaded only when someone presses play. Nothing at all when there is no file."""
    if not v:
        return ''
    cap = f'<track kind="captions" srclang="en" label="English" src="{ctx.asset(v["captions"])}" default>' if v.get('captions') else ''
    return (f'<video class="sm-video" controls playsinline preload="none" poster="{ctx.asset(v["poster"])}" width="1280" height="720" aria-label="{label}" data-lp="{track}">'
            f'<source src="{ctx.asset(v["src"])}" type="video/mp4">{cap}</video>')


def score_rows(report=REPORT):
    return ''.join(
        f'<li><span>{c["label"]}</span><span class="mai-dots" role="img" aria-label="{c["score"]} out of 5">{"<i class=on></i>" * c["score"]}{"<i></i>" * (5 - c["score"])}</span><b aria-hidden="true">{c["score"]}/5</b></li>'
        for c in report['competencies'])


def chat(ctx):
    out = ''
    for who, words in EXCERPT:
        if who == 'gap':
            out += f'<li class="sm-gap">{words}</li>'
        else:
            out += f'<li class="sm-{who}"><b>{"Tatiana" if who == "t" else "Candidate"}</b><p>{words}</p></li>'
    return f'<ol class="sm-chat">{out}</ol>'


def pages(page, Ctx, SEO, PR, icon, recap, intro_btn):
    """Builds both pages. The helpers come from pages.py so this file holds only what is particular to the two."""
    ctx = Ctx('see-mada')
    u = ctx.url
    import academy_data as A
    v = C.SAMPLE_VIDEO
    ac, es = PR.PASSES['academy90'], PR.PASSES['essential90']
    gap = REPORT['competencies'][0]['coaching']['items'][0]
    demo_ac = video(ctx, C.DEMO_ACADEMY, 'Mada Academy in a minute', 'play_academy_demo')
    demo_iv = video(ctx, C.DEMO_INTERVIEW, 'A candidate and an AI interviewer', 'play_interview_demo')
    steps = (
        ('mic', 'Mada AI Interviews', 'Take the case', 'The interview above, out loud, with Tatiana. The report says the break-even was right, and that payback was never given in months.'),
        ('book', 'Mada Academy', 'Close the gap', 'That point has its own lesson, ROI and Payback, in the Case Math module. Read it, do the exercise, ask Nour what is still unclear.'),
        ('refresh', 'Mada AI Interviews', 'Try again', 'Take another case with an investment in it and see whether the next report says the same thing.'),
        ('people', 'Mada Experts', 'Bring in a person', 'When it is the delivery that needs work, or an interview date is close, run a live mock with a consultant who has done the interviewing.'),
    )
    steps_html = ''.join(f'<li>{icon(ic)}<div><p class="sm-k">{p}</p><h3>{t}</h3><p>{d}</p></div></li>' for ic, p, t, d in steps)
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">See Mada in action</p>
  <h1>Look before you sign up.</h1>
  <p class="lede">A video from the Academy, a question to try, part of a real practice interview and the report it produced. No account needed.</p>
  <nav class="ex-jump sm-jump" aria-label="On this page"><a href="#academy" data-lp="jump_academy">Mada Academy</a><a href="#interview" data-lp="jump_interview">AI interview</a><a href="#report" data-lp="jump_report">Sample report</a><a href="#together" data-lp="jump_together">How they fit together</a></nav>
</div></header>

<section id="academy"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Mada Academy</p><h2>Watch a lesson. Then try one.</h2>
    <p class="lede">{A.MODULES} modules, {A.LESSONS} lessons and {A.VIDEOS} videos, with exercises that are marked and Nour to talk them through.</p></div>
  {demo_ac}
  <div class="sm-two">
    <figure class="sm-fig">{video(ctx, v, "Understanding Synergies and Valuation, the first part", "play_sample_video")}
      <figcaption>The first {v["seconds"]} seconds of <b>Understanding Synergies &amp; Valuation</b>, Video 32 of {A.VIDEOS}. It covers what a company is worth, and the step from enterprise value to equity value.</figcaption></figure>
    <div class="card sm-try" id="sample-question" aria-live="polite">
      <p class="sm-k">Case maths drill</p>
      <h3>A café makes $4 on each coffee after ingredients. Rent and staff cost $6,000 a month. How many coffees a month to break even?</h3>
      <p class="muted">Answer: 6,000 &divide; 4 = 1,500 coffees. The drills ask questions like this one, timed, with a worked solution after each.</p>
    </div>
  </div>
  <div class="btn-row sm-row"><a class="btn btn-primary" href="{u('ai/learn')}" data-lp="free_lessons">Start the two free lessons</a><a class="btn btn-ghost" href="{u('academy')}" data-lp="academy">See the curriculum</a></div>
</div></section>

<section class="bg-mist" id="interview"><div class="wrap sm-split">
  <div>
    <p class="eyebrow">Mada AI Interviews</p><h2>An interviewer who listens, then pushes.</h2>
    <p class="lede">You talk, and the interviewer answers. They hold back data until you ask, read your numbers back, and change the facts on you near the end.</p>
    <p class="muted">These are the real words of a practice interview with Tatiana, taken by a member of the Mada team. Cuts are marked.</p>
    {demo_iv}
    <div class="btn-row"><a class="btn btn-primary" href="{u('ai/case-practice/start')}" data-lp="free_interview">Try a free interview</a></div>
  </div>
  {chat(ctx)}
</div></section>

<section id="report"><div class="wrap sm-split">
  <div>
    <p class="eyebrow">Your report</p><h2>What you get when the call ends.</h2>
    <p class="lede">A score for each skill with your own words as evidence, what was missing, what a stronger answer sounds like, and what to practise next.</p>
    <div class="btn-row"><a class="btn btn-primary" href="{u('see-mada/sample-report')}" data-lp="open_report">Read the full report</a></div>
  </div>
  <div class="card sm-report">
    <p class="sm-k">Same interview, scored</p>
    <ul class="mai-score">{score_rows()}</ul>
    <div class="sm-fix"><p><b>What would take it further</b> {gap["what_was_missing"]}</p>
      <p><b>A stronger answer</b> &ldquo;{gap["stronger_answer"]}&rdquo;</p></div>
  </div>
</div></section>

<section class="bg-navy" id="together"><div class="wrap">
  <div class="section-head"><p class="eyebrow">How they fit together</p><h2>One gap, followed all the way through.</h2>
    <p class="lede">The same interview again, and where each part of Mada comes in.</p></div>
  <ol class="sm-steps">{steps_html}</ol>
</div></section>
{recap('Try it yourself.', f'The readiness check, two lessons, one interview and an intro call are free. After that, {ac["name"]} is ${ac["price"]} and the {es["name"]}, with interviews, is ${es["price"]}. {PR.PAY_NOTE}',
       f'<a class="btn btn-light" href="{u("")}#free" data-lp="free_end">See what is free</a><a class="btn btn-ghost" href="{u("pricing")}" data-lp="pricing_end">See pricing</a>')}
'''
    page('see-mada', 'See Mada in action: video, interview, report',
         'Watch part of an Academy lesson, try a case maths question, read a real AI case interview and the scored report it produced. No account needed.',
         body, ctx, extra_js=('js/sample-question.js',), ld=SEO.crumbs('see-mada', 'See Mada in action'))

    rx = Ctx('see-mada/sample-report')
    ru = rx.url
    data = json.dumps(REPORT, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    body = f'''
<header class="subhero"><div class="wrap">
  <p class="eyebrow">Sample report</p>
  <h1>A real case interview report</h1>
  <p class="lede">From a practice interview with Tatiana, taken by a member of the Mada team. Nothing in it has been edited.</p>
</div></header>
<section>
  <div class="wrap narrow">
    <aside class="sm-note"><p><b>What you see here.</b> Scores, evidence, stronger answers and the next step come with every report. The improvement plan at the end comes with the <a href="{ru('pricing')}">Pro and Complete passes</a>. Scores are practice feedback. They can be wrong, and no firm uses them.</p></aside>
    <div id="sample-report" class="rp-sample"><noscript><p>This page needs JavaScript to draw the report.</p></noscript></div>
    <script type="application/json" id="sample-report-data">{data}</script>
    <div class="btn-row" style="margin-top:32px"><a class="btn btn-primary" href="{ru('ai/case-practice/start')}" data-lp="free_interview">Get your own, free</a><a class="btn btn-ghost" href="{ru('see-mada')}" data-lp="back">Back to See Mada</a></div>
  </div>
</section>
'''
    page('see-mada/sample-report', 'Sample case interview report with feedback',
         'A complete AI case interview report: scores on five skills, evidence from the interview, stronger answers and a practice plan.',
         body, rx, extra_js=('js/report-insights.js', 'js/report-view.js', 'js/sample-report.js'), ld=SEO.crumbs('see-mada/sample-report', 'Sample report', ('see-mada', 'See Mada in action')))
