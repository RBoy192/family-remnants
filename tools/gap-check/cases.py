# Writes cases.json: 3 layouts x 30 start people x 5 view distances, each with 0-3 random clicks,
# about a third ending with "Open all the way down" on someone in view. [personal-removed]e seed = same cases.
import json, random, sys
random.seed(7)
roots = ['START','W0NIK','QT71C','AIVCZ','OPATO','UZW0S','C08L9','K94K6','HK7IU','R5ST4','ZAKDW','SJ7RS','AJOJ4','LS79C','IUKRL','S4EWK','CW4O7','DVNW6','AWFZM','FJHVG','BSF7C','DJ4E9','Y169P','Z0UYR','UYSPK','KCCOX','SD5EU','LYKU8','AC2EY','P6126']
views = [(1,1,1),(2,2,1),(2,2,2),(3,3,2),(1,2,1)]
cases = []
for org in ['echo','zigzag','row']:
  for r in roots:
    for (v,u,h) in views:
      steps = random.choice([0,1,2,3]); down = random.random() < .35
      cases.append({'o':{'org':org,'v':v,'u':u,'h':h,'root':r,'picks':[]},'seed':random.randint(1,10**6),'steps':max(steps,1 if down else 0),'down':down})
if len(sys.argv) > 2 and sys.argv[2] == 'up':
  for c in cases: c['o']['dir'] = 'up'
json.dump(cases, open(sys.argv[1] if len(sys.argv) > 1 else 'cases.json','w')); print(len(cases), 'cases')
