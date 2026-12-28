"""Checks the content files agree with each other. Run: python3 validate.py (from this folder)."""
import json, glob, os, sys
from pathlib import Path
here=os.path.dirname(os.path.abspath(__file__))
def L(p): return json.load(open(os.path.join(here,p),encoding='utf-8'))
errs=[]
for f in glob.glob(os.path.join(here,'**','*.json'),recursive=True): json.load(open(f,encoding='utf-8'))
sk=L('skills.k.json')['skills']; ids={s['id'] for s in sk}
for s in sk:
    for p in s['prerequisites']:
        if p not in ids: errs.append(('bad prereq',s['id'],p))
    if 'shows_print' in s and s['shows_print'] is not True: errs.append(('shows_print', s['id']))
plan=L('k_item_plan.json')['families']
at={t['id'] for t in L('answer-types.json')['types']}
ds={d['id'] for d in L('distractor-strategies.json')['strategies']}
ha={h['id'] for h in L('hint-actions.json')['actions']}
cov={}
for f in plan:
    for s in f['skills']:
        if s not in ids: errs.append(('plan skill missing',s))
        cov[s]=cov.get(s,0)+1
    for t in f['answer_types']:
        if t not in at: errs.append(('answer type',f['id'],t))
if set(cov)!=ids or any(v!=1 for v in cov.values()): errs.append(('coverage',len(cov),len(ids)))
for fn in ['templates/templates.generated.example.json','templates/templates.bank.example.json']:
    for t in L(fn)['templates']:
        for s in t['skills']:
            if s not in ids: errs.append(('template skill',t['template_id'],s))
        if t['answer']['type'] not in at: errs.append(('template answer',t['template_id']))
        fa=t.get('future_answer')
        if fa and fa['type'] not in at: errs.append(('future answer',t['template_id']))
        d=t['answer'].get('choices',{}).get('distractors')
        if d and d['strategy'] not in ds: errs.append(('strategy',t['template_id'],d['strategy']))
        for h in t['hints']:
            if h['action'] not in ha: errs.append(('hint',t['template_id'],h['action']))
for a in L('placement.json')['anchors']['math']+L('placement.json')['anchors']['reading']:
    if a not in ids: errs.append(('anchor',a))
# sight words
w=L('banks/dolch-sight-words.json')['words']
if len(w)!=92 or len({x['word'] for x in w})!=92: errs.append(('sight words',len(w)))
# letters / cvc gating
lt=L('banks/letters.json')['letters']; G={x['letter']:x['group'] for x in lt}
if len(G)!=26: errs.append(('letters',len(G)))
for e in L('banks/cvc-words.sample.json')['words']:
    if e['unlock_group']!=max(G[c] for c in e['word']): errs.append(('cvc group',e['word']))
# stats
sets={}
for x in w: sets.setdefault(x['set'],[]).append(x['word'])
# One module is one skill and one template (one format).
mods=L('modules.k.json')['modules']
seen=set(); pairs=set()
tpl_type={}
playable=[]
root=Path(here)
for path in sorted((root/'templates').glob('k-*.json')):
    if 'example' in path.name: continue
    playable.extend(json.loads(path.read_text(encoding='utf-8'))['templates'])
for tpl in playable:
    tpl_type[tpl['template_id']]=tpl['answer_type']
for m in mods:
    if m['skill_id'] not in ids: errs.append(('module skill', m['id']))
    if m['answer_type'] not in at: errs.append(('module format', m['id'], m['answer_type']))
    if tpl_type.get(m['template_id'])!=m['answer_type']: errs.append(('module one format', m['id'], m['answer_type']))
    key=(m['skill_id'], m['template_id'])
    if key in pairs: errs.append(('module duplicate', m['id']))
    pairs.add(key)
    if m['id'] in seen: errs.append(('module id', m['id']))
    seen.add(m['id'])
expected=set()
for tpl in playable:
    for sid in tpl['skills']:
        expected.add((sid, tpl['template_id']))
        if tpl['answer_type'] not in at: errs.append(('playable answer', tpl['template_id']))
if pairs!=expected: errs.append(('module coverage', len(pairs), len(expected), len(pairs-expected), len(expected-pairs)))
# Typed number-pad modules come after that skill's tap modules. A straight equation is last.
by_skill={}
for m in mods:
    by_skill.setdefault(m['skill_id'], []).append(m)
