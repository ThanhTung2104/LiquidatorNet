import unittest
from backend.abm import create_agents
from backend.kiem_tra_s0 import benchmark
from backend.live import Market
from backend.experiment import Experiment, compare, prepare


def run(policy='M0', seed=1, n=3, gas=2, flash=30000):
    m = Experiment(policy, seed, gas, flash, n=n)
    m.register([d['registered'] for d in prepare(policy, gas, n)])
    return m, m.finish()


class HienTrang(unittest.TestCase):
    def test_seed_lap_lai_va_doi_seed(self):
        a = run(seed=1)[1]; b = run(seed=1)[1]
        self.assertEqual(a['events'], b['events'])                       # cùng seed: trùng log
        winners = {next(e['agent'] for e in run(seed=s)[1]['events'] if e['state'] == 'Thành công' and e['ms'] < 3000)
                   for s in (1, 2, 3)}
        self.assertGreater(len(winners), 1)                              # đổi seed có thể đổi người thắng C01
        self.assertEqual({run(seed=s)[1]['processed'] for s in (1, 2, 3)}, {11250.0})   # nhưng không đổi nợ xử lý

    def test_ba_co_che_cung_seed_cung_ngan_sach_toi_da(self):
        for p in ('M0', 'M1', 'M2'):
            r = run(p)[1]
            self.assertLessEqual(r['spent'], r['cap'])

    def test_c01_so_hoc_s0(self):
        b = benchmark()
        self.assertAlmostEqual(b['Nợ xử lý (USDC)'], 7500)
        self.assertAlmostEqual(b['Doanh thu swap (USDC)'], 7819.022084, places=5)

    def test_m2_cong_bo_suat_theo_toan_bo_nguoi_du_dieu_kien(self):
        m = Experiment('M2', 1, 2, 30000, n=30)
        result = m.register([True] * 30)
        subs = [e['amount'] for e in m.entries if e['kind'] == 'Hỗ trợ duy trì']
        self.assertEqual(result['eligible'], 30)
        self.assertEqual(result['subsidy'], 3)
        self.assertEqual(subs, [3] * 30)
        self.assertEqual(m.spent, 90)

    def test_m2_khong_chia_lai_suat_khong_nguoi_du_dieu_kien(self):
        m = Experiment('M2', 1, 2, 30000, n=30)
        result = m.register([False] * 30, eligible=[False] * 30)
        self.assertEqual(result['eligible'], 0)
        self.assertEqual(result['subsidy'], 0)
        self.assertEqual(m.spent, 0)

        m = Experiment('M2', 1, 2, 30000, n=30)
        m.register([True] + [False] * 29, eligible=[True] * 30)
        self.assertEqual(m.spent, 3)

    def test_dang_ky_cr_cap_quyen_vay_dung_nguoi(self):
        market = Experiment('M2', 1, 2, 30000, n=3)
        market.register([True, False, True], eligible=[True, True, True])
        self.assertEqual([agent.credit for agent in market.agents],
                         [True, False, True])

        rejected = Experiment('M2', 1, 2, 30000, n=3)
        with self.assertRaises(ValueError):
            rejected.register([True, False, False], eligible=[False, True, True])

    def test_dp_khoi_tao_bang_tong_tien_gui(self):
        self.assertEqual(sum(a.deposit for a in create_agents(30)), 110000)
        self.assertEqual(Market(n=3).pools['Dp'], 11000)
        self.assertEqual(Market(n=30).pools['Dp'], 110000)

    def test_live_quyet_toan_mot_lan_va_co_thoi_gian_mat_an_toan(self):
        m = Experiment('M0', 1, 2, 30000, n=3)
        m.advance(24000)
        self.assertTrue(hasattr(m, 'unsafe_ms'))
        self.assertIn('unsafe', m.snapshot())
        self.assertIn('unsafe', run()[1])

    def test_lai_theo_timestamp_hoan_bay_vao_be_va_giu_no_thieu_tien(self):
        m = Experiment('M0', 1, 2, 30000, n=1)
        m.queue = []
        m.ms = 24000
        agent = m.agents[0]
        agent.wallet = 200
        agent.borrowed = agent.borrowed_cb = 100
        m.pools['Cb'] -= 100
        m.loans = [dict(agent=0, ms=8000, principal=100, source='Cb')]
        interest = 100 * .0325 * 16 / 31536000

        m._settle_once()
        self.assertAlmostEqual(agent.wallet, 100 - interest)
        self.assertEqual(agent.borrowed_cb, 0)
        self.assertAlmostEqual(m.pools['Cb'], 30000 + interest)
        self.assertAlmostEqual(next(e['amount'] for e in m.entries if e['kind'] == 'Lãi Cb'),
                               -interest)
        entries = len(m.entries)
        m._settle_once()
        self.assertEqual(len(m.entries), entries)
        self.assertAlmostEqual(m.pools['Cb'], 30000 + interest)

        partial = Experiment('M0', 1, 2, 30000, n=1)
        partial.queue = []
        partial.ms = 24000
        borrower = partial.agents[0]
        borrower.wallet = 20
        borrower.borrowed = borrower.borrowed_cb = 100
        partial.pools['Cb'] -= 100
        partial.loans = [dict(agent=0, ms=0, principal=100, source='Cb')]
        partial._settle_once()
        expected_interest = 100 * .0325 * 24 / 31536000
        self.assertAlmostEqual(borrower.borrowed_cb, 80 + expected_interest)
        self.assertAlmostEqual(partial.pools['Cb'], 29920)
        self.assertGreater(partial._result['pending'][0]['principal'], 0)
        self.assertEqual(partial._result['pending'][0]['interest'], 0)

    def test_gain_tru_gas_va_processed_dung_du_no_ban_dau(self):
        market = Experiment('M0', 1, 2, 30000, n=1, debt=10000)
        market.queue = []
        market.ms = 24000
        market.open = 'C01'
        market.q = 5000
        initial_wallet = market.agents[0].wallet
        market.receipt(0, 'C01', 'O', 5000, False)
        market._settle_once()

        agent = market.agents[0]
        wallet_change = agent.wallet - initial_wallet
        self.assertAlmostEqual(market._result['gains'][0], wallet_change - 2)
        self.assertEqual(market._result['processed'], 5000)

    def test_lai_cr_dung_muc_8_phan_tram(self):
        market = Experiment('M0', 1, 2, 30000, n=1)
        market.queue = []
        market.ms = 24000
        borrower = market.agents[0]
        borrower.wallet = 200
        borrower.borrowed = borrower.borrowed_cr = 100
        market.pools['Cr'] -= 100
        market.loans = [dict(agent=0, ms=0, principal=100, source='Cr')]
        interest = 100 * .08 * 24 / 31536000

        market._settle_once()

        self.assertAlmostEqual(borrower.wallet, 100 - interest)
        self.assertEqual(borrower.borrowed_cr, 0)
        self.assertAlmostEqual(market.pools['Cr'], 30000 + interest)
        self.assertAlmostEqual(
            next(entry['amount'] for entry in market.entries if entry['kind'] == 'Lãi Cr'),
            -interest)

    def test_vay_chi_phan_thieu_va_giao_dich_loi_van_mat_gas(self):
        market = Experiment('M0', 1, 2, 30000, n=2)
        market.queue = []
        market.ms = 1000
        borrower = market.agents[1]
        initial_wallet = borrower.wallet
        market.receipt(1, 'C01', 'Cb', 7500, True)
        self.assertEqual(borrower.borrowed_cb, 7500 - initial_wallet)
        self.assertEqual(borrower.wallet, 7500)
        self.assertEqual(market.pools['Cb'], 30000 - (7500 - initial_wallet))

        before = len(market.entries)
        market.receipt(0, 'C02', 'O', 7500, False)
        self.assertEqual(market.spent, 0)
        self.assertEqual(market.entries[before]['kind'], 'Gas')
        self.assertEqual(market.entries[before]['amount'], -2)

    def test_live_va_khao_sat_dung_chung_quyet_toan(self):
        live = Experiment('M0', 1, 2, 30000, n=3)
        live.register(prepare('M0', 2, 3))
        live_result = live.finish()
        survey_result = compare(1, 2, False, n=3)[0]
        self.assertEqual(live_result['unsafe'], survey_result['unsafe'])
        self.assertEqual(live_result['spent'], survey_result['spent'])
        self.assertEqual(live_result['ledger'], survey_result['ledger'])
        self.assertEqual(live_result['events'], survey_result['events'])

    def test_giao_dich_den_sau_khi_c01_dong_khong_duoc_chi_thuong_va_gas(self):
        market = Experiment('M1', 1, 2, 30000, n=3)
        market.open = 'C01'
        market.q = 7500
        debt_before = market.debt
        entries_before = len(market.entries)

        market.receipt(0, 'C02', 'O', 7500, False)

        self.assertEqual(market.debt, debt_before)
        self.assertEqual(len(market.entries), entries_before + 1)
        self.assertEqual(market.entries[-1]['kind'], 'Gas')
        self.assertEqual(market.spent, 0)

    def test_xac_suat_cap_nhat_doc_lap_theo_nguon(self):
        a = create_agents(3)[1]
        a.enable_prob_learning = True
        prior = a.success_probability('O', .5)
        a.record_attempt('O', True)
        learned = a.success_probability('O', .5)
        self.assertGreater(learned, prior)
        self.assertEqual(a.success_probability('Fl', .5), .5)

        pools = dict(Dp=11000, Cb=30000, Cr=30000, Fl=30000)
        b = benchmark()
        r1 = a.options(b['Nợ xử lý (USDC)'], b['Doanh thu swap (USDC)'], pools, 2)
        a.wallet += 1
        r2 = a.options(b['Nợ xử lý (USDC)'], b['Doanh thu swap (USDC)'], pools, 2)
        self.assertEqual({x['source'] for x in r1}, {'O', 'Dp', 'Cb', 'Cr', 'Fl'})
        self.assertEqual([x['probability'] for x in r1],
                         [x['probability'] for x in r2])


    def test_bo_chuan_giu_xac_suat_va_thoi_gian_phan_ung(self):
        a = create_agents(3)[1]
        for success in (True, True, False):
            a.record_attempt('O', success)
        self.assertEqual(a.success_probability('O', .5), .5)
        self.assertEqual(a.experience, {})
        for seed in (1, 2, 20):
            m = Experiment('M0', seed, 2, 30000, n=30)
            self.assertEqual(m.reaction, [1.0] * 30)
            self.assertTrue(all(not a.enable_prob_learning for a in m.agents))

if __name__ == '__main__':
    unittest.main(verbosity=2)
