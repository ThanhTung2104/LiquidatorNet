// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ICbOracle} from "./CollateralFundingPool.sol";
import {MockAMM} from "./mocks/MockAMM.sol";

/// @notice Minimal target-loan ledger plus atomic liquidation/swap demo.
/// The seeded target debt is simulated, not an imported real lending position.
contract LiquidationExecutor is ReentrancyGuard {
    using SafeERC20 for IERC20;
    IERC20 public immutable usdc;
    IERC20 public immutable weth;
    ICbOracle public immutable oracle;
    MockAMM public immutable amm;
    address public immutable owner;
    uint256 public collateralWeth;
    uint256 public debtUsdc;
    bool public seeded;
    uint256 public nextId;
    uint256 public activeId;

    struct Opportunity {
        uint256 qUsdc;
        uint256 seizedWeth;
        uint256 price;
        bool open;
        address winner;
    }
    mapping(uint256 => Opportunity) private opportunities;
    error OnlyOwner();
    error InvalidConfiguration();
    error InvalidSeed();
    error HealthyPosition();
    error OpportunityAlreadyOpen();
    error OpportunityClosed();
    error StalePrice();
    error InvalidPrice();
    error InvalidLiquidationAmount();
    error Expired();
    event OpportunityOpened(uint256 indexed id, uint256 qUsdc, uint256 seizedWeth, uint256 price);
    event OpportunityCancelled(uint256 indexed id);
    event LiquidationExecuted(uint256 indexed id, address indexed liquidator, uint256 qUsdc, uint256 seizedWeth, uint256 usdcOut);

    constructor(address usdc_, address weth_, address oracle_, address amm_) {
        if (usdc_ == address(0) || weth_ == address(0) || oracle_ == address(0) || amm_ == address(0) || usdc_ == weth_) revert InvalidConfiguration();
        if (IERC20Metadata(usdc_).decimals() != 6 || IERC20Metadata(weth_).decimals() != 18 || ICbOracle(oracle_).decimals() != 8) revert InvalidConfiguration();
        if (address(MockAMM(amm_).usdc()) != usdc_ || address(MockAMM(amm_).weth()) != weth_) revert InvalidConfiguration();
        usdc = IERC20(usdc_);
        weth = IERC20(weth_);
        oracle = ICbOracle(oracle_);
        amm = MockAMM(amm_);
        owner = msg.sender;
    }

    function seedPosition(uint256 collateral, uint256 debt) external nonReentrant {
        if (msg.sender != owner) revert OnlyOwner();
        if (seeded || collateral == 0 || debt < 2) revert InvalidSeed();
        seeded = true;
        collateralWeth = collateral;
        debtUsdc = debt;
        weth.safeTransferFrom(msg.sender, address(this), collateral);
    }

    /// @notice HF scaled by 1e18; 1e18 is the liquidation boundary.
    function healthFactor() public view returns (uint256) {
        if (debtUsdc == 0) return type(uint256).max;
        uint256 price = oracle.price();
        if (price == 0) revert InvalidPrice();
        uint256 value = Math.mulDiv(collateralWeth, price, 1e20);
        return Math.mulDiv(value, 8e17, debtUsdc);
    }

    function getOpportunity(uint256 id) external view returns (Opportunity memory) {
        return opportunities[id];
    }

    function openOpportunity() external returns (uint256 id) {
        if (activeId != 0) revert OpportunityAlreadyOpen();
        if (!seeded || healthFactor() >= 1e18) revert HealthyPosition();
        uint256 price = oracle.price();
        uint256 value = Math.mulDiv(collateralWeth, price, 1e20);
        uint256 q = Math.min(debtUsdc / 2, Math.mulDiv(value, 10_000, 10_500));
        // q (6 decimals) * 1.05 / price (8 decimals) => WETH (18 decimals).
        uint256 seized = Math.mulDiv(q, 105e18, price);
        if (q == 0 || seized == 0 || seized > collateralWeth) revert InvalidLiquidationAmount();
        id = ++nextId;
        activeId = id;
        opportunities[id] = Opportunity(q, seized, price, true, address(0));
        emit OpportunityOpened(id, q, seized, price);
    }

    /// @notice Owner can cancel a stale demo opportunity; IDs are never reused.
    function cancelOpportunity(uint256 id) external {
        if (msg.sender != owner) revert OnlyOwner();
        if (id == 0 || id != activeId || !opportunities[id].open) revert OpportunityClosed();
        opportunities[id].open = false;
        activeId = 0;
        emit OpportunityCancelled(id);
    }

    function liquidateAndSwap(uint256 id, uint256 minUsdcOut, uint256 deadline) external nonReentrant returns (uint256 output) {
        Opportunity storage op = opportunities[id];
        if (id == 0 || id != activeId || !op.open) revert OpportunityClosed();
        if (block.timestamp > deadline) revert Expired();
        if (oracle.price() != op.price) revert StalePrice();
        if (healthFactor() >= 1e18) revert HealthyPosition();
        op.open = false;
        op.winner = msg.sender;
        activeId = 0;
        debtUsdc -= op.qUsdc;
        collateralWeth -= op.seizedWeth;
        // Debt payment remains in this demo loan ledger. Swap output goes to caller.
        usdc.safeTransferFrom(msg.sender, address(this), op.qUsdc);
        weth.forceApprove(address(amm), op.seizedWeth);
        output = amm.swapExactWethForUsdc(op.seizedWeth, minUsdcOut, msg.sender);
        weth.forceApprove(address(amm), 0);
        emit LiquidationExecuted(id, msg.sender, op.qUsdc, op.seizedWeth, output);
    }
}