for sid, group in by_skill.items():
    seen_pad=False
    for m in group:
        if m['answer_type']=='number-pad':
            seen_pad=True
        elif seen_pad:
            errs.append(('typed after tap', sid, m['id']))
    pads=[m for m in group if m['answer_type']=='number-pad']
    equations=[m for m in pads if m['template_id'].endswith('equation')]
    if equations and pads[-1]['id']!=equations[-1]['id']:
        errs.append(('equation last', sid, pads[-1]['id']))
    if any(m.get('grade')!='K' for m in group):
        errs.append(('module grade', sid))
units=L('units.k.json')
listed=[]
for u in units['units']:
    if not 4<=len(u['modules'])<=6: errs.append(('unit size', u['id'], len(u['modules'])))
    for mid in u['modules']:
        if mid not in seen: errs.append(('unit module', u['id'], mid))
        listed.append(mid)
if len(listed)!=len(set(listed)) or set(listed)!=seen: errs.append(('unit coverage', len(listed), len(seen)))
lesson_ids=set()
for fn in ['lessons/k-math.json','lessons/k-reading.json','lessons/k-logic.json']:
    for row in L(fn)['lessons']:
        if row['module_id'] not in seen: errs.append(('lesson module', row['module_id']))
        if row['module_id'] in lesson_ids: errs.append(('lesson duplicate', row['module_id']))
        lesson_ids.add(row['module_id'])
        if row.get('guided_count',0)<1: errs.append(('lesson guided', row['module_id']))
if lesson_ids!=seen: errs.append(('lesson coverage', len(lesson_ids), len(seen)))
ops={'show','move','fade','hide','highlight','number-line','ten-frame','equation','axes','tiles','pairs','book','sort','compare'}
active={t['id'] for t in L('answer-types.json')['types'] if t.get('status')=='active'}
seen_lessons=set()
covered=set()
for path in sorted((root/'concept-lessons').glob('*.json')):
    doc=json.loads(path.read_text(encoding='utf-8'))
    if not doc.get('id') or doc['id'] in seen_lessons: errs.append(('concept id', path.name))
    seen_lessons.add(doc.get('id'))
    if not doc.get('title') or not doc.get('grade') or not doc.get('subject'): errs.append(('concept fields', path.name))
    if not doc.get('covers'): errs.append(('concept covers', path.name))
    for cover in doc.get('covers') or []:
        if str(cover).startswith('skill:'):
            if cover[6:] not in ids: errs.append(('concept skill', cover))
            else:
                for m in mods:
                    if m['skill_id']==cover[6:]: covered.add(m['id'])
        elif cover not in seen: errs.append(('concept module', cover))
        else: covered.add(cover)
    beats=doc.get('beats') or []
    if not beats: errs.append(('concept beats', path.name))
    turn=0
    length=0
    beat_ids=set()
    for beat in beats:
        if not beat.get('id') or beat['id'] in beat_ids: errs.append(('concept beat', beat.get('id')))
        beat_ids.add(beat.get('id'))
        if not beat.get('caption') or not (beat.get('narration') or {}).get('text'): errs.append(('concept narration', beat.get('id')))
        if not isinstance(beat.get('duration_ms'), int) or beat['duration_ms']<1000: errs.append(('concept duration', beat.get('id')))
        length += beat.get('duration_ms') or 0
        if beat.get('kind')=='your-turn':
            turn += 1
            check=beat.get('check') or {}
            if check.get('answer_type') not in active: errs.append(('concept answer', beat.get('id'), check.get('answer_type')))
        for action in beat.get('actions') or []:
            if action.get('op') not in ops: errs.append(('concept op', beat.get('id'), action.get('op')))
            if not isinstance(action.get('at_ms'), int) or action['at_ms']<0: errs.append(('concept action time', beat.get('id')))
    if turn<1: errs.append(('concept your-turn', doc.get('id')))
    if not 90000<=length<=180000: errs.append(('concept length', doc.get('id'), length))
for m in mods:
    if m['template_id']=='print/follow' and m['answer_type']!='build-sentence':
        errs.append(('ordered sentence tiles', m['id']))
gaps=sorted(seen-covered)
if gaps: errs.append(('concept coverage gaps', len(gaps), gaps))
print('concept lessons', len(seen_lessons), 'uncovered modules', len(gaps))
match_mods=[m for m in mods if m.get('answer_type')=='match-pairs']
if len(match_mods)<3: errs.append(('match modules', len(match_mods)))
print('modules',len(mods),'units',len(units['units']))
print('skills',len(ids),'families',len(plan))
print('sight sets',{k:len(v) for k,v in sets.items()})
thin=[]
for f in plan:
    n=len(f['skills']); per=f['pool_estimate']/n
    if per<f['min_pool_per_skill']: thin.append((f['id'],round(per),f['min_pool_per_skill']))
