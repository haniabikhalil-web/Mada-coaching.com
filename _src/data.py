"""Content shared across pages: services, coaches, testimonials, FAQs."""

# ---------------------------------------------------------------- services
# ai: price string, or None when expert-only
# per, length, pays, use, cta: how the price is charged, how long a session is, how often you pay, how long you have to use it, and the button.
STAGES = [
    {
        'svc_line': 'Decide where and how to compete.', 'id': 'position', 'num': '01', 'name': 'Position', 'phase': 'get',
        'line': 'Know where to aim and make your value obvious.',
        'bullets': ['Target firms and roles', 'CV and LinkedIn', 'Your story'],
        'icon': 'search',
        'services': [
            {'key': 'career-strategy', 'length': '60 minutes', 'pays': 'One payment', 'cta': 'Book a Session', 'outcome': 'A target list of firms, offices and level you can act on, and application materials that read like consulting.', 'format': '1 &times; 60-min 1:1 session', 'best': 'Candidates deciding where to apply, or whose CV does not yet read like consulting.', 'name': 'Career &amp; Positioning Strategy',
             'desc': 'Build the strategy before you apply: where to aim, at what level, and how your experience should read. Your CV, cover letter and LinkedIn are reviewed live in the session.',
             'includes': ['60-minute 1:1 session', 'Target firms, offices and entry level', 'Live CV review', 'Cover letter and LinkedIn guidance', 'Written next steps'],
             'expert': '$100', 'ai': '$60'},
        ],
    },
    {
        'svc_line': 'Create opportunities and reach the right people.', 'id': 'connect', 'num': '02', 'name': 'Connect', 'phase': 'get',
        'line': 'Turn applications into a campaign.',
        'bullets': ['Networking strategy', 'Referrals', 'Applications'],
        'icon': 'people',
        'services': [
            {'key': 'apply-network', 'length': '60 minutes', 'pays': 'One payment', 'cta': 'Book a Session', 'outcome': 'A referral and outreach plan for each target firm, with messages ready to send.', 'format': '1 &times; 60-min 1:1 session', 'best': 'Candidates ready to apply who want referrals and a plan for each firm.', 'name': 'Application &amp; Networking Strategy',
             'desc': 'Who to contact at each firm, how to ask, and where a referral will make the difference. Then a plan to work through it.',
             'includes': ['60-minute 1:1 session', 'Referral and outreach plan by firm', 'Message templates', 'Application timeline'],
             'expert': '$100', 'ai': '$60'},
        ],
    },
    {
        'svc_line': 'Convert opportunities into offers.', 'id': 'land', 'num': '03', 'name': 'Land', 'phase': 'get',
        'line': 'Perform in interviews and secure the offer.',
        'bullets': ['Case and fit mocks', 'Offer evaluation', 'Negotiation'],
        'icon': 'check',
        'services': [
            {'key': 'mock', 'length': '60 minutes', 'pays': 'One payment', 'cta': 'Book a Session', 'outcome': 'Interviews that feel like the real thing, feedback you can act on, and a plan for the offer when it comes.', 'format': '1 &times; 60-min session &middot; or a four-session package', 'best': 'Candidates with interviews coming up, or holding an offer they want to check before accepting.', 'name': 'Interview &amp; Offer Preparation',
             'desc': 'Case and fit mocks run the way your target firm runs them, by someone who has interviewed candidates for real. Tell us at booking what you want: interview practice, written or presentation cases, or help reading and negotiating an offer.',
             'includes': ['60-minute session, case or fit', 'Detailed feedback and your priorities', 'Written and presentation cases where relevant', 'Offer and level review, package benchmarking', 'Negotiation plan and rehearsal', 'Check-ins between sessions on the package'],
             'expert': '$200', 'ai': '$100',
             'package': ['mock-4', '4-session package', '$600']},
        ],
    },
    {
        'svc_line': 'Succeed once you have joined.', 'id': 'progress', 'num': '04', 'name': 'Progress', 'phase': 'rise',
        'line': 'Succeed once you are in.',
        'bullets': ['Onboarding', 'Performance and reviews', 'Promotion'],
        'icon': 'chart',
        'services': [
            {'key': 'membership', 'length': '60 minutes a month', 'pays': 'Every month until you cancel', 'per': '/month', 'outcome': 'Navigate consulting, perform better, and progress in your career.', 'format': '60-min session &middot; monthly, cancel any time', 'best': 'Consultants who want ongoing guidance to succeed and grow within consulting.', 'name': 'Career Mentorship',
             'desc': 'Get an independent perspective on staffing opportunities, project challenges, performance reviews, feedback, promotions, and longer-term career decisions.',
             'includes': ['One 60-minute mentor session each month (unused sessions do not roll over)', 'Staffing and project check-ins', 'Performance review preparation', 'Promotion guidance'],
             'expert': '$50', 'ai': None, 'cta': 'Subscribe'},
            {'key': 'progress-session', 'length': '60 minutes', 'pays': 'One payment', 'cta': 'Book a Session', 'outcome': 'Plan your next career move beyond consulting.', 'format': '1 &times; 60-min 1:1 session', 'best': 'Consultants considering leaving consulting or evaluating their next career move.', 'name': 'Consulting Exit Strategy',
             'desc': 'Explore exit opportunities, identify transferable skills, position your experience, and prepare for a transition into industry, corporate strategy, or other roles.',
             'includes': ['60-minute 1:1 session', 'Exit opportunities that fit your experience', 'Your transferable skills and how to position them', 'Preparing for a move into industry, corporate strategy or another role'],
             'expert': '$100', 'ai': None},
        ],
    },
]

