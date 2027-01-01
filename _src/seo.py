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
        'description': ('Consulting interview preparation built around Middle East recruiting: Mada Academy to learn case solving, '
                        'Mada AI Interviews to practise interviews, and one-to-one coaching from experienced consultants.'),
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


def crumbs(path, name, parent=None):
    """A page whose only structured data is where it sits. parent: (path, name) for a page one level down."""
    b = breadcrumb(path, name)
    if parent:
        b['itemListElement'].insert(1, {'@type': 'ListItem', 'position': 2, 'name': parent[1], 'item': _url(parent[0] + '/')})
        b['itemListElement'][2]['position'] = 3
    return _block({'@context': 'https://schema.org', '@graph': [b]})


def guide(path, title, desc, updated):
    """One guide. The author is Mada: no person is named, because none is named on the page."""
    art = {
        '@type': 'Article', 'headline': title, 'description': desc, 'url': _url(path + '/'), 'mainEntityOfPage': _url(path + '/'),
        'dateModified': updated, 'inLanguage': 'en', 'isAccessibleForFree': True, 'image': _url('assets/img/og.png'),
        'author': {'@id': ORG_ID}, 'publisher': {'@id': ORG_ID},
    }
    b = breadcrumb('resources', 'Guides')
    b['itemListElement'].append({'@type': 'ListItem', 'position': 3, 'name': title, 'item': _url(path + '/')})
    return _block({'@context': 'https://schema.org', '@graph': [art, b, organization()]})


def guide_list(pairs):
    return _block({'@context': 'https://schema.org', '@graph': [
        {'@type': 'ItemList', 'name': 'Consulting recruiting guides',
         'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': t, 'url': _url(f'resources/{s}/')} for i, (s, t) in enumerate(pairs)]},
        breadcrumb('resources', 'Guides')]})


def academy(modules, lessons, videos, exercises, price):
    """A Course whose offer is Mada Academy on its own. courseWorkload is the real figure the page quotes, not an estimate."""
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
            'name': 'Mada Academy, 90 days',
            'description': 'One payment for 90 days: every lesson, video and exercise, case maths drills and an hour of live voice with Nour. No automatic renewal.',
            'price': str(price),
            'priceCurrency': 'USD',
            'availability': 'https://schema.org/InStock',
            'url': _url('academy/') + '#pricing',
        },
    }
    return _block({'@context': 'https://schema.org',
                   '@graph': [course, breadcrumb('academy', 'Mada Academy')]})


def mada_ai(PR):
    """JSON-LD for the Mada AI Interviews page. PR is _src/pricing.py: the passes and add-ons are listed from it, never typed here."""
    def offer(item, days=None):
        o = {'@type': 'Offer', 'name': item['name'], 'price': str(item['price']), 'priceCurrency': PR.CURRENCY,
             'availability': 'https://schema.org/InStock', 'url': _url('ai/') + '#pricing'}
        if days:
            o['description'] = f'One payment for {days} days of access. No automatic renewal.'
        return o
    svc = {
        '@type': 'Service',
        '@id': _url('ai/') + '#service',
        'name': 'Mada AI Interviews',
        'url': _url('ai/'),
        'serviceType': 'Consulting interview preparation',
        'description': ('Realistic AI case and fit interviews with a scored report after each one, coaching for your '
                        'behavioural stories and a free readiness check.'),
        'provider': {'@id': ORG_ID},
        'areaServed': 'Worldwide',
        'hasOfferCatalog': {
            '@type': 'OfferCatalog',
            'name': 'Mada passes',
            'itemListElement': [offer(p, p['days']) for p in PR.pass_list() if 'mocks' in p['opens'] and PR.on_sale(p)],
        },
    }
    return _block({'@context': 'https://schema.org',
                   '@graph': [svc, breadcrumb('ai', 'Mada AI Interviews')]})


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
            'name': 'Mada Experts services',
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
