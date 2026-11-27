import sys

from backend.abm import create_agents
from backend.kiem_tra_s0 import benchmark
from backend.live import Market
from backend.experiment import Experiment

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')


def matrix():
    b = benchmark(); q, rev = b['Nợ xử lý (USDC)'], b['Doanh thu swap (USDC)']
    pools = dict(Dp=sum(a.deposit for a in create_agents(3)), Cb=30000, Cr=30000, Fl=30000)
    print(f'Ma trận khả thi tại C01 (q={q:.0f}) theo Agent.options; ô trống = không khả thi')
    for credit in (False, True):
        print(f'  Đã đăng ký Cr: {credit}')
        for a in create_agents(3):
            a.credit = credit
            rows = a.options(q, rev, pools, 2)
            print('   ', a.name, {r['source']: ('OK' if r['ev'] is not None else r['reason']) for r in rows})


def lech():
    m = Experiment('M2', 1, 2, 30000, n=30)
    registered = m.register([True] * 30)
    subs = [e['amount'] for e in m.entries if e['kind'] == 'Hỗ trợ duy trì']
    print('\nM2, n=30, cả 30 đăng ký (B=90):')
    print('  Đủ điều kiện:', registered['eligible'], '| suất/người:', registered['subsidy'])
    print('  Thực nhận:', sorted(set(subs)), '| tổng chi:', m.spent)
    assert registered['subsidy'] == 3 and subs == [3] * 30 and m.spent == 90
    print('  Quyền vay Cr sau đăng ký:', sum(a.credit for a in m.agents), '/ 30')
    assert all(a.credit for a in m.agents)
    print('\nBể Dp, n=30: tổng tiền gửi', sum(a.deposit for a in create_agents(30)),
          '| bể khởi tạo', Market(n=30).pools['Dp'])
    assert Market(n=30).pools['Dp'] == 110000
    live = Experiment('M0', 1, 2, 30000, n=3)
    live.advance(24000)
    survey = Experiment('M0', 1, 2, 30000, n=3).finish()
    print('Live / khảo sát cùng quyết toán:', live.snapshot()['unsafe'] == survey['unsafe'],
          '| live đã quyết toán:', 'result' in live.snapshot())


if __name__ == '__main__':
    matrix(); lech()
