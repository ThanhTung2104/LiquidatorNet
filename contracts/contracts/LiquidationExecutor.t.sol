// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {MockWETH} from "./mocks/MockWETH.sol";
import {MockOracle} from "./mocks/MockOracle.sol";
import {MockAMM} from "./mocks/MockAMM.sol";
import {CollateralFundingPool} from "./CollateralFundingPool.sol";
import {LiquidationExecutor} from "./LiquidationExecutor.sol";

contract LiquidationExecutorTest is Test {
    MockUSDC usdc;
    MockWETH weth;
    MockOracle oracle;
    MockAMM amm;
    CollateralFundingPool pool;
    LiquidationExecutor executor;
    address alice = address(0xA11CE);
    address bob = address(0xB0B);
    uint256 id;
    uint256 reserveW;
    uint256 reserveU;
    uint256 constant U = 1e6;
    uint256 constant BACKGROUND = 54173817247553956295;
    event LiquidationExecuted(uint256 indexed id, address indexed liquidator, uint256 qUsdc, uint256 seizedWeth, uint256 usdcOut);

    function setUp() public {
        vm.warp(1000);
        usdc = new MockUSDC();
        weth = new MockWETH();
        oracle = new MockOracle(1800e8);
        amm = new MockAMM(address(usdc), address(weth));
        executor = new LiquidationExecutor(address(usdc), address(weth), address(oracle), address(amm));
        pool = new CollateralFundingPool(address(usdc), address(weth), address(oracle));
        usdc.mint(address(this), 2_000_000 * U);
        weth.mint(address(this), 1010 ether + BACKGROUND);
        usdc.approve(address(amm), type(uint256).max);
        weth.approve(address(amm), type(uint256).max);
        amm.seed(1000 ether, 2_000_000 * U);
        // Same background swap as Python S0, input rounded down to WETH wei.
        amm.swapExactWethForUsdc(BACKGROUND, 0, address(this));
        reserveW = amm.reserveWeth();
        reserveU = amm.reserveUsdc();
        weth.approve(address(executor), 10 ether);
        executor.seedPosition(10 ether, 15_000 * U);
        id = executor.openOpportunity();
        usdc.mint(alice, 1500 * U);
        usdc.mint(bob, 10_000 * U);
        usdc.mint(address(pool), 30_000 * U);
        weth.mint(alice, 15 ether);
        vm.startPrank(alice);
        weth.approve(address(pool), 15 ether);
        pool.depositCollateral(15 ether);
        usdc.approve(address(pool), type(uint256).max);
        usdc.approve(address(executor), type(uint256).max);
        vm.stopPrank();
        vm.prank(bob);
        usdc.approve(address(executor), type(uint256).max);
    }

    function borrowCb() internal {
        vm.prank(alice);
        pool.borrow(7500 * U);
    }

    function assertUnchanged(uint256 aliceBalance) internal view {
        assertEq(executor.debtUsdc(), 15_000 * U);
        assertEq(executor.collateralWeth(), 10 ether);
        assertEq(weth.balanceOf(address(executor)), 10 ether);
        assertEq(usdc.balanceOf(address(executor)), 0);
        assertEq(amm.reserveWeth(), reserveW);
        assertEq(amm.reserveUsdc(), reserveU);
        assertEq(weth.balanceOf(address(amm)), reserveW);
        assertEq(usdc.balanceOf(address(amm)), reserveU);
        assertEq(usdc.balanceOf(alice), aliceBalance);
        LiquidationExecutor.Opportunity memory op = executor.getOpportunity(id);
        assertTrue(op.open);
        assertEq(op.winner, address(0));
        assertEq(executor.activeId(), id);
        assertEq(weth.allowance(address(executor), address(amm)), 0);
    }

    function test_S0ReferenceAmountsAndHealthFactors() public {
        LiquidationExecutor.Opportunity memory op = executor.getOpportunity(id);
        assertEq(id, 1); // C01 on the UI
        assertEq(executor.healthFactor(), 0.96e18);
        assertEq(op.qUsdc, 7500 * U);
        assertEq(op.seizedWeth, 4.375 ether);
        assertApproxEqAbs(amm.quote(op.seizedWeth), 7819_022084, 1);
        vm.prank(bob);
        executor.liquidateAndSwap(id, 7819 * U, block.timestamp);
        assertEq(executor.healthFactor(), 1.08e18);
        assertEq(executor.collateralWeth(), 5.625 ether);
        assertEq(executor.debtUsdc(), 7500 * U);
    }

    function test_CbLiquidationThenRepayAndWithdraw() public {
        borrowCb();
        vm.warp(block.timestamp + 24);
        uint256 quote = amm.quote(4.375 ether);
        vm.expectEmit(true, true, false, true, address(executor));
        emit LiquidationExecuted(id, alice, 7500 * U, 4.375 ether, quote);
        vm.prank(alice);
        uint256 output = executor.liquidateAndSwap(id, quote, block.timestamp);
        assertEq(output, quote);
        assertEq(usdc.balanceOf(alice), 1500 * U + output);
        assertEq(usdc.balanceOf(address(executor)), 7500 * U);
        assertEq(weth.balanceOf(address(executor)), 5.625 ether);
        assertEq(amm.reserveWeth(), reserveW + 4.375 ether);
        assertEq(amm.reserveUsdc(), reserveU - output);
        (, uint256 debt) = pool.getPosition(alice);
        assertEq(debt, 7500 * U + 186);
        vm.startPrank(alice);
        pool.repay(type(uint256).max);
        pool.withdrawCollateral(15 ether);
        vm.stopPrank();
        assertEq(usdc.balanceOf(alice), 1500 * U + output - debt);
        assertEq(weth.balanceOf(alice), 15 ether);
        assertEq(pool.availableLiquidity(), 30_000 * U + 186);
        (, debt) = pool.getPosition(alice);
        assertEq(debt, 0);
        assertEq(executor.getOpportunity(id).winner, alice);
    }

    function test_OwnFundsPathDoesNotCreateCbDebt() public {
        uint256 beforeBalance = usdc.balanceOf(bob);
        vm.prank(bob);
        uint256 output = executor.liquidateAndSwap(id, 7500 * U, block.timestamp);
        assertEq(usdc.balanceOf(bob), beforeBalance - 7500 * U + output);
        (, uint256 debt) = pool.getPosition(bob);
        assertEq(debt, 0);
        assertEq(pool.availableLiquidity(), 30_000 * U);
    }

    function test_InsufficientFundsRevertsWholeLiquidation() public {
        vm.expectRevert(abi.encodeWithSignature("ERC20InsufficientBalance(address,uint256,uint256)", alice, 1500 * U, 7500 * U));
        vm.prank(alice);
        executor.liquidateAndSwap(id, 0, block.timestamp);
        assertUnchanged(1500 * U);
    }

    function test_MissingApprovalRevertsWholeLiquidation() public {
        borrowCb();
        vm.prank(alice);
        usdc.approve(address(executor), 0);
        vm.expectRevert(abi.encodeWithSignature("ERC20InsufficientAllowance(address,uint256,uint256)", address(executor), 0, 7500 * U));
        vm.prank(alice);
        executor.liquidateAndSwap(id, 0, block.timestamp);
        assertUnchanged(9000 * U);
    }

    function test_OnlyOneWinnerAndLateBorrowerStillOwesCb() public {
        borrowCb();
        vm.prank(bob);
        executor.liquidateAndSwap(id, 0, block.timestamp);
        uint256 remainingUsdc = amm.reserveUsdc();
        vm.expectRevert(LiquidationExecutor.OpportunityClosed.selector);
        vm.prank(alice);
        executor.liquidateAndSwap(id, 0, block.timestamp);
        assertEq(executor.getOpportunity(id).winner, bob);
        assertEq(amm.reserveUsdc(), remainingUsdc);
        assertEq(usdc.balanceOf(alice), 9000 * U);
        (, uint256 debt) = pool.getPosition(alice);
        assertEq(debt, 7500 * U);
        assertEq(pool.totalPrincipal(), 7500 * U);
    }

    function test_SwapFailureRollsBackButKeepsCbDebt() public {
        borrowCb();
        vm.warp(block.timestamp + 24);
        amm.setFailSwap(true);
        vm.expectRevert(MockAMM.ForcedSwapFailure.selector);
        vm.prank(alice);
        executor.liquidateAndSwap(id, 0, block.timestamp);
        assertUnchanged(9000 * U);
        (, uint256 debt) = pool.getPosition(alice);
        assertEq(debt, 7500 * U + 186);
        // Retry succeeds after the demo failure is removed; failed attempt did not consume ID.
        amm.setFailSwap(false);
        vm.prank(alice);
        executor.liquidateAndSwap(id, 0, block.timestamp);
        assertFalse(executor.getOpportunity(id).open);
    }

    function test_MinOutputProtectsAgainstSlippage() public {
        borrowCb();
        uint256 minimum = amm.quote(4.375 ether) + 1;
        vm.expectRevert(MockAMM.Slippage.selector);
        vm.prank(alice);
        executor.liquidateAndSwap(id, minimum, block.timestamp);
        assertUnchanged(9000 * U);
    }

    function test_ExpiredTransactionReverts() public {
        vm.expectRevert(LiquidationExecutor.Expired.selector);
        vm.prank(bob);
        executor.liquidateAndSwap(id, 0, block.timestamp - 1);
        assertUnchanged(1500 * U);
    }

    function test_ChangedPriceRequiresNewOpportunity() public {
        oracle.setPrice(1700e8);
        vm.expectRevert(LiquidationExecutor.StalePrice.selector);
        vm.prank(bob);
        executor.liquidateAndSwap(id, 0, block.timestamp);
        executor.cancelOpportunity(id);
        uint256 newId = executor.openOpportunity();
        assertEq(newId, 2);
        assertEq(executor.getOpportunity(newId).price, 1700e8);
        vm.expectRevert(LiquidationExecutor.OpportunityClosed.selector);
        vm.prank(bob);
        executor.liquidateAndSwap(id, 0, block.timestamp);
    }

    function test_HealthyPositionCannotOpenOpportunity() public {
        executor.cancelOpportunity(id);
        oracle.setPrice(2000e8);
        vm.expectRevert(LiquidationExecutor.HealthyPosition.selector);
        executor.openOpportunity();
    }

    function test_CannotOpenDuplicateOrReuseClosedId() public {
        vm.expectRevert(LiquidationExecutor.OpportunityAlreadyOpen.selector);
        executor.openOpportunity();
        vm.prank(bob);
        executor.liquidateAndSwap(id, 0, block.timestamp);
        vm.expectRevert(LiquidationExecutor.HealthyPosition.selector);
        executor.openOpportunity();
        vm.expectRevert(LiquidationExecutor.OpportunityClosed.selector);
        executor.liquidateAndSwap(id, 0, block.timestamp);
    }

    function test_CollateralCapsQAtLowPrice() public {
        executor.cancelOpportunity(id);
        oracle.setPrice(100e8);
        uint256 newId = executor.openOpportunity();
        LiquidationExecutor.Opportunity memory op = executor.getOpportunity(newId);
        assertEq(op.qUsdc, 952_380952);
        assertLe(op.seizedWeth, 10 ether);
        vm.prank(bob);
        executor.liquidateAndSwap(newId, 0, block.timestamp);
        assertGt(executor.debtUsdc(), 0); // Under-collateralized debt is not erased.
    }

    function test_OnlyOwnerCanSeedCancelOrForceFailure() public {
        vm.startPrank(alice);
        vm.expectRevert(LiquidationExecutor.OnlyOwner.selector);
        executor.seedPosition(1 ether, U);
        vm.expectRevert(LiquidationExecutor.OnlyOwner.selector);
        executor.cancelOpportunity(id);
        vm.expectRevert(MockAMM.OnlyOwner.selector);
        amm.setFailSwap(true);
        vm.expectRevert(MockAMM.OnlyOwner.selector);
        amm.seed(1 ether, U);
        vm.stopPrank();
    }

    function test_SeedCannotBeOverwritten() public {
        vm.expectRevert(LiquidationExecutor.InvalidSeed.selector);
        executor.seedPosition(10 ether, 15_000 * U);
        vm.expectRevert(MockAMM.InvalidSeed.selector);
        amm.seed(1000 ether, 2_000_000 * U);
    }

    function test_UnknownIdsRevert() public {
        vm.expectRevert(LiquidationExecutor.OpportunityClosed.selector);
        executor.liquidateAndSwap(0, 0, block.timestamp);
        vm.expectRevert(LiquidationExecutor.OpportunityClosed.selector);
        executor.liquidateAndSwap(999, 0, block.timestamp);
    }

    function testFuzz_SwapReserveAccounting(uint96 rawAmount) public {
        uint256 amount = bound(uint256(rawAmount), 1e12, 100 ether);
        weth.mint(address(this), amount);
        uint256 oldBalance = usdc.balanceOf(address(this));
        uint256 output = amm.swapExactWethForUsdc(amount, 0, address(this));
        assertEq(usdc.balanceOf(address(this)), oldBalance + output);
        assertEq(amm.reserveUsdc(), reserveU - output);
        assertEq(amm.reserveWeth(), reserveW + amount);
        assertEq(usdc.balanceOf(address(amm)), amm.reserveUsdc());
        assertEq(weth.balanceOf(address(amm)), amm.reserveWeth());
        assertGe(amm.reserveWeth() * amm.reserveUsdc(), reserveW * reserveU);
    }
}