# The booking page (TidyCal) adds this to the price shown on the site. Customers pay it (Hani, 27 Dec 2026).
BOOKING_FEE = '+ 1% booking fee'
PACKAGE_VALID = 'Use within 6 months'

FULL_JOURNEY = {
    'key': 'full-journey', 'outcome': 'One coherent campaign, from target list to negotiated offer, with the same coach throughout.', 'expert': '$800', 'ai': '$450', 'saving': 'Save 25% vs booking separately',
    'best': 'Candidates starting from scratch who want the whole process handled as one engagement.',
    'includes': ['Career &amp; Positioning Strategy session, CV and LinkedIn included',
                 'Application &amp; Networking Strategy session',
                 'Four interview preparation sessions with feedback',
                 'Offer review and a negotiation rehearsal',
                 'Email check-ins between stages', 'One career mentorship session after you start'],
}

# ---------------------------------------------------------------- AI
# Published cases set in the Middle East, counted from the live case library in mada-ai (interview/case_key.ts and
# interview/library) after the 15 added on 17 Dec 2026 (mada-ai PR 217): 151 live cases, 145 of them in the region. Update when the library changes.
CASES_TOTAL = 151
CASES_MIDDLE_EAST = 145
# What the site advertises, by the owner's decision on 17 Dec 2026: 150+ Middle East cases, with the library growing to meet it.
# The live library holds 151 (145 Middle East) once mada-ai PR 217 is merged, so about five more Middle East cases are needed before "150+" is literally true.
CASES_ADVERTISED = 150

