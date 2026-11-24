"""C01 / M0 / S0. Thời gian ms, chi phí gas minh họa quy đổi USDC."""
from dataclasses import dataclass
from heapq import heappush, heappop
from .kiem_tra_s0 import benchmark

@dataclass
class Agent:
    name: str
    wallet: float
    deposit: float
    pledge: float
    phase: int
    credit: bool = False
    borrowed: float = 0

    def options(self, q, revenue, pools, gas, price=1800):
        cash = self.wallet
        fee = q * .0005
        # Priors minh họa: cùng một cơ hội, thêm bước huy động giảm xác suất kịp giao dịch.
        specs = [
            ('O', cash >= q, 'Ví thiếu USDC', .5, 0, 0),
            ('Dp', cash + min(self.deposit,pools['Dp']) >= q, 'Ví và tiền gửi thiếu USDC', .35, 0, gas),
            ('Cb', min(self.pledge*price*.60-self.borrowed,pools['Cb']) >= q, 'Thiếu sức vay hoặc thanh khoản', .35, q*.0325*600/31536000, gas),
            ('Cr', self.credit and min(10000,pools['Cr']) >= q, 'Chưa đăng ký hạn mức hoặc thiếu thanh khoản', .35, q*.08*600/31536000, gas),
            ('Fl', pools['Fl'] >= q and revenue >= q+fee, 'Thiếu thanh khoản hoặc không đủ hoàn trả', .5, fee, 0)]
        rows=[]
        for src,ok,reason,prob,cost,prep in specs:
            execution_gas = gas*(1.5 if src=='Fl' else 1)
            ev = prob*(revenue-q-cost)-execution_gas-prep
            rows.append(dict(source=src, ev=round(ev,6) if ok else None,
                             reason='Khả thi' if ok else reason))
        return rows


PROFILES = ((10000,5000,2),(1500,5000,15),(500,1000,1))

def create_agents(n=3, phases=(150,450,750)):
    if type(n) is not int or not 1 <= n <= 30:
        raise ValueError('n must be an integer from 1 to 30')
    return [Agent(f'L{i+1:02}', *PROFILES[i % 3], phases[i % 3]) for i in range(n)]

def simulate(phases=(150,450,750), gas=2, flash=30000, n=3):
    agents=create_agents(n, phases)
    data=benchmark()
    q=data['Nợ xử lý (USDC)']
    revenue=data['Doanh thu swap (USDC)']
    pools=dict(Dp=11000,Cb=30000,Cr=30000,Fl=flash)
    queue=[]
    logs=[]
    winner=None
    def note(t,a,state,reason,src='',options=None):
        logs.append(dict(ms=t,agent=a.name,state=state,reason=reason,source=src,
                         wallet=a.wallet,debt=a.borrowed,options=options or []))
    for i,a in enumerate(agents):
        heappush(queue,(a.phase,1,0,i,'observe',''))
    while queue:
        t,_,arrival,i,action,src=heappop(queue)
        a=agents[i]
        if action=='observe':
            if winner:
                note(t,a,'Đứng ngoài','Quan sát thấy C01 đã đóng')
                continue
            rows=a.options(q,revenue,pools,gas)
            best=max((r for r in rows if r['ev'] is not None),key=lambda r:r['ev'],default=None)
            if not best or best['ev']<=0:
                note(t,a,'Đứng ngoài','Không có phương án có EV dương',options=rows)
                continue
            src=best['source']
            note(t,a,'Sẵn sàng' if src in ('O','Fl') else 'Huy động vốn',
                 f"Chọn {src}: EV cao nhất, {best['ev']:.3f} USDC",src,rows)
            heappush(queue,(t+150,1,0,i,'send',src))
        elif action in ('send','send_funded'):
            funding=action=='send' and src not in ('O','Fl')
            note(t,a,'Huy động vốn' if funding else 'Chờ xác nhận','Yêu cầu đã đến hàng chờ block',src)
            heappush(queue,((t//2000+1)*2000,0,t,i,'fund' if funding else 'execute',src))
        elif action=='fund':
            amount=max(0,q-a.wallet) if src=='Dp' else q
            if pools[src]<amount:
                note(t,a,'Thất bại','Bể không còn đủ vốn',src)
                continue
            pools[src]-=amount
            if src=='Dp':
                a.deposit-=amount
                a.wallet+=amount
            else:
                a.borrowed+=amount
            note(t,a,'Sẵn sàng','Đã huy động vốn; kiểm tra lại C01',src)
            heappush(queue,(t,1,0,i,'recheck',src))
        elif action=='recheck':
            if winner:
                note(t,a,'Đứng ngoài','C01 đã đóng sau khi huy động; khoản vay vẫn tồn tại',src)
            else:
                heappush(queue,(t+150,1,0,i,'send_funded',src))
        elif winner:
            note(t,a,'Hoàn tác','C01 đã được xử lý trước trong thứ tự block',src)
        else:
            winner=a.name
            a.wallet+=revenue-q-(q*.0005 if src=='Fl' else 0)
            note(t,a,'Thành công','Thanh lý C01 thành công trong mô phỏng',src)
    return dict(n=n,opportunity='C01',winner=winner,events=logs)
