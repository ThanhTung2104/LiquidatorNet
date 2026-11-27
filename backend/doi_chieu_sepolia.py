import sys

from backend.kiem_tra_s0 import benchmark

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

SEPOLIA = dict(q=7500.0, seized_weth=4.375, usdc_out=7819.022084, hf_after=1.08,
               o_end=10319.022084, cb_end=1818.975708)
DEC_USDC, DEC_WETH = 10**6, 10**18


def mul_div(a, b, c):          # tuong duong Math.mulDiv (lam tron xuong)
    return a * b // c


def integer_chain(collateral_weth=10 * DEC_WETH, debt=15_000 * DEC_USDC, price=1800 * 10**8):
    value = mul_div(collateral_weth, price, 10**20)                       # USDC 6 decimals
    hf = mul_div(value, 8 * 10**17, debt)                                 # HF scale 1e18
    q = min(debt // 2, mul_div(value, 10_000, 10_500))
    seized = mul_div(q, 105 * 10**18, price)
    x, y = 1000 * DEC_WETH, 2_000_000 * DEC_USDC
    background = 54173817247553956295
    eff_bg = mul_div(background, 997, 1000)
    out_bg = mul_div(y, eff_bg, x + eff_bg)
    x, y = x + background, y - out_bg
    eff = mul_div(seized, 997, 1000)
    out = mul_div(y, eff, x + eff)
    after_c, after_d = collateral_weth - seized, debt - q
    hf_after = mul_div(mul_div(after_c, price, 10**20), 8 * 10**17, after_d)
    return dict(hf=hf / 1e18, q=q / DEC_USDC, seized=seized / DEC_WETH, out=out / DEC_USDC, hf_after=hf_after / 1e18)


def main():
    b = benchmark(); r = integer_chain()
    rows = [('HF trước', 0.96, r['hf'], b['HF trước']),
            ('q (USDC)', SEPOLIA['q'], r['q'], b['Nợ xử lý (USDC)']),
            ('WETH thu giữ', SEPOLIA['seized_weth'], r['seized'], b['Thế chấp nhận (WETH)']),
            ('USDC nhận từ swap', SEPOLIA['usdc_out'], r['out'], b['Doanh thu swap (USDC)']),
            ('HF sau', SEPOLIA['hf_after'], r['hf_after'], b['HF sau'])]
    print(f"{'Chỉ tiêu':20}{'Sepolia':>16}{'Python nguyên':>18}{'Python thực':>18}")
    for name, s, i, f in rows:
        print(f'{name:20}{s:16.6f}{i:18.6f}{f:18.6f}   {"khớp" if abs(s - i) < 1e-6 else "LỆCH"}')
    print('\nLợi nhuận ví O trước gas:', round(SEPOLIA['o_end'] - 10000, 6), '| V − q (Python nguyên):', round(r['out'] - r['q'], 6))
    # Lai Cb theo timestamp: 7.500 USDC, 3,25%/nam, 365 ngay
    paid = 1500 + (SEPOLIA['usdc_out'] - SEPOLIA['q']) - SEPOLIA['cb_end']
    secs = paid * 365 * 86400 / (7500 * 0.0325)
    print(f'Lãi Cb suy ra từ số dư cuối: {paid:.6f} USDC ≈ {secs / 60:.1f} phút giữ khoản vay (cùng bậc với 478 block (≈ 96 phút) giữa giao dịch vay và trả nợ; giả định ví Cb ban đầu có 1.500 USDC)')


if __name__ == '__main__':
    main()
