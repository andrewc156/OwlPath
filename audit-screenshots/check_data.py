from pathlib import Path
import json,re,collections as C,networkx as nx
root=Path(__file__).resolve().parents[1];d=root/'data/2026-2027'; read=lambda p:json.loads(p.read_text()); rows=C.defaultdict(list); totals=C.Counter(); ext=set(); raw={}
for f in (root/'.cache/http').glob('*.url'):
 if 'cur_cat_oid=84&' not in f.read_text() or not f.with_suffix('.txt').exists():continue
 t=f.with_suffix('.txt').read_text().replace('\xa0',' ')
 for m in re.finditer(r'^([A-Z]{2,4} \d{4}[A-Z]?): ([^\n]+)\n(.+?)\nDescription\s*\n',t,re.M|re.S):
  raw[m[1]]=m[3].strip()
def leaves(x):
 if isinstance(x,str):yield (x,False)
 elif isinstance(x,dict):
  if 'and' in x or 'or' in x:
   for v in next(iter(x.values())):yield from leaves(v)
  else:yield (x.get('course',x.get('external')),'external' in x)
for m in read(d/'majors.json'):
 cs=read(d/m['id']/'courses.json')['courses'];ids={c['id'] for c in cs};g=nx.DiGraph();g.add_nodes_from(ids);adj=set();totals['duplicates']+=len(cs)-len(ids)
 for c in cs:
  id=c['id'];rows[id].append((m['id'],c));totals['rows']+=1;totals['malformed']+=not bool(re.fullmatch(r'[A-Z]{2,4} \d{4}[A-Z]?',id))
  for k in ['title','credits','description','catalogYear','term']:totals['blank '+k]+=not bool(c.get(k))
  for k in ['prereqs','coreqs']:
   for s,e in leaves(c[k]):
    if e:ext.add(s);continue
    totals['dangling']+=s not in ids;adj.update([s,id])
    if k=='prereqs':g.add_edge(s,id)
 totals['cycles']+=len(list(nx.simple_cycles(g)));totals['isolated rows']+=len(ids-adj)
cat=read(d/'catalog/undergraduate/catalog-courses.json')['courses']; everywhere=set(cat)|set(read(d/'catalog/graduate/catalog-courses.json')['courses'])
print(totals,'unique',len(rows),'external absent catalog',sorted(ext-everywhere))
print('inconsistent metadata',[(k,{(v['title'],v['credits']) for _,v in vs}) for k,vs in rows.items() if len({(v['title'],v['credits']) for _,v in vs})>1][:20])
ids='AAE 1001L;CSE 1321;CSE 1321L;CSE 2300;CS 3305;CS 3622;CSE 3801;AI 3642;STAT 3125;MATH 1190;MATH 2202;MATH 2203;MATH 3260;BIOL 1107;BIOL 1108;CHEM 1212;PHYS 2212;ACCT 2102;ECON 2106;CS 4850'.split(';')
for id in ids:
 if id not in rows:continue
 m,c=next(((m,c) for m,c in rows[id] if m=='bs-cs'),rows[id][0]);print(id,m,raw.get(id,'NO RAW')[:650].replace('\n',' '),'|',c['prereqs'],c['coreqs'],c['notes'])
