// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {CollateralFundingPool} from "./CollateralFundingPool.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {MockWETH} from "./mocks/MockWETH.sol";
import {MockOracle} from "./mocks/MockOracle.sol";

contract CollateralFundingPoolTest is Test {
    MockUSDC usdc;
    MockWETH weth;
    MockOracle oracle;
    CollateralFundingPool pool;
    address alice = address(0xA11CE);
    address bob = address(0xB0B);
    uint256 constant U = 1e6;
    uint256 constant D = 365 days * 10_000;

    event CollateralDeposited(address indexed account, uint256 amount);
    event Borrowed(address indexed account, uint256 amount);
    event Repaid(address indexed account, uint256 paid, uint256 principalPaid, uint256 interestPaid);
    event CollateralWithdrawn(address indexed account, uint256 amount);

    function setUp() public {
        vm.warp(1000);
        usdc = new MockUSDC();
        weth = new MockWETH();
        oracle = new MockOracle(1800e8);
        pool = new CollateralFundingPool(address(usdc), address(weth), address(oracle));
        usdc.mint(address(pool), 30_000 * U);
        usdc.mint(alice, 1500 * U);
        weth.mint(alice, 15 ether);
        vm.startPrank(alice);
        weth.approve(address(pool), type(uint256).max);
        usdc.approve(address(pool), type(uint256).max);
        pool.depositCollateral(15 ether);
        vm.stopPrank();
    }

    function borrow7500() internal {
        vm.prank(alice);
        pool.borrow(7500 * U);
    }

    function test_S0BorrowBalancesAndLimit() public {
        assertEq(pool.borrowLimit(alice), 16_200 * U);
        vm.expectEmit(true, false, false, true, address(pool));
        emit Borrowed(alice, 7500 * U);
        borrow7500();
        (CollateralFundingPool.Position memory p, uint256 debt) = pool.getPosition(alice);
        assertEq(p.collateralWeth, 15 ether);
        assertEq(p.principalUsdc, 7500 * U);
        assertEq(debt, 7500 * U);
        assertEq(usdc.balanceOf(alice), 9000 * U);
        assertEq(pool.availableLiquidity(), 22_500 * U);
        assertEq(pool.totalPrincipal(), 7500 * U);
        assertEq(pool.totalCollateral(), 15 ether);
    }

    function test_InterestAfter24Seconds() public {
        borrow7500();
        vm.warp(block.timestamp + 24);
        (CollateralFundingPool.Position memory p, uint256 debt) = pool.getPosition(alice);
        assertEq(p.accruedInterestUsdc, 185);
        assertGt(p.interestRemainder, 0);
        assertEq(debt, 7500 * U + 186);
    }

    function test_InterestAfterOneDay() public {
        borrow7500();
        vm.warp(block.timestamp + 1 days);
        (, uint256 debt) = pool.getPosition(alice);
        assertEq(debt, 7500 * U + 667_809);
    }

    function test_FullRepaymentAndWithdrawalAfterYear() public {
        borrow7500();
        vm.warp(block.timestamp + 365 days);
        (, uint256 debt) = pool.getPosition(alice);
        assertEq(debt, 7743_750000);
        vm.expectEmit(true, false, false, true, address(pool));
        emit Repaid(alice, debt, 7500 * U, 243_750000);
        vm.prank(alice);
        assertEq(pool.repay(type(uint256).max), debt);
        assertEq(usdc.balanceOf(alice), 1256_250000);
        assertEq(pool.availableLiquidity(), 30_243_750000);
        assertEq(pool.totalPrincipal(), 0);
        vm.expectEmit(true, false, false, true, address(pool));
        emit CollateralWithdrawn(alice, 15 ether);
        vm.prank(alice);
        pool.withdrawCollateral(15 ether);
        assertEq(weth.balanceOf(alice), 15 ether);
        assertEq(pool.totalCollateral(), 0);
        (, debt) = pool.getPosition(alice);
        assertEq(debt, 0);
    }

    function test_PartialRepaymentPaysInterestFirst() public {
        borrow7500();
        vm.warp(block.timestamp + 365 days);
        vm.prank(alice);
        pool.repay(1000 * U);
        (CollateralFundingPool.Position memory p,) = pool.getPosition(alice);
        assertEq(p.principalUsdc, 6743_750000);
        assertEq(p.accruedInterestUsdc, 0);
        assertEq(pool.availableLiquidity(), 23_500 * U);
        vm.warp(block.timestamp + 365 days);
        (p,) = pool.getPosition(alice);
        assertEq(p.accruedInterestUsdc, 219_171875);
    }

    function test_InterestOnlyPaymentKeepsPrincipal() public {
        borrow7500();
        vm.warp(block.timestamp + 365 days);
        vm.prank(alice);
        pool.repay(100 * U);
        (CollateralFundingPool.Position memory p,) = pool.getPosition(alice);
        assertEq(p.principalUsdc, 7500 * U);
        assertEq(p.accruedInterestUsdc, 143_750000);
    }

    function test_SecondBorrowAccruesOldPrincipalFirst() public {
        borrow7500();
        vm.warp(block.timestamp + 365 days);
        vm.prank(alice);
        pool.borrow(1000 * U);
        vm.warp(block.timestamp + 365 days);
        (CollateralFundingPool.Position memory p,) = pool.getPosition(alice);
        assertEq(p.principalUsdc, 8500 * U);
        assertEq(p.accruedInterestUsdc, 520 * U);
    }

    function test_CannotBorrowBeyondRemainingLimit() public {
        borrow7500();
        vm.expectRevert(CollateralFundingPool.BorrowLimitExceeded.selector);
        vm.prank(alice);
        pool.borrow(8700 * U + 1);
    }

    function test_AccruedInterestConsumesLimit() public {
        borrow7500();
        vm.warp(block.timestamp + 365 days);
        vm.expectRevert(CollateralFundingPool.BorrowLimitExceeded.selector);
        vm.prank(alice);
        pool.borrow(8700 * U);
    }

    function test_PriceDropRestrictsNewBorrowButAllowsRepayment() public {
        borrow7500();
        oracle.setPrice(500e8);
        assertEq(pool.borrowLimit(alice), 4500 * U);
        vm.expectRevert(CollateralFundingPool.BorrowLimitExceeded.selector);
        vm.prank(alice);
        pool.borrow(1);
        vm.prank(alice);
        pool.repay(type(uint256).max);
        (, uint256 debt) = pool.getPosition(alice);
        assertEq(debt, 0);
    }

    function test_InsufficientPoolLiquidity() public {
        weth.mint(bob, 100 ether);
        vm.startPrank(bob);
        weth.approve(address(pool), 100 ether);
        pool.depositCollateral(100 ether);
        vm.expectRevert(CollateralFundingPool.InsufficientLiquidity.selector);
        pool.borrow(30_001 * U);
        vm.stopPrank();
        assertEq(pool.totalPrincipal(), 0);
    }

    function test_CannotBorrowWithoutCollateral() public {
        vm.expectRevert(CollateralFundingPool.BorrowLimitExceeded.selector);
        vm.prank(bob);
        pool.borrow(U);
    }

    function test_CannotWithdrawWithDebt() public {
        borrow7500();
        vm.expectRevert(CollateralFundingPool.OutstandingDebt.selector);
        vm.prank(alice);
        pool.withdrawCollateral(1);
    }

    function test_FailedRepaymentPreservesDebtAndBalances() public {
        borrow7500();
        vm.prank(alice);
        usdc.transfer(bob, 9000 * U);
        vm.warp(block.timestamp + 1 days);
        (, uint256 beforeDebt) = pool.getPosition(alice);
        vm.expectRevert(abi.encodeWithSignature("ERC20InsufficientBalance(address,uint256,uint256)", alice, 0, beforeDebt));
        vm.prank(alice);
        pool.repay(type(uint256).max);
        (, uint256 afterDebt) = pool.getPosition(alice);
        assertEq(afterDebt, beforeDebt);
        assertEq(pool.totalPrincipal(), 7500 * U);
        assertEq(pool.availableLiquidity(), 22_500 * U);
    }

    function test_FailedExternalActionDoesNotCancelLoan() public {
        borrow7500();
        // An unrelated later transaction reverts. This is not a liquidation test yet.
        vm.expectRevert(abi.encodeWithSignature("ERC20InsufficientBalance(address,uint256,uint256)", alice, 9000 * U, 9001 * U));
        vm.prank(alice);
        usdc.transfer(bob, 9001 * U);
        (, uint256 debt) = pool.getPosition(alice);
        assertEq(debt, 7500 * U);
    }

    function test_FractionalInterestSurvivesPartialPayment() public {
        borrow7500();
        vm.warp(block.timestamp + 24);
        vm.prank(alice);
        pool.repay(7500 * U + 185);
        (CollateralFundingPool.Position memory p, uint256 debt) = pool.getPosition(alice);
        assertEq(p.principalUsdc, 0);
        assertGt(p.interestRemainder, 0);
        assertEq(debt, 1);
        vm.expectRevert(CollateralFundingPool.OutstandingDebt.selector);
        vm.prank(alice);
        pool.withdrawCollateral(1);
        vm.prank(alice);
        pool.repay(1);
        (, debt) = pool.getPosition(alice);
        assertEq(debt, 0);
    }

    function test_BorrowAgainAfterSettlementStartsFresh() public {
        borrow7500();
        vm.warp(block.timestamp + 24);
        vm.prank(alice);
        pool.repay(type(uint256).max);
        vm.warp(block.timestamp + 365 days);
        borrow7500();
        (CollateralFundingPool.Position memory p, uint256 debt) = pool.getPosition(alice);
        assertEq(debt, 7500 * U);
        assertEq(p.interestRemainder, 0);
    }

    function test_DepositRequiresApprovalAndRollsBack() public {
        weth.mint(bob, 1 ether);
        vm.expectRevert(abi.encodeWithSignature("ERC20InsufficientAllowance(address,uint256,uint256)", address(pool), 0, 1 ether));
        vm.prank(bob);
        pool.depositCollateral(1 ether);
        (CollateralFundingPool.Position memory p,) = pool.getPosition(bob);
        assertEq(p.collateralWeth, 0);
        assertEq(pool.totalCollateral(), 15 ether);
    }

    function test_DepositEventAndIsolatedAccounts() public {
        weth.mint(bob, 1 ether);
        vm.startPrank(bob);
        weth.approve(address(pool), 1 ether);
        vm.expectEmit(true, false, false, true, address(pool));
        emit CollateralDeposited(bob, 1 ether);
        pool.depositCollateral(1 ether);
        pool.borrow(100 * U);
        vm.stopPrank();
        (, uint256 debt) = pool.getPosition(alice);
        assertEq(debt, 0);
        assertEq(pool.borrowLimit(bob), 1080 * U);
        assertEq(pool.totalCollateral(), 16 ether);
    }

    function test_RejectZeroAmounts() public {
        vm.startPrank(alice);
        vm.expectRevert(CollateralFundingPool.ZeroAmount.selector);
        pool.depositCollateral(0);
        vm.expectRevert(CollateralFundingPool.ZeroAmount.selector);
        pool.borrow(0);
        vm.expectRevert(CollateralFundingPool.ZeroAmount.selector);
        pool.repay(0);
        vm.expectRevert(CollateralFundingPool.ZeroAmount.selector);
        pool.withdrawCollateral(0);
        vm.stopPrank();
    }

    function test_CannotRepayWithoutDebtOrWithdrawTooMuch() public {
        vm.startPrank(alice);
        vm.expectRevert(CollateralFundingPool.NoDebt.selector);
        pool.repay(1);
        vm.expectRevert(CollateralFundingPool.InsufficientCollateral.selector);
        pool.withdrawCollateral(15 ether + 1);
        vm.stopPrank();
    }

    function test_RejectWrongTokenDecimals() public {
        vm.expectRevert(CollateralFundingPool.InvalidConfiguration.selector);
        new CollateralFundingPool(address(weth), address(usdc), address(oracle));
    }

    function test_OracleOnlyOwnerAndPositivePrice() public {
        vm.expectRevert(MockOracle.OnlyOwner.selector);
        vm.prank(alice);
        oracle.setPrice(2000e8);
        vm.expectRevert(MockOracle.InvalidPrice.selector);
        oracle.setPrice(0);
        assertEq(oracle.price(), 1800e8);
    }

    function test_FrequentAccrualKeepsFractionalInterest() public {
        borrow7500();
        uint256 numerator;
        // Every second: accrue old principal, then borrow one USDC base unit.
        for (uint256 i; i < 24; i++) {
            numerator += (7500 * U + i) * 325;
            vm.warp(block.timestamp + 1);
            vm.prank(alice);
            pool.borrow(1);
        }
        (CollateralFundingPool.Position memory p, uint256 debt) = pool.getPosition(alice);
        assertEq(p.accruedInterestUsdc, numerator / D);
        assertEq(p.interestRemainder, numerator % D);
        assertEq(debt, 7500 * U + 24 + (numerator + D - 1) / D);
    }

    function test_RepaymentWithoutApprovalRollsBack() public {
        borrow7500();
        vm.prank(alice);
        usdc.approve(address(pool), 0);
        vm.expectRevert(abi.encodeWithSignature("ERC20InsufficientAllowance(address,uint256,uint256)", address(pool), 0, 7500 * U));
        vm.prank(alice);
        pool.repay(type(uint256).max);
        (, uint256 debt) = pool.getPosition(alice);
        assertEq(debt, 7500 * U);
        assertEq(pool.totalPrincipal(), 7500 * U);
        assertEq(pool.availableLiquidity(), 22_500 * U);
    }

    function testFuzz_InterestAndFullRepayment(uint32 elapsed) public {
        elapsed = uint32(bound(elapsed, 0, 10 * 365 days));
        borrow7500();
        vm.warp(block.timestamp + elapsed);
        uint256 numerator = 7500 * U * 325 * uint256(elapsed);
        uint256 expectedInterest = (numerator + D - 1) / D;
        (, uint256 debt) = pool.getPosition(alice);
        assertEq(debt, 7500 * U + expectedInterest);
        usdc.mint(alice, expectedInterest);
        vm.prank(alice);
        pool.repay(type(uint256).max);
        assertEq(pool.availableLiquidity(), 30_000 * U + expectedInterest);
        (, debt) = pool.getPosition(alice);
        assertEq(debt, 0);
    }
}