AI_TOOLS = [
    {'name': 'AI CV Review', 'icon': 'doc', 'stage': 'later',
     'desc': 'Upload your consulting CV and receive structured feedback and recommendations.'},
    {'name': 'AI Case Practice', 'icon': 'chart', 'stage': 'soon',
     'desc': 'Practise spoken consulting cases with an AI interviewer, on your own schedule, and receive a structured report on your structure, numbers, business judgment and communication, backed by quotes from your own interview.',
     'page': 'ai/case-practice/start', 'cta': 'Try AI case practice'},
    {'name': 'AI Case Prep Program', 'icon': 'route', 'stage': 'later',
     'desc': 'A personalised case interview preparation journey. Start with an assessment, identify your weaknesses and follow a tailored practice plan that adapts as you improve.'},
    {'name': 'AI Case Maths Practice', 'icon': 'bolt', 'stage': 'next',
     'desc': 'Drill the arithmetic that case interviews turn on: percentages and growth, breakeven, market sizing, CAGR, weighted averages and unit economics. Timed questions, worked solutions and the traps to avoid.'},
    {'name': 'AI Fit Interview Practice', 'icon': 'mic', 'stage': 'next',
     'desc': 'Practise behavioural and fit questions, refine your stories and improve your answers through repetition.'},
    {'name': 'AI Application Support', 'icon': 'send', 'stage': 'later',
     'desc': 'Get support improving cover letters, networking messages and other recruiting materials.'},
]

# ---------------------------------------------------------------- people
HANI = {
    'name': 'Hani Abi Khalil', 'photo': 'hani.jpg',
    'role': 'Founder &middot; Engagement Manager and official interviewer, Oliver Wyman',
    'stats': [('300+', 'candidates coached'), ('200+', 'official interviews for Oliver Wyman')],
    'experience': ['Engagement Manager and official interviewer, Oliver Wyman',
                   'Previously Strategy&amp; and Booz Allen Hamilton'],
    'education': ['MBA, INSEAD (Singapore and France)', 'Executive education, London School of Economics',
                  'BSc Economics, Saint Joseph University of Beirut',
                  'Financial Modeling &amp; Valuation Analyst (FMVA), Corporate Finance Institute'],
}

