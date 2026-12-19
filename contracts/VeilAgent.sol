// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title VeilAgent — private agent payments: invoice registry + ERC-5564 announcer
/// @notice Non-custodial. Payer sends tBNB to a one-time stealth address derived
///         offchain from the payee's stealth meta-address; this contract records
///         the invoice and emits the ERC-5564 announcement so the payee can scan
///         with their viewing key. Amount/sender are public on this rail —
///         amount privacy comes from the AnomaPay shielded path.
contract VeilAgent {
    struct Invoice {
        address payee;            // payee's public agent address (registry owner)
        bytes stealthMetaAddress; // ERC-5564 meta-address (spend+view pubkeys)
        bytes32 memoHash;         // hash of offchain memo/invoice JSON
        uint256 amount;           // wei (tBNB) expected
        uint64 expiry;
        bool paid;
        address stealthPaidTo;
    }

    mapping(bytes32 => Invoice) public invoices;
    uint256 public invoiceCount;

    event InvoiceCreated(bytes32 indexed invoiceId, address indexed payee, uint256 amount, uint64 expiry);
    event InvoicePaid(bytes32 indexed invoiceId, address indexed stealthAddress, uint256 amount);
    event InvoiceCancelled(bytes32 indexed invoiceId);
    /// ERC-5564 Announcement
    event Announcement(uint256 indexed schemeId, address indexed stealthAddress, address indexed caller, bytes ephemeralPubKey, bytes metadata);

    function createInvoice(bytes calldata stealthMetaAddress, bytes32 memoHash, uint256 amount, uint64 expiry)
        external returns (bytes32 invoiceId)
    {
        require(amount > 0, "amount=0");
        require(expiry > block.timestamp, "expired");
        invoiceId = keccak256(abi.encode(msg.sender, stealthMetaAddress, memoHash, amount, expiry, invoiceCount++));
        invoices[invoiceId] = Invoice(msg.sender, stealthMetaAddress, memoHash, amount, expiry, false, address(0));
        emit InvoiceCreated(invoiceId, msg.sender, amount, expiry);
    }

    /// @param ephemeralPubKey payer's ephemeral public key (scheme 1: secp256k1)
    /// @param metadata ERC-5564 metadata, first byte = view tag
    function payInvoice(bytes32 invoiceId, address stealthAddress, bytes calldata ephemeralPubKey, bytes calldata metadata)
        external payable
    {
        Invoice storage inv = invoices[invoiceId];
        require(inv.payee != address(0), "no invoice");
        require(!inv.paid, "paid");
        require(block.timestamp <= inv.expiry, "expired");
        require(msg.value == inv.amount, "amount mismatch");
        require(stealthAddress != address(0), "zero stealth");
        inv.paid = true;
        inv.stealthPaidTo = stealthAddress;
        (bool ok, ) = stealthAddress.call{value: msg.value}("");
        require(ok, "transfer failed");
        emit Announcement(1, stealthAddress, msg.sender, ephemeralPubKey, metadata);
        emit InvoicePaid(invoiceId, stealthAddress, msg.value);
    }

    /// @notice ERC-20 variant (e.g. testnet USDT). Payer must approve first.
    /// @dev Invoice amount is in token base units for this rail.
    function payInvoiceERC20(bytes32 invoiceId, address token, address stealthAddress, bytes calldata ephemeralPubKey, bytes calldata metadata)
        external
    {
        Invoice storage inv = invoices[invoiceId];
        require(inv.payee != address(0), "no invoice");
        require(!inv.paid, "paid");
        require(block.timestamp <= inv.expiry, "expired");
        require(stealthAddress != address(0), "zero stealth");
        require(token != address(0), "zero token");
        inv.paid = true;
        inv.stealthPaidTo = stealthAddress;
        (bool ok, bytes memory ret) = token.call(
            abi.encodeWithSignature("transferFrom(address,address,uint256)", msg.sender, stealthAddress, inv.amount)
        );
        require(ok && (ret.length == 0 || abi.decode(ret, (bool))), "erc20 transfer failed");
        emit Announcement(1, stealthAddress, msg.sender, ephemeralPubKey, metadata);
        emit InvoicePaid(invoiceId, stealthAddress, inv.amount);
    }

    function cancelInvoice(bytes32 invoiceId) external {
        Invoice storage inv = invoices[invoiceId];
        require(inv.payee == msg.sender, "not payee");
        require(!inv.paid, "paid");
        inv.expiry = 0; // in the past: payInvoice requires block.timestamp <= expiry
        emit InvoiceCancelled(invoiceId);
    }
}
