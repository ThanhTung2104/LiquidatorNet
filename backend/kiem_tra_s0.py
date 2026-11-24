"""LiquidatorNet: kiểm tra ví dụ chuẩn S0, mục 11 của đặc tả."""
from math import sqrt, isclose


def health_factor(collateral, price, debt, threshold=0.80):
    return collateral * price * threshold / debt if debt else float("inf")


def swap_output(amount, reserve_in, reserve_out, fee=0.003):
    effective = amount * (1 - fee)
    return reserve_out * effective / (reserve_in + effective)


def benchmark():
    collateral, debt, price = 10, 15000, 1800
    q = min(debt * 0.5, collateral * price / 1.05)
    seized = q * 1.05 / price

    # Swap nền đưa tỷ lệ dự trữ từ 2.000 về 1.800 USDC/WETH.
    x, y = 1000, 2000000
    f = 0.997
    amount = x * (sqrt((1 + f)**2 + 4*f*(y/x/price - 1)) - (1+f)) / (2*f)
    y -= swap_output(amount, x, y)
    x += amount
    revenue = swap_output(seized, x, y)
    return {
        "HF trước": health_factor(collateral, price, debt),
        "Nợ xử lý (USDC)": q,
        "Thế chấp nhận (WETH)": seized,
        "Doanh thu swap (USDC)": revenue,
        "HF sau": health_factor(collateral-seized, price, debt-q),
    }


if __name__ == "__main__":
    result = benchmark()
    reference = [0.96, 7500, 4.375, 7819.022084, 1.08]
    for (label, value), expected in zip(result.items(), reference):
        if not isclose(value, expected, rel_tol=0, abs_tol=0.000001):
            raise ValueError(f"{label}: {value} khác mốc {expected}")
        print(f"{label}: {value:.6f}")
    print("Đạt 5 mốc S0. Kiểm tra khả năng huy động vốn ban đầu:")
    for agent, wallet, deposit, weth in [
        ("L01", 10000, 5000, 2), ("L02", 1500, 5000, 15), ("L03", 500, 1000, 1)
    ]:
        print(f"{agent}: ví {wallet}, ví + tiền gửi {wallet+deposit}, "
              f"sức vay thế chấp {weth*1800*0.60:.0f} USDC")
