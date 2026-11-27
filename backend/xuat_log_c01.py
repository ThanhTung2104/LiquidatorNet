import argparse
import csv
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.experiment import Experiment, prepare


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--seeds', type=int, nargs='+', default=[1, 2, 3])
    parser.add_argument('--policy', default='M0')
    parser.add_argument('--n', type=int, default=3)
    parser.add_argument('--gas', type=float, default=2)
    parser.add_argument('--out', default='du_lieu_log')
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    for seed in args.seeds:
        market = Experiment(args.policy, seed, args.gas, 30000, n=args.n)
        market.register(prepare(args.policy, args.gas, args.n))
        result = market.finish()
        base = os.path.join(
            args.out,
            f'log_{args.policy}_n{args.n}_seed{seed}')

        with open(base + '_su_kien.csv', 'w', newline='', encoding='utf-8-sig') as file:
            writer = csv.writer(file)
            writer.writerow(['ms', 'tac_nhan', 'trang_thai', 'ly_do', 'co_hoi', 'gia'])
            for event in result['events']:
                writer.writerow([
                    event['ms'], event['agent'], event['state'],
                    event['reason'], event.get('opp'), event.get('price')])

        with open(base + '_so_cai.csv', 'w', newline='', encoding='utf-8-sig') as file:
            writer = csv.writer(file)
            writer.writerow(['ms', 'tac_nhan', 'loai', 'so_tien_usdc'])
            for entry in result['ledger']:
                writer.writerow([
                    entry['ms'], entry['agent'], entry['kind'], entry['amount']])

        winners = [
            (event['ms'], event['agent'])
            for event in result['events']
            if event['state'] == 'Thành công'
        ]
        print(
            f'seed {seed}: thanh ly thanh cong {winners}; '
            f'no xu ly {result["processed"]}; mat an toan {result["unsafe"]} s; '
            f'chi {result["spent"]}; pending {len(result["pending"])}')


if __name__ == '__main__':
    main()
