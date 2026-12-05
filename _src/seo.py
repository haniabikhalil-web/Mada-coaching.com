"""Structured data (schema.org JSON-LD), one builder per page that has something a search engine can model.

Everything here must be a fact that is also on the page. No ratings, no review counts, no invented awards: a rich
result built on something a visitor cannot see is the kind of thing that gets a site penalised, and it would be
dishonest anyway. Prices come from config and the service table, so they cannot drift from what the page shows.
"""
import json

import config as C

ORG_ID = f'https://{C.DOMAIN}/#organization'
SITE_ID = f'https://{C.DOMAIN}/#website'


def _url(path=''):
    return f'https://{C.DOMAIN}/{path}'


def _block(obj):
    """One <script> tag. Separators without spaces keep the page small; ensure_ascii off so names read properly."""
    return ('<script type="application/ld+json">'
            + json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
            + '</script>')


def organization():
    return {
        '@type': 'Organization',
        '@id': ORG_ID,
        'name': 'Mada Coaching',
        'url': _url(),
        'email': C.EMAIL,
        'logo': _url('assets/img/og.png'),
        'description': ('Consulting career coaching: Mada Academy to learn case solving, Mada AI to practise '
                        'interviews, and one-to-one coaching from experienced consultants and interviewers.'),
        'founder': {'@type': 'Person', 'name': 'Hani Abi Khalil'},
    }


def website():
    return {
        '@type': 'WebSite',
        '@id': SITE_ID,
        'url': _url(),
        'name': 'Mada Coaching',
        'publisher': {'@id': ORG_ID},
        'inLanguage': 'en',
    }


def home():
    return _block({'@context': 'https://schema.org', '@graph': [organization(), website()]})


def breadcrumb(path, name):
    return {
        '@type': 'BreadcrumbList',
        'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': _url()},
            {'@type': 'ListItem', 'position': 2, 'name': name, 'item': _url(path + '/')},
        ],
    }


def academy(modules, lessons, videos, exercises, price):
    """A Course with a subscription offer. courseWorkload is the real figure the page quotes, not an estimate."""
    course = {
        '@type': 'Course',
        '@id': _url('academy/') + '#course',
        'name': 'Mada Academy',
        'url': _url('academy/'),
        'description': (f'A structured consulting case-solving curriculum: {modules} modules, {lessons} written '
                        f'lessons, {videos} animated walkthroughs and {exercises} marked exercises, with an AI '
                        f'tutor to talk each lesson through.'),
        'provider': {'@id': ORG_ID},
        'inLanguage': 'en',
        'educationalLevel': 'Beginner to advanced',
        'teaches': ['Case interview structuring', 'Business problem solving', 'Case maths',
                    'Market sizing', 'Profitability analysis', 'Consulting recruiting'],
        'hasCourseInstance': {
            '@type': 'CourseInstance',
            'courseMode': 'online',
            'courseWorkload': 'PT30H',
        },
        'offers': {
            '@type': 'Offer',
            'price': str(price),
            'priceCurrency': 'USD',
            'category': 'subscription',
            'availability': 'https://schema.org/InStock',
            'url': _url('academy/') + '#pricing',
        },
    }
    return _block({'@context': 'https://schema.org',
                   '@graph': [course, breadcrumb('academy', 'Mada Academy')]})


def mada_ai(practice_price, pass_price, maths_price):
    svc = {
        '@type': 'Service',
        '@id': _url('ai/') + '#service',
        'name': 'Mada AI',
        'url': _url('ai/'),
        'serviceType': 'Case interview practice and readiness assessment',
        'description': ('Practical consulting interview preparation: a readiness assessment, realistic AI case '
                        'interviews with a written report after each one, and timed case maths drills.'),
        'provider': {'@id': ORG_ID},
        'areaServed': 'Worldwide',
        'hasOfferCatalog': {
            '@type': 'OfferCatalog',
            'name': 'Mada AI',
            'itemListElement': [
                {'@type': 'Offer', 'name': 'AI case interview', 'price': str(practice_price),
                 'priceCurrency': 'USD'},
                {'@type': 'Offer', 'name': 'Practice Pass', 'price': str(pass_price),
                 'priceCurrency': 'USD', 'category': 'subscription'},
                {'@type': 'Offer', 'name': 'Case Math Mastery', 'price': str(maths_price),
                 'priceCurrency': 'USD', 'category': 'subscription'},
            ],
        },
    }
    return _block({'@context': 'https://schema.org',
                   '@graph': [svc, breadcrumb('ai', 'Mada AI')]})


def experts(offers):
    """offers: (name, price, description) for each live coaching offering, taken from the service table."""
    svc = {
        '@type': 'Service',
        '@id': _url('expert/') + '#service',
        'name': 'Mada Experts',
        'url': _url('expert/'),
        'serviceType': 'Consulting career coaching',
        'description': ('One-to-one coaching from experienced consultants and official interviewers: positioning '
                        'and CV, applications and networking, interview and offer preparation, and career '
                        'progression once you are in.'),
        'provider': {'@id': ORG_ID},
        'areaServed': 'Worldwide',
        'hasOfferCatalog': {
            '@type': 'OfferCatalog',
            'name': 'Coaching sessions',
            'itemListElement': [
                {'@type': 'Offer', 'name': name, 'price': str(price), 'priceCurrency': 'USD',
                 'description': desc}
                for name, price, desc in offers
            ],
        },
    }
    return _block({'@context': 'https://schema.org',
                   '@graph': [svc, breadcrumb('expert', 'Mada Experts')]})


def coaches_page(people):
    """people: (name, title) pairs. Only the coaches the page actually shows."""
    return _block({'@context': 'https://schema.org', '@graph': [{
        '@type': 'ItemList',
        'name': 'Mada coaches',
        'itemListElement': [
            {'@type': 'ListItem', 'position': i + 1,
             'item': {'@type': 'Person', 'name': name, 'jobTitle': title,
                      'worksFor': {'@id': ORG_ID}}}
            for i, (name, title) in enumerate(people)
        ],
    }, breadcrumb('coaches', 'Coaches')]})


def faq(pairs):
    """pairs: (question, plain-text answer). Only for answers a visitor can read on the page."""
    return _block({'@context': 'https://schema.org', '@graph': [{
        '@type': 'FAQPage',
        'mainEntity': [
            {'@type': 'Question', 'name': q,
             'acceptedAnswer': {'@type': 'Answer', 'text': a}}
            for q, a in pairs
        ],
    }]})


def about():
    return _block({'@context': 'https://schema.org',
                   '@graph': [organization(), breadcrumb('about', 'About')]})