COACHES = [
    {'name': 'Hani Abi Khalil', 'photo': 'hani.jpg', 'role': 'Engagement Manager',
     'prev': 'Oliver Wyman &middot; Booz Allen Hamilton &middot; Strategy&amp;',
     'edu': ['MBA, INSEAD', 'Executive education, London School of Economics', 'BSc Economics, Saint Joseph University of Beirut'], 'count': '300+',
     'linkedin': 'https://www.linkedin.com/in/hani-abikhalil/'},
    {'name': 'Samer Rayess', 'photo': 'samer.jpg', 'role': 'Engagement Manager',
     'prev': 'Strategy&amp;',
     'edu': ['MBA, Columbia University', 'Master&rsquo;s in Civil and Environmental Engineering, American University of Beirut', 'BEng Civil Engineering, Lebanese American University'], 'count': '100+',
     'linkedin': 'https://www.linkedin.com/in/samer-rayess-893a80123/'},
    {'name': 'Christian Whaibe', 'photo': 'christian.jpg', 'role': 'Engagement Manager',
     'prev': 'Oliver Wyman &middot; Deloitte &middot; Booz Allen Hamilton',
     'edu': ['Master in Entrepreneurship, HEC Paris', 'Master in Civil Engineering, Lebanese University'], 'count': '70+',
     'linkedin': 'https://www.linkedin.com/in/christian-whaibe/'},
    {'name': 'Karim Chamesddine', 'photo': 'karim.jpg', 'role': 'Engagement Manager',
     'prev': 'FTI',
     'edu': ['MBA, INSEAD', 'BEng Computer and Communication Engineering, American University of Beirut'], 'count': '50+',
     'linkedin': 'https://www.linkedin.com/in/karim-a-chamseddine-/'},
    {'name': 'Joe Azar', 'photo': 'joe.jpg', 'role': 'Senior Consultant',
     'prev': 'Arthur D. Little',
     'edu': ['MBA, INSEAD', 'Master&rsquo;s in Civil Engineering, Lebanese University'], 'count': '50+',
     'linkedin': 'https://www.linkedin.com/in/joseph-azar-mba/'},
    {'name': 'Beatriz Marques', 'photo': 'beatriz.jpg', 'role': 'Engagement Manager',
     'prev': 'McKinsey',
     'edu': ['MBA, INSEAD'], 'count': '20+',
     'linkedin': 'https://www.linkedin.com/in/beatriz-godinho-marques/'},
    {'name': 'Maya Zgheib', 'photo': 'maya.jpg', 'role': 'Consultant',
     'prev': 'FTI',
     'edu': ['BBA, Finance, American University of Beirut'], 'count': '20+',
     'linkedin': 'https://www.linkedin.com/in/mayazgheib07/'},
    {'name': 'Ana Bonilla', 'photo': 'ana.jpg', 'role': 'Engagement Manager',
     'prev': 'FTI',
     'edu': ['MBA, INSEAD', 'BA International Relations and Economics, Brown University'], 'count': '20+',
     'linkedin': 'https://www.linkedin.com/in/ana-bonilla-albornoz/'},
    {'name': 'Nicolas Khoriati', 'photo': 'nicolas.jpg', 'role': 'Consultant',
     'prev': 'Strategy&amp;',
     'edu': ['MBA candidate, INSEAD', 'BSc Economics, Saint Joseph University of Beirut'], 'count': '20+',
     'linkedin': 'https://www.linkedin.com/in/nicolas-khoriati/'},
    {'name': 'Alberto Sinibaldi', 'photo': 'alberto.jpg', 'role': 'Consultant',
     'prev': 'Boston Consulting Group &middot; Oliver Wyman',
     'edu': ['MBA, INSEAD', 'MSc Industrial Management Engineering, Politecnico di Milano', 'BSc Management Engineering, Politecnico di Milano'], 'count': '20+',
     'linkedin': 'https://www.linkedin.com/in/alberto-sinibaldi/'},
    {'name': 'Nabil Habib', 'photo': 'nabil.jpg', 'role': 'Consultant',
     'prev': 'AlixPartners',
     'edu': ['BSc Economics, Saint Joseph University of Beirut'], 'count': '30+',
     'linkedin': 'https://www.linkedin.com/in/nabil-habib1/'},
    {'name': 'Elie Haddad', 'photo': 'elie.jpg', 'role': 'Project Leader',
     'prev': 'Boston Consulting Group',
     'edu': ['MBA, William &amp; Mary (Fulbright Scholar)', 'BS Banking and Finance, Lebanese American University'],
     'count': '50+',
     'linkedin': 'https://www.linkedin.com/in/eliedhaddad/'},
    {'name': 'Joelle El Batal', 'photo': 'joelle.jpg', 'role': 'Consultant',
     'prev': 'Strategy&amp;',
     'edu': ['MBA candidate, London Business School', 'Lebanese American University'],
     'count': '20+',
     'linkedin': 'https://www.linkedin.com/in/joelle-elbatal/'},
    {'name': 'Kareem Ayoub', 'photo': 'kareem.jpg', 'role': 'Engagement Manager',
     'prev': 'Oliver Wyman &middot; Strategy&amp;',
     'edu': ['MBA, INSEAD', 'Computer and Communication Engineering and Business Administration (Finance), American University of Beirut'],
     'count': '50+',
     'linkedin': 'https://www.linkedin.com/in/kaa54/'},
    {'name': 'Karim Riman', 'photo': 'karimriman.jpg', 'role': 'Senior Consultant',
     'prev': 'Oliver Wyman',
     'edu': ['BE Industrial Engineering, minor in Statistics, American University of Beirut'],
     'count': '20+',
     'linkedin': 'https://www.linkedin.com/in/karimriman/'},
    {'name': 'Jimmy Saliba', 'photo': 'jimmy.jpg', 'role': 'Consultant',
     'prev': 'MSE &middot; Kearney',
     'edu': ['BE Mechanical Engineering, American University of Beirut'],
     'count': '30+',
     'linkedin': 'https://www.linkedin.com/in/jimmysaliba/'},
    {'name': 'Talita Barbosa', 'photo': 'talita.jpg', 'role': 'Manager', 'prev': 'Bain &amp; Company',
     'edu': ['MBA, INSEAD', 'International MSc Finance and BSc Business Management, Nova School of Business and Economics'],
     'count': '50+',
     'linkedin': 'https://www.linkedin.com/in/talita-barbosa/'},
    {'name': 'Mark Nasr', 'photo': 'mark.jpg', 'role': 'Associate',
     'prev': 'McKinsey &middot; Korn Ferry',
     'edu': ['MBA, INSEAD', 'Bachelor&rsquo;s in Civil Engineering, minor in Environmental Science, Lebanese American University'],
     'count': '20+',
     'linkedin': 'https://www.linkedin.com/in/mark-nasr-56b84112a/'},
    {'name': 'Najib Zgheib', 'photo': 'najib.jpg', 'role': 'Manager',
     'prev': 'Strategy&amp;',
     'edu': ['MBA, The Wharton School', 'MEng Civil Engineering, American University of Beirut', 'BE Civil Engineering, Lebanese American University'],
     'count': '50+',
     'linkedin': 'https://www.linkedin.com/in/najibzgheib/'},
    {'name': 'Giordana La Faja', 'photo': 'giordana.jpg', 'role': 'Associate Manager',
     'prev': 'Oliver Wyman &middot; Bain &amp; Company',
     'edu': ['Master in Management (MiM), Major in Strategy, IE Business School and London Business School', 'BSc (Hons) Tourism and Hospitality Management, University of Surrey'],
     'count': '20+',
     'linkedin': 'https://www.linkedin.com/in/giordanalafaja/'},
    {'name': 'Enrico Sposato', 'photo': 'enrico.jpg', 'role': 'Project Manager',
     'prev': 'Oliver Wyman &middot; PwC',
     'edu': ['MBA, Universidad de los Andes', 'MSc Governments and International Organizations Management, Bocconi University', 'Bachelor&rsquo;s in Business and Managerial Economics, Bocconi University'],
     'count': '30+',
     'linkedin': 'https://www.linkedin.com/in/enricosposato/'},
    {'name': 'Natalie Tleel', 'photo': 'natalie.jpg', 'role': 'Consultant',
     'prev': 'Boston Consulting Group',
     'edu': ['MBA, INSEAD', 'BEng Chemical Engineering, minors in Business and Sustainable Energy, University of Toronto'],
     'count': '30+',
     'linkedin': 'https://www.linkedin.com/in/natalietleel/'},
    {'name': 'Jad Jarade', 'photo': 'jad.jpg', 'role': 'Senior Consultant',
     'prev': 'Kearney',
     'edu': ['BE Computer Engineering, Saint Joseph University of Beirut'],
     'count': '50+',
     'linkedin': 'https://www.linkedin.com/in/jad-jarade/'},
    {'name': 'Karim El Melki', 'photo': 'karimelmelki.jpg', 'role': 'Associate Manager',
     'prev': 'Ektis &middot; PwC &middot; KPMG &middot; Deloitte',
     'edu': ['BBA, Finance, American University of Beirut'],
     'count': '30+',
     'linkedin': 'https://www.linkedin.com/in/karim-el-melki-057a0b99/'},
    {'name': 'Misha Faraz', 'photo': 'misha.jpg', 'role': 'Consultant',
     'prev': 'McKinsey &middot; Strategy&amp;',
     'edu': ['MBA, The Wharton School', 'BSc Economics and Management, King&rsquo;s College London'],
     'count': '40+',
     'linkedin': 'https://www.linkedin.com/in/misha-faraz/'},
]

