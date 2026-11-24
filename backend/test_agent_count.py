import unittest
from pydantic import ValidationError
from backend import api
from backend.live import Market
from backend.experiment import Experiment

class AgentCountTests(unittest.TestCase):
    def config(self, n, **kwargs):
        return api.LiveCase(n=n, mechanism='M0', scenario='S0', collateral=10,
                            debt=15000, price=1800, **kwargs)

    def test_all_counts_and_observation_modes(self):
        for n in range(1, 31):
            expected = {f'L{i+1:02}' for i in range(n)}
            for simultaneous in (True, False):
                with self.subTest(n=n, simultaneous=simultaneous):
                    first = api.live_start(self.config(n, simultaneous=simultaneous, reverse=True))
                    self.assertEqual(first['n'], n)
                    api.market.advance(24000)
                    result = api.market.snapshot()
                    actual = {e['agent'] for e in result['events'] if e['agent'] != 'Oracle'}
                    self.assertEqual(actual, expected)
                    self.assertTrue(any(e['state'] == 'Thành công' for e in result['events']))
                    self.assertEqual(result['ms'], 24000)

    def test_requested_counts_abm_and_survey(self):
        for n in (3, 12, 30):
            expected = {f'L{i+1:02}' for i in range(n)}
            abm = api.run_agents(self.config(n))
            self.assertEqual({e['agent'] for e in abm['events']}, expected)
            rows = api.comparison(api.ComparisonCase(n=n))
            for row in rows:
                self.assertEqual(row['n'], n)
                self.assertEqual({d['agent'] for d in row['decisions']}, expected)
                self.assertEqual(len(row['gains']), n)
                self.assertLessEqual(row['spent'], row['cap'])
                self.assertEqual({e['agent'] for e in row['events'] if e['agent'] != 'Oracle'}, expected)
            print(f'n={n}: ABM and M0/M1/M2 survey contain exactly {n} agents', flush=True)

    def test_invalid_counts(self):
        for n in (0, 31, -1, 2.5, True, '3'):
            for model in (lambda: self.config(n), lambda: api.ComparisonCase(n=n)):
                with self.assertRaises(ValidationError):
                    model()

    def test_seed_repeatable_and_m2_cap(self):
        def run():
            market = Market(n=30, seed=12)
            market.advance(24000)
            return market.snapshot()
        self.assertEqual(run(), run())
        experiment = Experiment('M2', 1, 2, 30000, n=30)
        experiment.register([True] * 30)
        self.assertLessEqual(experiment.spent, experiment.cap)

if __name__ == '__main__':
    unittest.main(verbosity=2)