print('below pool guideline:',thin)
print('total pool estimate',sum(f['pool_estimate'] for f in plan))
print('mode counts',{m:sum(len(f['skills']) for f in plan if f['mode']==m) for m in ['generated','hybrid','bank']})
quest=L('quest.json')
subjects={r['subject'] for r in quest['realms']}
if subjects!={'Math','Reading','Logic'}: errs.append(('quest realms', sorted(subjects)))
for subject in ['Math','Reading','Logic']:
    if not quest['monsterNames'].get(subject) or not quest['monsterEmoji'].get(subject): errs.append(('quest monsters', subject))
if not quest['gearPieces'] or not quest['optional']: errs.append(('quest shop',))
for item in quest['optional']:
    if item['cost']<0 or item['kind'] not in ('pet','helmet','cloak','weapon'): errs.append(('quest item', item.get('id')))
for key in ('opening','battle','riddle','victory','defeat','shop','boss','retry'):
    if not quest['lines'].get(key): errs.append(('quest line', key))
rules=L('mastery-rules.json')
variety=rules.get('variety') or {}
if variety.get('distinctAnswersPerSet') is not True or variety.get('noConsecutiveSameAnswer') is not True:
    errs.append(('variety flags', variety))
economy=rules.get('quest') or {}
for key in ('firstPassGold','challengeGold','gearCost','bossRetryGoldCost'):
    if not isinstance(economy.get(key), int) or economy[key] < 0: errs.append(('quest gold', key))
battle_dir=os.path.join(os.path.dirname(__file__),'..','public','art','battle')
for sprite in ['hero-sword-idle.png','hero-sword-dash.png','hero-sword-attack.png','hero-sword-victory.png','hero-bow-idle.png','hero-bow-attack.png','hero-staff-idle.png','hero-staff-attack.png','fox-idle.png','fox-dash.png','fox-attack.png','fox-cheer.png','skeleton-idle.png','skeleton-attack.png','skeleton-hit.png','wraith-idle.png','wraith-attack.png','wraith-hit.png','troll-idle.png','troll-attack.png','troll-hit.png']:
    if not os.path.isfile(os.path.join(battle_dir, sprite)): errs.append(('missing battle sprite', sprite))
boss_dir=os.path.join(os.path.dirname(__file__),'..','public','art','bosses')
for portrait in [
    'boss-q1-crypt-warden.jpg','boss-q2-abyssal-shark.jpg','boss-q3-shadow-lion.jpg','boss-q4-obsidian-dragon.jpg',
    'boss-q1-crypt-warden-cutout.png','boss-q2-abyssal-shark-cutout.png','boss-q3-shadow-lion-cutout.png','boss-q4-obsidian-dragon-cutout.png',
    'boss-sw-q1-gravebound-stag.jpg','boss-sw-q2-moonfang-wolf.jpg','boss-sw-q3-hollow-archmage.jpg','boss-sw-q4-dread-hydra.jpg',
    'boss-sw-q1-gravebound-stag-cutout.png','boss-sw-q2-moonfang-wolf-cutout.png','boss-sw-q3-hollow-archmage-cutout.png','boss-sw-q4-dread-hydra-cutout.png',
    'boss-pp-q1-mirror-gargoyle.jpg','boss-pp-q2-ashen-colossus.jpg','boss-pp-q3-frost-mourner.jpg','boss-pp-q4-eclipse-lich.jpg',
    'boss-pp-q1-mirror-gargoyle-cutout.png','boss-pp-q2-ashen-colossus-cutout.png','boss-pp-q3-frost-mourner-cutout.png','boss-pp-q4-eclipse-lich-cutout.png',
]:
    if not os.path.isfile(os.path.join(boss_dir, portrait)): errs.append(('missing boss art', portrait))
map_dir=os.path.join(os.path.dirname(__file__),'..','public','art','map')
for art in ['world-hub-3path.jpg','world-map-bg.jpg']:
    if not os.path.isfile(os.path.join(map_dir, art)): errs.append(('missing map art', art))
realm_dir=os.path.join(os.path.dirname(__file__),'..','public','art','maps')
for art in ['realm-number-wilds-bg.jpg','realm-story-woods-bg.jpg','realm-puzzle-peaks-bg.jpg']:
    if not os.path.isfile(os.path.join(realm_dir, art)): errs.append(('missing realm map', art))
print('ERRORS' if errs else 'all checks passed',errs)
sys.exit(1 if errs else 0)