# Schools used by the coaches-page filter (short names)
SCHOOLS = {
    'Hani Abi Khalil': ['INSEAD', 'London School of Economics', 'Saint Joseph University of Beirut'],
    'Samer Rayess': ['Columbia University', 'American University of Beirut', 'Lebanese American University'],
    'Christian Whaibe': ['HEC Paris', 'Lebanese University'],
    'Karim Chamesddine': ['INSEAD', 'American University of Beirut'],
    'Joe Azar': ['INSEAD', 'Lebanese University'],
    'Beatriz Marques': ['INSEAD'],
    'Maya Zgheib': ['American University of Beirut'],
    'Ana Bonilla': ['INSEAD', 'Brown University'],
    'Nicolas Khoriati': ['INSEAD', 'Saint Joseph University of Beirut'],
    'Alberto Sinibaldi': ['INSEAD', 'Politecnico di Milano'],
    'Nabil Habib': ['Saint Joseph University of Beirut'],
    'Elie Haddad': ['William &amp; Mary', 'Lebanese American University'],
    'Joelle El Batal': ['London Business School', 'Lebanese American University'],
    'Kareem Ayoub': ['INSEAD', 'American University of Beirut'],
    'Karim Riman': ['American University of Beirut'],
    'Jimmy Saliba': ['American University of Beirut'],
    'Talita Barbosa': ['INSEAD', 'Nova School of Business and Economics'],
    'Mark Nasr': ['INSEAD', 'Lebanese American University'],
    'Najib Zgheib': ['Wharton', 'American University of Beirut', 'Lebanese American University'],
    'Giordana La Faja': ['IE Business School', 'London Business School', 'University of Surrey'],
    'Enrico Sposato': ['Bocconi University', 'Universidad de los Andes'],
    'Natalie Tleel': ['INSEAD', 'University of Toronto'],
    'Misha Faraz': ['Wharton', "King's College London"],
    'Jad Jarade': ['Saint Joseph University of Beirut'],
    'Karim El Melki': ['American University of Beirut'],
}
for _c in COACHES:
    _c['companies'] = [x.strip() for x in _c['prev'].split('&middot;')]
    _c['schools'] = SCHOOLS[_c['name']]
