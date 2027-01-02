#!/usr/bin/env python3
"""The site's prices and allowances must equal the backend's. tests/pricing_contract.json is a copy of mada-ai's
supabase/tests/pricing_contract.json; the backend tests check its own plan table against the same file.
Run: python3 tests/pricing_contract_test.py"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, '_src'))
import pricing as P  # noqa: E402

contract = json.load(open(os.path.join(ROOT, 'tests', 'pricing_contract.json')))
fails = []


def check(cond, msg):
    if not cond:
        fails.append(msg)


for row in contract['passes']:
    p = P.PASSES.get(row['id'])
    check(p is not None, f"missing pass {row['id']}")
    if p:
        for a, b in (('price', 'price_usd'), ('days', 'days'), ('interviews', 'interviews'), ('nour_minutes', 'nour_minutes'), ('coach_sessions', 'coach_sessions'), ('depth', 'depth'), ('opens', 'opens')):
            check((list(p[a]) if a == 'opens' else p[a]) == row[b], f"{row['id']}.{a}: site {p[a]} != contract {row[b]}")
for row in contract['passes']:
    p = P.PASSES.get(row['id'])
    check(not p or P.on_sale(p) == row['on_sale'], f"{row['id']}: on sale here {p and P.on_sale(p)}, in the contract {row['on_sale']}")
for row in contract['addons']:
    a = P.ADDONS.get(row['id'])
    check(a is not None, f"missing add-on {row['id']}")
    if a:
        for k, c in (('price', 'price_usd'), ('interviews', 'interviews'), ('nour_minutes', 'nour_minutes'), ('coach_sessions', 'coach_sessions')):
            check(a[k] == row[c], f"{row['id']}.{k}: site {a[k]} != contract {row[c]}")
check(set(P.PASSES) == {r['id'] for r in contract['passes']}, 'the site sells a pass the contract does not list')
check(set(P.ADDONS) == {r['id'] for r in contract['addons']}, 'the site sells an add-on the contract does not list')
check(P.COACH_SESSION_VALID_DAYS == contract['coach_session_valid_days'], 'coach session validity differs')
check(P.COACH_CANCEL_NOTICE_HOURS == contract['coach_cancel_notice_hours'], 'coach cancellation notice differs')

# The built pages must not still carry a retired price or offer.
# $100 and $200 are Mada Experts session prices, so they are checked only on the pages that sell Mada AI alone.
AI_ONLY = ('ai/index.html', 'academy/index.html', 'ai/learn/index.html')
OLD = [r'\$350\b', r'\$450\b', r'\bUnlimited Prep Pass\b', r'\bPrep Pass Plus\b', r'\bunlimited90\b', r'Get unlimited', r'Get (30|90)-Day Access', r'\$399\b', r'\$499\b', r'bought separately']
for rel in ('ai/index.html', 'expert/index.html', 'pricing/index.html', 'index.html', 'academy/index.html', 'terms/index.html', 'refunds/index.html', 'ai/learn/index.html'):
    path = os.path.join(ROOT, rel)
    if not os.path.exists(path):
        continue
    html = open(path, encoding='utf-8').read()
    for pat in OLD + ([r'\$100\b', r'\$200\b'] if rel in AI_ONLY else []):
        for m in re.finditer(pat, html):
            ctx = re.sub(r'\s+', ' ', html[max(0, m.start() - 60):m.end() + 40])
            if rel == 'terms/index.html' and 'unlimited' in pat.lower():
                continue
            check(False, f'{rel}: retired text {m.group(0)!r} near: {ctx}')

# The saving on the Complete card names what it compares, and the sum is right.
sold = {r['id']: r for r in contract['passes']}
one = next(r for r in contract['addons'] if r['id'] == 'coach_session')['price_usd']
pro, complete = sold['pro90'], sold['complete90']
saves = pro['price_usd'] + complete['coach_sessions'] * one - complete['price_usd']
shown = re.findall(r'class="plan-save">([^<]+)<', open(os.path.join(ROOT, 'pricing', 'index.html'), encoding='utf-8').read())
want = [f"The Pro Pass (${pro['price_usd']}) plus {complete['coach_sessions']} added expert sessions (${one} each) is ${saves + complete['price_usd']}. Complete saves you ${saves}."] if pro['on_sale'] else []
check(shown == want and saves > 0, f'pricing: the saving on Complete says {shown}, the sum gives {want}')

if fails:
    print('FAIL\n- ' + '\n- '.join(fails))
    sys.exit(1)
print(f"ok: {len(contract['passes'])} passes and {len(contract['addons'])} add-ons match the backend contract; no retired prices in the built pages")
