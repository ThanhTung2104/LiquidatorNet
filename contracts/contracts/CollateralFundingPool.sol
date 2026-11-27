// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface ICbOracle {
    function decimals() external view returns (uint8);
    function price() external view returns (uint256);
}

/// @notice Fixed-rate Cb demo for the project's exact USDC/WETH mocks.
/// Not a production lending protocol: no lender shares or collateral liquidation.
contract CollateralFundingPool is ReentrancyGuard {
    using SafeERC20 for IERC20;
    uint256 public constant APR_BPS = 325;
    uint256 public constant LTV_BPS = 6000;
    uint256 public constant YEAR = 365 days;
    uint256 private constant DENOMINATOR = YEAR * 10_000;
    IERC20 public immutable usdc;
    IERC20 public immutable weth;
    ICbOracle public immutable oracle;
    uint256 public totalPrincipal;
    uint256 public totalCollateral;

    struct Position {
        uint256 collateralWeth;
        uint256 principalUsdc;
        uint256 accruedInterestUsdc;
        uint256 interestRemainder;
        uint256 lastAccrualTimestamp;
    }
    mapping(address => Position) private positions;

    error InvalidConfiguration();
    error ZeroAmount();
    error InvalidPrice();
    error BorrowLimitExceeded();
    error InsufficientLiquidity();
    error OutstandingDebt();
    error InsufficientCollateral();
    error NoDebt();

    event CollateralDeposited(address indexed account, uint256 amount);
    event Borrowed(address indexed account, uint256 amount);
    event Repaid(address indexed account, uint256 paid, uint256 principalPaid, uint256 interestPaid);
    event CollateralWithdrawn(address indexed account, uint256 amount);

    constructor(address usdc_, address weth_, address oracle_) {
        if (usdc_ == address(0) || weth_ == address(0) || oracle_ == address(0) || usdc_ == weth_) revert InvalidConfiguration();
        if (IERC20Metadata(usdc_).decimals() != 6 || IERC20Metadata(weth_).decimals() != 18 || ICbOracle(oracle_).decimals() != 8) revert InvalidConfiguration();
        usdc = IERC20(usdc_);
        weth = IERC20(weth_);
        oracle = ICbOracle(oracle_);
    }

    function depositCollateral(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        positions[msg.sender].collateralWeth += amount;
        totalCollateral += amount;
        weth.safeTransferFrom(msg.sender, address(this), amount);
        emit CollateralDeposited(msg.sender, amount);
    }

    function availableLiquidity() public view returns (uint256) {
        return usdc.balanceOf(address(this));
    }

    /// @notice Rounded down twice, conservatively, in USDC base units.
    function borrowLimit(address account) public view returns (uint256) {
        uint256 price = oracle.price();
        if (price == 0) revert InvalidPrice();
        uint256 value = Math.mulDiv(positions[account].collateralWeth, price, 1e20);
        return Math.mulDiv(value, LTV_BPS, 10_000);
    }

    /// @return p Current position, including interest accrued up to this timestamp.
    /// @return debtUsdc Full repayment quote, rounded up by at most one USDC base unit.
    function getPosition(address account) public view returns (Position memory p, uint256 debtUsdc) {
        p = _currentPosition(account);
        debtUsdc = _debt(p);
    }

    function borrow(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        Position memory p = _currentPosition(msg.sender);
        if (_debt(p) + amount > borrowLimit(msg.sender)) revert BorrowLimitExceeded();
        if (amount > availableLiquidity()) revert InsufficientLiquidity();
        p.principalUsdc += amount;
        positions[msg.sender] = p;
        totalPrincipal += amount;
        usdc.safeTransfer(msg.sender, amount);
        emit Borrowed(msg.sender, amount);
    }

    /// @notice Pays interest first. Excess maxAmount is not transferred.
    /// Partial repayments retain fractional interest; full repayment rounds it up.
    function repay(uint256 maxAmount) external nonReentrant returns (uint256 paid) {
        if (maxAmount == 0) revert ZeroAmount();
        Position memory p = _currentPosition(msg.sender);
        uint256 debt = _debt(p);
        if (debt == 0) revert NoDebt();
        paid = Math.min(maxAmount, debt);
        uint256 principalPaid;
        if (paid == debt) {
            principalPaid = p.principalUsdc;
            p.principalUsdc = 0;
            p.accruedInterestUsdc = 0;
            p.interestRemainder = 0;
        } else {
            uint256 interestPaid = Math.min(paid, p.accruedInterestUsdc);
            p.accruedInterestUsdc -= interestPaid;
            principalPaid = paid - interestPaid;
            p.principalUsdc -= principalPaid;
        }
        positions[msg.sender] = p;
        totalPrincipal -= principalPaid;
        usdc.safeTransferFrom(msg.sender, address(this), paid);
        emit Repaid(msg.sender, paid, principalPaid, paid - principalPaid);
    }

    function withdrawCollateral(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        Position memory p = _currentPosition(msg.sender);
        if (_debt(p) != 0) revert OutstandingDebt();
        if (amount > p.collateralWeth) revert InsufficientCollateral();
        p.collateralWeth -= amount;
        positions[msg.sender] = p;
        totalCollateral -= amount;
        weth.safeTransfer(msg.sender, amount);
        emit CollateralWithdrawn(msg.sender, amount);
    }

    function _currentPosition(address account) private view returns (Position memory p) {
        p = positions[account];
        if (p.principalUsdc != 0) {
            uint256 factor = (block.timestamp - p.lastAccrualTimestamp) * APR_BPS;
            uint256 remainder = mulmod(p.principalUsdc, factor, DENOMINATOR) + p.interestRemainder;
            p.accruedInterestUsdc += Math.mulDiv(p.principalUsdc, factor, DENOMINATOR) + remainder / DENOMINATOR;
            p.interestRemainder = remainder % DENOMINATOR;
        }
        p.lastAccrualTimestamp = block.timestamp;
    }

    function _debt(Position memory p) private pure returns (uint256) {
        return p.principalUsdc + p.accruedInterestUsdc + (p.interestRemainder == 0 ? 0 : 1);
    }
}