# Most sessions first (stable: ties keep the order above)
COACHES.sort(key=lambda c: -int(c['count'].rstrip('+')))

# ---------------------------------------------------------------- proof
TESTIMONIALS = [
    ('Preparing with Hani was an exceptional learning experience. His consulting expertise, pragmatic approach and genuinely personalized coaching made all the difference. He truly cares about your success and goes above and beyond, even connecting me with other coaches to diversify my preparation. I couldn&rsquo;t recommend him more highly.',
     'Rafael', 'Consulting candidate &middot; Venezuela', ['Hani', 'Kareem', 'Ana']),
    ('The sessions gave me a much clearer understanding of what interviewers were actually looking for. I left each session knowing exactly what to improve and how to work on it.',
     'Abdulaziz', 'Consulting candidate &middot; Saudi Arabia', ['Samer', 'Kareem']),
    ('The coaching helped me sharpen both my answers and the way I presented myself. The difference between my first and later mock interviews was very clear.',
     'Joseph', 'Consulting candidate &middot; Lebanon', ['Alberto', 'Najib']),
    ('The sessions felt very close to the real interview experience. The feedback was specific, challenging, and exactly what I needed to improve quickly.',
     'Rebecca', 'Consulting candidate &middot; UK', ['Hani', 'Nicolas', 'Nabil']),
    ('My session with Karim was one of the most valuable learning experiences of my life.',
     'Vincenzo', 'Consulting candidate &middot; Italy', ['Karim']),
    ('I took the six-session package with four different coaches. The diversity of perspectives was invaluable, and I now feel confident applying to consulting firms everywhere.',
     'Mohamad', 'Consulting candidate &middot; Turkey', ['Hani', 'Ana', 'Karim', 'Kareem']),
]

