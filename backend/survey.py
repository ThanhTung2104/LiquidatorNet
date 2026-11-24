from .experiment import compare

def survey(n,first,count,gas,scarce):
    records=[]
    for seed in range(first,first+count):
        for r in compare(seed,gas,scarce,n):
            ds=r['decisions']
            records.append(dict(n=n,seed=seed,gas=gas,flash=5000 if scarce else 30000,
                policy=r['policy'],cap=r['cap'],spent=r['spent'],processed=r['processed'],
                unsafe=r['unsafe'],registered=sum(d['registered'] for d in ds),
                used=sum(d['used'] for d in ds),gain=sum(r['gains']),
                reverts=sum(e['state']=='Hoàn tác' for e in r['events'])))
    return records
