"""Thí nghiệm rút gọn 24 s. Sổ cái tiền gas biểu diễn bằng USDC."""
from .live import Market
from .abm import Agent
from .kiem_tra_s0 import health_factor

class PolicyAgent(Agent):
    def options(self,q,revenue,pools,gas,price=1800):
        rows=super().options(q,revenue,pools,gas,price)
        reward=self.market.reward(q)
        for row in rows:
            if row['ev'] is not None:
                probability=.5 if row['source'] in ('O','Fl') else .35
                row['ev']+=probability*reward
        return rows

class Experiment(Market):
    def __init__(self,policy,seed,gas,flash,n=3,**market_options):
        super().__init__(gas=gas,flash=flash,seed=seed,n=n,**market_options)
        self.policy=policy
        self.cap=0 if policy=='M0' else 90
        self.spent=0
        self.unsafe_ms=0
        self.entries=[]
        for i,agent in enumerate(self.agents):
            self.agents[i]=PolicyAgent(**vars(agent))
            self.agents[i].market=self
        self.initial=[a.wallet+a.deposit for a in self.agents]
        self.loans=[]

    def reward(self,q):
        return min(self.cap-self.spent,q*.005) if self.policy=='M1' else 0

    def entry(self,i,kind,amount):
        self.entries.append(dict(ms=self.ms,agent=self.agents[i].name,kind=kind,amount=amount))

    def register(self,choices):
        for i,(agent,yes) in enumerate(zip(self.agents,choices)):
            agent.credit=yes
            if yes:
                subsidy=min(10, self.cap-self.spent) if self.policy=='M2' else 0
                self.spent+=subsidy
                agent.wallet-=20-subsidy
                self.entry(i,'Phí duy trì',-20)
                self.entry(i,'Hỗ trợ duy trì',subsidy)

    def receipt(self,i,opp,src,q,funding):
        a=self.agents[i]
        before=a.borrowed
        win=not funding and self.open==opp
        reward=self.reward(q) if win else 0
        old_wallet=a.wallet
        super().receipt(i,opp,src,q,funding)
        if win:
            self.entry(i,'Chênh lệch swap sau phí flash nếu có',a.wallet-old_wallet)
        if a.borrowed>before:
            self.loans.append((i,self.ms,a.borrowed-before,src))
            self.entry(i,'Giải ngân '+src,a.borrowed-before)
        cost=self.gas*(1.5 if src=='Fl' else 1)
        # Gas do ví ETH riêng chi trả; chuyển đổi USDC để tính lợi ích.
        self.entry(i,'Gas',-cost)
        if reward:
            a.wallet+=reward
            self.spent+=reward
            self.entry(i,'Thưởng thành công',reward)

    def finish(self):
        while self.queue and self.queue[0][0]<=24000:
            t=self.queue[0][0]
            if health_factor(self.collateral,self.price,self.debt)<1:
                self.unsafe_ms+=t-self.ms
            self.advance(t)
        if health_factor(self.collateral,self.price,self.debt)<1:
            self.unsafe_ms+=24000-self.ms
        self.advance(24000)
        for i,t,amount,src in self.loans:
            interest=amount*(.08 if src=='Cr' else .0325)*(24000-t)/1000/31536000
            self.agents[i].borrowed-=amount
            self.agents[i].wallet-=interest
            self.entry(i,'Hoàn gốc '+src,-amount)
            self.entry(i,'Lãi '+src,-interest)
        gains=[a.wallet+a.deposit-self.initial[i]+sum(e['amount'] for e in self.entries
               if e['agent']==a.name and e['kind']=='Gas') for i,a in enumerate(self.agents)]
        return dict(n=len(self.agents),policy=self.policy,cap=self.cap,spent=self.spent,processed=15000-self.debt,
                    unsafe=self.unsafe_ms/1000,gains=gains,ledger=self.entries,events=self.events)

from functools import lru_cache

@lru_cache(maxsize=96)
def prepare(policy, gas, n):
    decisions=[]
    for i in range(n):
        differences=[]
        # Ba tình huống chuẩn bị tổng hợp; seed riêng với kỳ đánh giá.
        for j,(price,gas_factor,flash) in enumerate([(1850,1,30000),(1800,2,30000),(1800,1,5000)]):
            pair=[]
            for access in (False,True):
                m=Experiment(policy,10000+j,gas*gas_factor,flash,n=n)
                m.queue=[e for e in m.queue if e[3]!='price']
                from heapq import heapify
                heapify(m.queue)
                m.schedule(0,1,'price',price)
                for k,a in enumerate(m.agents):
                    a.credit=(k!=i or access)
                pair.append(m.finish()['gains'][i])
            differences.append(pair[1]-pair[0])
        benefit=sum(differences)/3
        remaining=max(0,90-10*sum(d['registered'] for d in decisions))
        fee=20-min(10,remaining) if policy=='M2' else 20
        decisions.append(dict(agent=f'L{i+1:02}',benefit=benefit,fee=fee,registered=benefit>fee))
    return tuple(decisions)

def compare(seed,gas,scarce,n=3):
    results=[]
    for policy in ('M0','M1','M2'):
        decisions=[dict(d) for d in prepare(policy,gas,n)]
        m=Experiment(policy,seed,gas,5000 if scarce else 30000,n=n)
        m.register([d['registered'] for d in decisions])
        r=m.finish()
        for d in decisions:
            d['used']=any(e['agent']==d['agent'] and e['kind']=='Giải ngân Cr' for e in r['ledger'])
        r.update(decisions=decisions,seed=seed)
        results.append(r)
    return results
