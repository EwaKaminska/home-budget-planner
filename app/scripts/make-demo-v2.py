# Makes the v2 demo budget (src/budget/demo-budget.json) from the old demo (../demo-data/demo-budget.json).
# Run from app/: python3 scripts/make-demo-v2.py
# Old lines were one Planned/Actual pair per name and month; here they become single items
# (shopping split into several trips), plus places, goals, recurring rules, plans and a savings withdrawal.
# The anchor month is 2026-12 ("today" = 2026-12-05); the app shifts all dates so the anchor is the current month.
import json, random, calendar, os
here = os.path.dirname(os.path.abspath(__file__))
old = json.load(open(os.path.join(here, '..', '..', 'demo-data', 'demo-budget.json')))
cats_old = {c['id']: c['name'] for c in old['categories']}
rnd = random.Random(7)
TODAY = '2026-12-05'
nid = iter(range(1, 10_000))
def id_(p): return f'{p}{next(nid):04d}'

C = {}  # key -> category
def cat(key, group, name, plan=None, month=None):
    c = {'id': id_('c'), 'group': group, 'name': name}
    if plan is not None: c['plan'] = plan
    if month: c['month'] = month
    C[key] = c
cat('salary', 'income', 'Salary')
cat('side', 'income', 'Side job')
cat('groceries', 'expenses', 'Groceries', 170000)
cat('eating', 'expenses', 'Eating out', 35000)
cat('household', 'expenses', 'Household', 20000)
cat('transport', 'expenses', 'Transport', 45000)
cat('health', 'expenses', 'Health & personal', 12000)
cat('gifts', 'expenses', 'Gifts', 25000)
cat('trips', 'expenses', 'Trips')
cat('xmas', 'expenses', 'Christmas gifts', 60000, '2026-12')   # one-month category
cat('rent', 'bills', 'Rent', 320000)
cat('energy', 'bills', 'Energy', 75000)
cat('telecom', 'bills', 'Internet & phone', 17000)
cat('subs', 'bills', 'Subscriptions', 20000)
cat('insurance', 'bills', 'Insurance')
cat('carloan', 'debt', 'Car loan')
cat('card', 'debt', 'Credit card')
cat('emergency', 'savings', 'Emergency fund')
cat('holidays', 'savings', 'Holidays')
cat('invest', 'savings', 'Investments')

P = {}
def place(key, name, groups, other=False):
    p = {'id': id_('p'), 'name': name, 'groups': groups}
    if other: p['other'] = True
    P[key] = p
place('other', 'Other', ['income', 'expenses', 'bills', 'debt', 'savings'], True)
place('biedronka', 'Biedronka', ['expenses'])
place('lidl', 'Lidl', ['expenses'])
place('orlen', 'Orlen', ['expenses'])
place('rossmann', 'Rossmann', ['expenses'])
place('ikea', 'IKEA', ['expenses'])
place('allegro', 'Allegro', ['expenses'])
place('employer', 'Northwind Ltd', ['income'])
place('landlord', 'Landlord', ['bills'])
place('pge', 'PGE', ['bills'])
place('mbank', 'mBank', ['savings', 'debt'])
place('xtb', 'XTB', ['savings'])

G = {
  'hol': {'id': id_('g'), 'name': 'Holidays 2027', 'target': 1200000, 'deadline': '2027-07-31'},
  'sofa': {'id': id_('g'), 'name': 'New sofa', 'target': 400000, 'deadline': '2027-03-31'},
}

items, rules = [], []
def d(month, day):
    y, m = map(int, month.split('-'))
    return f'{month}-{min(day, calendar.monthrange(y, m)[1]):02d}'
def item(group, title, ck, pk, amount, date, **kw):
    it = {'id': id_('i'), 'group': group, 'title': title, 'categoryId': C[ck]['id'], 'placeId': P[pk]['id'],
          'amount': int(amount), 'date': date, 'done': date <= TODAY}
    for k, v in kw.items():
        if v is not None: it[k] = v
    items.append(it)
    return it

# Recurring rules: start in January (or later); items for Jan..Dec are written out, so the rule's "done" list holds them.
def rule(group, title, ck, pk, amount, start, repeat, until=None, **kw):
    r = {'id': id_('r'), 'start': start, 'repeat': repeat, 'done': [],
         'template': {'group': group, 'title': title, 'categoryId': C[ck]['id'], 'placeId': P[pk]['id'], 'amount': amount, **{k: v for k, v in kw.items() if v is not None}}}
    if until: r['until'] = until
    rules.append(r)
    return r
