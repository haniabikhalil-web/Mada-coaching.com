"""Mada Academy: what the curriculum actually holds today.

Every figure here was read from the backend catalogue (mada-ai: supabase/functions/_shared/learn/curriculum.ts, content.ts,
watch.ts, checkpoints.ts) on 5 Dec 2026, after all 20 modules were published. Nothing here is a projection: if a module,
video or exercise is listed, a subscriber can open it today.

To re-derive after a content change, run against the backend:
    curriculumView(new Set(), new Set(), false)   -> stages, modules, lessonCount, minutes
    EXERCISE_BY_KEY.size                          -> exercises
    WATCH_VIDEOS.filter(isPlayable).length        -> videos, and their summed durationSec
    CHECKPOINTS.length                            -> solve-along stops in the case videos
"""

# (stage title, blurb, [(module title, lessons, minutes, what it is for)])
CURRICULUM = [
    ('Foundations', 'What a case is and how to approach one.', [
        ('Introduction to Case Solving', 6, 165, 'What case interviews are, how to open one, structure a problem, work the numbers and finish with a recommendation.'),
    ]),
    ('Core analytical skills', 'The numbers and sizing skills every case relies on.', [
        ('Business Fundamentals', 5, 63, 'How businesses make money, so the numbers and cases that follow have something to attach to.'),
        ('Case Math', 9, 137, 'Revenue, costs and margins, growth rates, break-even and returns, done quickly and explained in business terms.'),
        ('Reading Charts and Exhibits', 3, 45, 'Read business charts and tables fast, and find the point.'),
        ('Profitability Cases', 5, 85, 'Diagnose why profit moved and decide what to do, instead of reciting a generic profit tree.'),
        ('Market Sizing', 5, 80, 'Estimate any market with a clear logic, defensible assumptions and a sanity check.'),
    ]),
    ('Strategic case types', 'The business questions interviewers actually ask.', [
        ('Growth Strategy', 4, 65, 'Find and prioritise the ways a business can grow, organically and through acquisition.'),
        ('Pricing Strategy', 4, 65, 'Set and change prices using cost, competitor and customer value, and weigh price against volume.'),
        ('Operations and Cost Optimization', 5, 80, 'Find the bottleneck, raise utilisation and cut cost without hurting quality.'),
        ('Investment and Business Decisions', 4, 65, 'Judge whether to spend money on something: the economics, the break-even and the risks.'),
        ('Market Entry and Expansion', 4, 70, 'Decide whether and how to enter a market, with a clear go or no-go.'),
        ('New Product Launch', 4, 65, 'Demand, positioning, economics and go-to-market for a launch.'),
        ('Mergers and Acquisitions', 5, 80, 'Rationale, value, synergies and integration risk, through to a price.'),
        ('Competitive Situations and Turnarounds', 4, 60, 'Why share is falling, how to answer a competitor, and how to turn a business around.'),
    ]),
    ('Advanced case solving', 'Unfamiliar problems, exhibits and executive communication.', [
        ('Advanced Structuring and Creativity', 5, 85, 'Build tailored structures for unfamiliar problems and adapt them as the facts change.'),
        ('Data Judgment', 2, 40, 'Judge what the data does and does not show: causes, inconsistencies and the business so-what.'),
        ('Public Sector and Unconventional Cases', 4, 65, 'Structure problems with no profit motive: policy, healthcare, education, infrastructure.'),
        ('Communication and Synthesis', 5, 80, 'Communicate like a consultant: top-down, with interim synthesis and a clear final answer.'),
    ]),
    ('Interview readiness', 'Full cases, then an integrated assessment.', [
        ('Complete Case Walkthroughs', 8, 200, 'Whole cases worked from the first question to the recommendation, with more than one valid approach.'),
        ('Final Assessment and Interview Readiness', 2, 50, 'An integrated assessment across the Academy, linked to practice with Mada AI Interviews.'),
    ]),
]

# (video module, videos) — the Watch & Learn curriculum, all published.
VIDEO_MODULES = [
    ('Introduction to Case Solving', 8),
    ('Quantitative Skills & Data Analysis', 8),
    ('Profitability & Business Economics', 6),
    ('Main Consulting Case Types', 13),
    ('Business Judgment & Communication', 5),
    ('Complete Case Walkthroughs', 5),
]

MODULES = sum(len(ms) for _, _, ms in CURRICULUM)          # 20
LESSONS = sum(l for _, _, ms in CURRICULUM for _, l, _, _ in ms)   # 93
LESSON_MINUTES = sum(m for _, _, ms in CURRICULUM for _, _, m, _ in ms)  # 1,645
EXERCISES = 95
VIDEOS = sum(n for _, n in VIDEO_MODULES)                  # 45
VIDEO_MINUTES = 337
CHECKPOINTS = 33                                           # questions the case videos stop on
