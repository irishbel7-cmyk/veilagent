// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "../contracts/VeilAgent.sol";

interface Vm {
    function prank(address) external;
    function deal(address, uint256) external;
    function warp(uint256) external;
    function expectRevert(bytes calldata) external;
    function expectEmit(bool, bool, bool, bool) external;
}

contract MockERC20 {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    function mint(address to, uint256 amt) external { balanceOf[to] += amt; }
    function approve(address spender, uint256 amt) external returns (bool) { allowance[msg.sender][spender] = amt; return true; }
    function transferFrom(address from, address to, uint256 amt) external returns (bool) {
        require(allowance[from][msg.sender] >= amt, "allowance");
        require(balanceOf[from] >= amt, "balance");
        allowance[from][msg.sender] -= amt;
        balanceOf[from] -= amt;
        balanceOf[to] += amt;
        return true;
    }
}

contract VeilAgentTest {
    Vm constant vm = Vm(0x7109709ECfa91a80626fF3989D68f67F5b1DD12D);
    VeilAgent veil;
    MockERC20 token;
    address payee = address(0xA11CE);
    address payer = address(0xB0B);
    address stealth = address(0x57EA17);
    bytes meta = hex"0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"
                     hex"02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5";
    bytes eph = hex"02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9";
    bytes metadata = hex"cd"; // view tag 205, matches TS test vector

    function setUp() public {
        veil = new VeilAgent();
        token = new MockERC20();
        vm.deal(payer, 10 ether);
        token.mint(payer, 1_000_000);
    }

    function _invoice(uint256 amount) internal returns (bytes32 id) {
        vm.prank(payee);
        id = veil.createInvoice(meta, keccak256("memo"), amount, uint64(block.timestamp + 1 days));
    }

    function testCreateAndPayNative() public {
        bytes32 id = _invoice(1 ether);
        uint256 before = stealth.balance;
        vm.prank(payer);
        veil.payInvoice{value: 1 ether}(id, stealth, eph, metadata);
        require(stealth.balance == before + 1 ether, "stealth funded");
        (, , , , , bool paid, address paidTo) = veil.invoices(id);
        require(paid && paidTo == stealth, "marked paid");
        require(address(veil).balance == 0, "non-custodial");
    }

    function testDoublePayReverts() public {
        bytes32 id = _invoice(1 ether);
        vm.prank(payer);
        veil.payInvoice{value: 1 ether}(id, stealth, eph, metadata);
        vm.prank(payer);
        vm.expectRevert(bytes("paid"));
        veil.payInvoice{value: 1 ether}(id, stealth, eph, metadata);
    }

    function testWrongAmountReverts() public {
        bytes32 id = _invoice(1 ether);
        vm.prank(payer);
        vm.expectRevert(bytes("amount mismatch"));
        veil.payInvoice{value: 0.5 ether}(id, stealth, eph, metadata);
    }

    function testExpiredReverts() public {
        bytes32 id = _invoice(1 ether);
        vm.warp(block.timestamp + 2 days);
        vm.prank(payer);
        vm.expectRevert(bytes("expired"));
        veil.payInvoice{value: 1 ether}(id, stealth, eph, metadata);
    }

    function testPayERC20() public {
        bytes32 id = _invoice(500_000);
        vm.prank(payer);
        token.approve(address(veil), 500_000);
        vm.prank(payer);
        veil.payInvoiceERC20(id, address(token), stealth, eph, metadata);
        require(token.balanceOf(stealth) == 500_000, "erc20 to stealth");
        require(token.balanceOf(address(veil)) == 0, "non-custodial erc20");
    }

    function testCancelBlocksPay() public {
        bytes32 id = _invoice(1 ether);
        vm.prank(payee);
        veil.cancelInvoice(id);
        vm.prank(payer);
        vm.expectRevert(bytes("expired"));
        veil.payInvoice{value: 1 ether}(id, stealth, eph, metadata);
    }

    function testOnlyPayeeCancels() public {
        bytes32 id = _invoice(1 ether);
        vm.prank(payer);
        vm.expectRevert(bytes("not payee"));
        veil.cancelInvoice(id);
    }

    function testUnknownInvoiceReverts() public {
        vm.prank(payer);
        vm.expectRevert(bytes("no invoice"));
        veil.payInvoice{value: 1 ether}(bytes32(uint256(123)), stealth, eph, metadata);
    }
}