def from_rule(r, date, amount=None, done=None):
    t = r['template']
    it = item(t['group'], t['title'], [k for k, c in C.items() if c['id'] == t['categoryId']][0],
              [k for k, p in P.items() if p['id'] == t['placeId']][0], amount if amount is not None else t['amount'], date,
              ruleId=r['id'], direction=t.get('direction'), goalId=t.get('goalId'), note=t.get('note'))
    if done is not None: it['done'] = done
    r['done'].append(date)
    return it

months = [f'2026-{m:02d}' for m in range(1, 13)]
old_by = {}
for l in old['lines']:
    old_by[(l['month'], l['name'])] = l
def amt(month, name):
    l = old_by.get((month, name))
    if not l: return 0
    a = l.get('actual')
    # November in the old demo was half-filled; it's in the past now, so use the plan where Actual is missing.
    return a if (a and not (month == '2026-11' and a < l['planned'] * 0.6)) else l['planned']

r_salary = rule('income', 'Salary', 'salary', 'employer', 850000, '2026-01-10', {'kind': 'monthly', 'interval': 1})
r_rent = rule('bills', 'Rent', 'rent', 'landlord', 320000, '2026-01-01', {'kind': 'monthly', 'interval': 1}, note='Transfer by the 1st, account in the lease')
r_net = rule('bills', 'Internet', 'telecom', 'other', 8000, '2026-01-15', {'kind': 'monthly', 'interval': 1})
r_phone = rule('bills', 'Phone', 'telecom', 'other', 9000, '2026-01-20', {'kind': 'monthly', 'interval': 1})
r_gym = rule('bills', 'Gym', 'subs', 'other', 14000, '2026-01-05', {'kind': 'monthly', 'interval': 1})
r_stream = rule('bills', 'Streaming', 'subs', 'other', 6000, '2026-01-12', {'kind': 'monthly', 'interval': 1})
r_power = rule('bills', 'Electricity', 'energy', 'pge', 52000, '2026-01-18', {'kind': 'monthly', 'interval': 2}, note='Billed every two months')
r_heat = rule('bills', 'Heating', 'energy', 'other', 45000, '2026-01-22', {'kind': 'monthly', 'interval': 1})
r_loan = rule('debt', 'Car loan installment', 'carloan', 'mbank', 120000, '2026-01-25', {'kind': 'monthly', 'interval': 1}, until='2027-12-25')
r_emerg = rule('savings', 'Emergency fund', 'emergency', 'mbank', 100000, '2026-01-11', {'kind': 'monthly', 'interval': 1}, direction='deposit')
r_hol = rule('savings', 'Holiday savings', 'holidays', 'mbank', 50000, '2026-01-11', {'kind': 'monthly', 'interval': 1}, direction='deposit', goalId=G['hol']['id'])
r_etf = rule('savings', 'ETF purchase', 'invest', 'xtb', 30000, '2026-03-28', {'kind': 'monthly', 'interval': 1}, direction='deposit')
r_bus = rule('expenses', 'Weekend groceries', 'groceries', 'lidl', 18000, '2026-12-05', {'kind': 'weekly', 'interval': 1, 'weekdays': [6]},
             note='Big shop for the week')

