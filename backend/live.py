"""One local teaching session. Simulation milliseconds, accelerated market updates."""
from random import Random
from math import sqrt
from heapq import heappop, heappush
from time import monotonic
from .abm import create_agents
from .kiem_tra_s0 import swap_output, health_factor


class Market:
    def __init__(self, gas=2, reverse=False, falling=True, flash=30000, simultaneous=True, seed=1, n=3, initial_price=1800, collateral=10, debt=15000, shallow=False):
        self.seed = seed
        self.simultaneous = simultaneous
        self.network = [Random(f"{seed}:L{i+1:02}") for i in range(n)]
        self.reaction = [Random(f"{seed}:reaction:L{i+1:02}").uniform(.9, 1.1)
                         for i in range(n)]
        self.gas = gas
        self.price = 2000
        self.collateral, self.debt = collateral, debt
        self.initial_debt = debt
        self.x, self.y = (100., 200000.) if shallow else (1000., 2000000.)
        phases = [750,450,150] if reverse else [150,450,750]
        self.agents = create_agents(n, phases)
        self.pools = dict(Dp=sum(a.deposit for a in self.agents), Cb=30000, Cr=30000, Fl=flash)
        self.pending, self.tried = {}, {}
        self.events, self.queue = [], []
        self.serial = self.number = self.ms = 0
        self.open = None
        self.running = True
        self.anchor = monotonic()
        for t,price in [(0,1800),(8000,1700),(16000,1600)]:
            self.schedule(t,1,'price',initial_price * (price/1800 if falling else 1))
        for i,a in enumerate(self.agents):
            self.schedule(0 if simultaneous else a.phase,2,'observe',i)

    def schedule(self,t,priority,kind,*args):
        self.serial += 1
        heappush(self.queue,(t,priority,self.serial,kind,args))

    def log(self,agent,state,reason,opp=None,**fields):
        self.events.append(dict(ms=self.ms,agent=agent,state=state,reason=reason,
                                opp=opp,price=self.price,**fields))

    def open_if_unsafe(self):
        if self.open or self.collateral <= 1e-12 or self.debt <= 1e-12 or health_factor(self.collateral,self.price,self.debt)>=1:
            return
        self.number+=1
        self.open=f'C{self.number:02}'
        self.q=min(self.debt*.5,self.collateral*self.price/1.05)
        self.log('Oracle','Mở cơ hội','Khoản vay dưới ngưỡng an toàn',self.open,q=self.q)

    def observe(self,i):
        a=self.agents[i]
        self.schedule(self.ms+(1000 if self.simultaneous else (1000,2000,4000)[i % 3]),2,'observe',i)
        if i in self.pending:
            return
        if not self.open or self.tried.get(i)==self.open:
            self.log(a.name,'Quan sát','Chờ cơ hội mới',self.open,wallet=a.wallet,debt=a.borrowed)
            return
        self.log(a.name,'Quan sát','Đọc trạng thái khoản vay và các bể vốn',self.open,
                 wallet=a.wallet,debt=a.borrowed,q=self.q)
        self.tried[i]=self.open
        amount=self.q*1.05/self.price
        revenue=swap_output(amount,self.x,self.y)
        rows=a.options(self.q,revenue,self.pools,self.gas,self.price,
                       remaining_ms=24000-self.ms)
        best=max((r for r in rows if r['ev'] is not None),key=lambda r:r['ev'],default=None)
        src=best['source'] if best and best['ev']>0 else ''
        state=('Huy động vốn' if src in ('Dp','Cb','Cr') else 'Sẵn sàng') if src else 'Đứng ngoài'
        self.log(a.name,state,('EV cao nhất: '+src) if src else 'Không có EV dương',
                 self.open,options=rows,wallet=a.wallet,debt=a.borrowed,
                 debt_cb=a.borrowed_cb,debt_cr=a.borrowed_cr,q=self.q)
        if src:
            self.pending[i]=self.open
            reaction_ms=int(100*self.reaction[i])
            self.schedule(self.ms+reaction_ms,2,'send',i,self.open,src,self.q,src in ('Dp','Cb','Cr'))

    def receipt(self,i,opp,src,q,funding):
        a=self.agents[i]
        self.pending.pop(i,None)
        if funding:
            amount=max(0,q-a.wallet) if src in ('Dp','Cb','Cr') else q
            if self.pools[src]<amount:
                self.log(a.name,'Hoàn tác','Bể thiếu vốn',opp)
                return
            self.pools[src]-=amount
            if src=='Dp':
                a.wallet+=amount
                a.deposit-=amount
            else:
                a.borrowed+=amount
                a.wallet+=amount
                if src=='Cb':
                    a.borrowed_cb+=amount
                else:
                    a.borrowed_cr+=amount
            self.log(a.name,'Sẵn sàng','Đã nhận vốn; kiểm tra lại cơ hội',opp,wallet=a.wallet,debt=a.borrowed)
            if self.open==opp:
                self.pending[i]=opp
                self.schedule(self.ms+100,2,'send',i,opp,src,q,False)
            return
        if self.open!=opp:
            self.log(a.name,'Hoàn tác','Cơ hội đã đóng trước giao dịch này',opp)
            a.record_attempt(src, False)
            return
        seized=q*1.05/self.price
        revenue=swap_output(seized,self.x,self.y)
        fee=q*.0005 if src=='Fl' else 0.
        self.collateral-=seized
        self.debt-=q
        self.x+=seized
        self.y-=revenue
        a.wallet+=revenue-q-fee
        a.record_attempt(src, True)
        self.log(a.name,'Thành công','Thanh lý qua '+src,opp,wallet=a.wallet,
                 debt=a.borrowed,debt_cb=a.borrowed_cb,debt_cr=a.borrowed_cr,q=q)
        self.open=None
        self.open_if_unsafe()

    def advance(self,target):
        while self.queue and self.queue[0][0]<=target:
            next_ms=self.queue[0][0]
            self.on_interval(self.ms,next_ms)
            self.ms,_,_,kind,args=heappop(self.queue)
            if kind=='price':
                price,=args
                ratio=self.y/self.x/price
                # Giao dịch nền cân chỉnh AMM theo cả hai chiều.
                f=.997
                u=(sqrt((1+f)**2+4*f*(max(ratio,1/ratio)-1))-(1+f))/(2*f)
                if ratio>=1:
                    self.x,self.y=self.x*(1+u),self.y/(1+f*u)
                else:
                    self.x,self.y=self.x/(1+f*u),self.y*(1+u)
                self.price=price
                self.log('Oracle','Cập nhật giá',f'{price} USDC/WETH')
                self.open_if_unsafe()
            elif kind=='observe':
                self.observe(*args)
            elif kind=='send':
                i,opp,src,q,funding=args
                self.log(self.agents[i].name,'Huy động vốn' if funding else 'Chờ xác nhận','Gửi yêu cầu '+src,opp)
                delay=self.network[i].randint(10,200) if self.simultaneous else 50
                self.schedule(self.ms+delay,2,'arrive',*args)
            elif kind=='arrive':
                i,opp,src,q,funding=args
                self.log(self.agents[i].name,'Đến hàng chờ','Yêu cầu '+src+' đến node mô phỏng',opp)
                # Receipt cùng block theo thứ tự đến; hòa tuyệt đối dùng thứ tự lập lịch.
                self.schedule((self.ms//2000+1)*2000,0,'receipt',*args)
            else:
                self.receipt(*args)
        self.on_interval(self.ms,target)
        self.ms=target

    def on_interval(self,start,end):
        pass

    def sync(self):
        if self.running:
            self.advance(min(24000,int((monotonic()-self.anchor)*1000)))
            if self.ms>=24000:
                self.running=False

    def snapshot(self):
        return dict(n=len(self.agents),seed=self.seed,simultaneous=self.simultaneous,ms=self.ms,running=self.running,events=self.events.copy(),price=self.price,
                    hf=health_factor(self.collateral,self.price,self.debt),debt=self.debt)
