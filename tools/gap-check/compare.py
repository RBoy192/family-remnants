import json, sys
A=json.load(open(sys.argv[1])); B=json.load(open(sys.argv[2]))
print('errors', sum('err' in r for r in A+B))
def tot(R,k,key): return sum((r[k][key] or 0) for r in R)
for org in ['echo','zigzag','row',None]:
  I=[i for i in range(len(A)) if org is None or A[i]['c']['o']['org']==org]
  print('==', org or 'all', len(I))
  for k in ['sqSum','sqMax','W','gap','maxGap','cross','thru','over','apart','off','outside','overIn']:
    a=[A[i] for i in I]; b=[B[i] for i in I]
    print(f"  {k:7s} shown {tot(a,'m',k):>9} -> {tot(b,'m',k):>9}  (fresh {tot(a,'f',k):>9} -> {tot(b,'f',k):>9})  worse {sum((y['m'][k] or 0)>(x['m'][k] or 0)+2 for x,y in zip(a,b)):3d} better {sum((y['m'][k] or 0)<(x['m'][k] or 0)-2 for x,y in zip(a,b)):3d}")
print('ms', sum(r['ms'] for r in A), sum(r['ms'] for r in B))