for m in months:
    from_rule(r_salary, d(m, 10))
    from_rule(r_rent, d(m, 1))
    from_rule(r_net, d(m, 15)); from_rule(r_phone, d(m, 20)); from_rule(r_gym, d(m, 5)); from_rule(r_stream, d(m, 12))
    if int(m[5:]) % 2 == 1: from_rule(r_power, d(m, 18), amt(m, 'Electricity') * 2 or 52000)
    from_rule(r_heat, d(m, 22), amt(m, 'Heating') or 45000)
    from_rule(r_loan, d(m, 25))
    from_rule(r_emerg, d(m, 11)); from_rule(r_hol, d(m, 11))
    if m >= '2026-03': from_rule(r_etf, d(m, 28))
    side = amt(m, 'Side job')
    if side: item('income', 'Side job: design project', 'side', 'other', side, d(m, 27), note=None)
    # shopping: split the old monthly total into trips
    for name, ck, places_, n in [('Groceries', 'groceries', ['biedronka', 'lidl', 'biedronka', 'other'], 7),
                                 ('Eating out', 'eating', ['other'], 3), ('Fuel', 'transport', ['orlen'], 3),
                                 ('Pharmacy', 'health', ['rossmann', 'other'], 2)]:
        total = amt(m, name)
        if not total: continue
        if m == '2026-12':
            total = total * 5 // 31 if name != 'Eating out' else 0   # only the first five days are spent
            n = 2 if name == 'Groceries' else 1
            if not total: continue
        cuts = sorted(rnd.sample(range(1, 100), n - 1))
        parts = [b - a for a, b in zip([0] + cuts, cuts + [100])]
        days = sorted(rnd.sample(range(1, 29 if m != '2026-12' else 5), n))
        titles = {'Groceries': ['Groceries', 'Weekly shop', 'Groceries', 'Bread and milk'], 'Eating out': ['Lunch with Mira', 'Pizza night', 'Coffee and cake'],
                  'Fuel': ['Fuel'], 'Pharmacy': ['Pharmacy', 'Toiletries']}[name]
        for i, (p, day) in enumerate(zip(parts, days)):
            item('expenses', titles[i % len(titles)], ck, places_[i % len(places_)], total * p // 100, d(m, day))
    g = amt(m, 'Gifts')
    if g and m != '2026-12': item('expenses', 'Birthday gift', 'gifts', 'allegro', g * 0.8, d(m, 14))
    t = amt(m, 'Trips')
    if t and m != '2026-12': item('expenses', 'Weekend trip', 'trips', 'other', t * 0.9, d(m, 19))
    if m == '2026-03': item('bills', 'Car insurance (year)', 'insurance', 'other', 180000, d(m, 8))

# goal-linked items, household, credit card, withdrawal
item('expenses', 'Hotel deposit', 'trips', 'other', 120000, '2026-11-17', goalId=G['hol']['id'], note='Crete, 2nd–9th July')
item('expenses', 'Final payment for hotel', 'trips', 'other', 280000, '2027-06-15', goalId=G['hol']['id'])
item('expenses', 'Blanket for the dining room', 'household', 'ikea', 15999, '2026-11-08')
item('expenses', 'Cleaning supplies', 'household', 'rossmann', 5320, '2026-12-03', formula='2*14,99+23,22')
item('expenses', 'Christmas gifts for parents', 'xmas', 'allegro', 45000, '2026-12-14')
item('expenses', 'Gifts for kids', 'xmas', 'ikea', 25000, '2026-12-18', note='Ask Ola about sizes')
item('savings', 'Sofa savings', 'emergency', 'mbank', 50000, '2026-12-02', direction='deposit', goalId=G['sofa']['id'])
item('debt', 'Credit card repayment', 'card', 'mbank', 64000, '2026-12-08')
item('expenses', 'Car repair', 'transport', 'other', 150000, '2026-12-03', note='Brakes and tyres')
item('savings', 'From emergency fund: car repair', 'emergency', 'mbank', 150000, '2026-12-03', direction='withdrawal')
# Savings used for everyday spending (the amber warning in Month and Year; owner, 7 Dec 2026): March, the month that
# overspent the most, ran short and took money from the emergency fund for everyday costs.
item('savings', 'From emergency fund: everyday costs', 'emergency', 'mbank', 80000, '2026-03-26', direction='withdrawal', purpose='everyday')

budget = {
  'version': 2,
  'anchorMonth': '2026-12',
  'categories': list(C.values()), 'places': list(P.values()), 'goals': list(G.values()),
  'items': sorted(items, key=lambda i: i['date']), 'rules': rules,
  'plans': {'groups': {'expenses': 350000, 'income': 980000, 'savings': 180000}},
  'monthPlans': {'2026-12': {'categories': {C['gifts']['id']: 0, C['groceries']['id']: 190000}, 'groups': {'expenses': 400000}}},
  'openings': {'2026-01': 2500000},  # starts with 25 000 zł on 1 January (was added to the JSON by hand; now made here)
}
out = os.path.join(here, '..', 'src', 'budget', 'demo-budget.json')
os.makedirs(os.path.dirname(out), exist_ok=True)
json.dump(budget, open(out, 'w'), indent=2, ensure_ascii=False)
print(len(items), 'items,', len(rules), 'rules ->', os.path.relpath(out))