SEGMENTS = [
    ('Students &amp; graduates', 'get', 'Internships and first consulting roles.', 'A structured start to recruiting.'),
    ('Master&rsquo;s &amp; MBA students', 'get', 'Recruiting during or straight after the programme.', 'Positioning, timing and interview depth.'),
    ('Experienced hires', 'get', 'Moving from industry, government, finance or tech.', 'Reframing experience, level and negotiation.'),
    ('Current consultants', 'rise', 'In their first years at a firm.', 'Performance, reviews and promotion.'),
]

PRINCIPLES = [
    ('people', 'Insider-led', 'Coaches who have interviewed, hired and worked at the firms candidates target.'),
    ('link', 'One partner, before and after the offer', 'The same method from first target list to first promotion.'),
    ('badge', 'Vetted and matched', 'Every coach is vetted by the Mada team, and every candidate is matched to the right coach.'),
    ('bolt', 'Expert where it matters, AI where it scales', 'Live coaching for the moments that count. AI tools for practice and prep.'),
]


def faq_full(url):
    return [
        ('Are you a recruitment agency?',
         'No. We don&rsquo;t place candidates into jobs and we have no relationship with any employer. We make you much more effective at navigating consulting recruiting yourself.'),
        ('Who will coach me?',
         'One of our experienced coaches, every one vetted by the Mada team. We match each candidate to a coach based on your target firms, your level and what you need. If you have a preference, say so on the intro call.'),
        ('What happens on the free intro call?',
         'Twenty minutes, no charge and no obligation. You tell us where you are and what you&rsquo;re targeting. We tell you where to start, or tell you honestly if we&rsquo;re not the right help.'),
        ('What are Mada Academy, Mada AI Interviews and Mada Experts?',
         f'<a href="{url("academy")}">Mada Academy</a> teaches you how to solve cases. <a href="{url("ai")}">Mada AI Interviews</a> lets you practise case and fit interviews out loud and scores each one. <a href="{url("expert")}">Mada Experts</a> is one-to-one coaching from experienced consultants and interviewers. One <a href="{url("pricing")}">pass</a> opens the first two, and the Complete Pass includes expert sessions.'),
        ('What can I try for free?',
         f'One short AI interview with a report, the first two Academy lessons, your first story with Nour and the <a href="{url("ai/readiness")}">readiness check</a>. The readiness check needs no account. For the rest you need an account, not a card.'),
        ('How long are sessions?',
         'Sessions run 60 minutes. In an interview session that covers a realistic case or fit interview and your feedback.'),
        ('Can I book one service, or combine them?',
         'Both. Every service stands on its own, and most candidates combine two or three. If you want the whole process handled as one engagement, that&rsquo;s the Full Journey.'),
        ('My interview is next week. Can you still help?',
         'Usually yes, and it&rsquo;s one of the most common reasons people come to us. We&rsquo;ll focus on the gaps that will make the biggest difference rather than trying to cover everything.'),
        ('Do you work with students, or only experienced hires?',
         'Both. We coach students and graduates going for a first role, master&rsquo;s and MBA students, experienced hires moving into consulting, and consultants already in the job.'),
        ('Is it consulting only?',
         'Yes. We focus on strategy and management consulting. We don&rsquo;t cover software engineering, coding or other technical interviews.'),
        ('Can I work with Mada from outside the UAE?',
         'Yes. Coaching is online. We&rsquo;re built around Middle East recruiting and open to candidates anywhere, and we schedule across time zones.'),
        ('How do I pay?',
         'Payments are processed securely through Stripe. You can book coaching sessions through Mada&rsquo;s online booking system or buy Mada Academy and our passes directly on our website. For coaching packages or personalised support, our team will guide you through the booking and payment process.'),
        ('Do you guarantee an offer?',
         'No, and you should be cautious of anyone who does. We have no role in any employer&rsquo;s hiring decision. What we improve is how well prepared and positioned you are when it&rsquo;s made.'),
        ('What is your cancellation policy?',
         f'You can reschedule free of charge up to 24 hours before a session. Full terms are on the <a href="{url("refunds")}">cancellation and refund policy</a> page.'),
    ]
