# UniBank Smart Contract — Team 8: Deposit Transfer

A simple educational banking smart contract for learning about deposits, withdrawals, interest rates, role-based access control, and reserve management.

> **Team 8 extension.** This version extends the original UniBank smart contract with the ability to transfer an entire active deposit to another authorized user.
>
> The original deposit conditions are preserved during the transfer. The sender's original record is marked as inactive, and a new record is appended to the recipient's deposit history. No ETH or reserves are moved during the operation.
>
> Contract file: `UniBank.sol` (Solidity 0.8.26).

## Team 8 Members

- Gyunay Sabriev Basriev
- Beydzhan Beyhan Eredzheb

## Team 8 at a Glance

| Rule | Team 8 |
|---|---|
| Transfer type | Entire active deposit |
| Partial transfer | Not allowed |
| Recipient | Must be an authorized user |
| Self-transfer | Not allowed |
| Zero address | Not allowed |
| Deposit amount | Preserved |
| Interest rate | Original rate is preserved |
| Deposit timestamp | Original timestamp is preserved |
| Maturity period | Original maturity is preserved |
| ETH movement | No ETH is transferred |
| Reserve changes | No reserve changes |
| Original deposit | Marked as inactive |
| New deposit | Appended to recipient's deposit history |
| Event | `DepositTransferred` |

## Key Concepts

### Interest Rate System

- Interest rates are set **per minute** in **basis points** (100 BP = 1%).
- Each deposit captures a **snapshot** of the current interest rate.
- Changing the interest rate only affects **NEW** deposits.
- Example: 100 BP = 1% per minute.

### Reserve Management

- The owner must add reserves to cover interest payments.
- Reserves are tracked separately from user deposits.
- Withdrawals will fail if reserves are insufficient.

### Role-Based Access Control

- **Owner**: Can do everything (set by deployer).
- **Administrator**: Can manage users and change interest rates.
- **Authorized User**: Can deposit, withdraw, and transfer deposits (must be whitelisted).

### Deposit Lock Period

- All deposits have a **2-minute maturity period**.
- Users cannot withdraw before maturity.
- **(Team 8)** A deposit can be transferred before maturity. The recipient inherits the original deposit timestamp and maturity period. Transferring does not restart the maturity period.

## Testing Guide for Remix VM (Prague)

### Step 1: Deploy the Contract

1. Open [Remix IDE](https://remix.ethereum.org/).
2. Create a new file `UniBank.sol` and paste the contract code.
3. Set compiler to **0.8.26**.
4. Select environment: **Remix VM (Prague)**.
5. Deploy the contract.
6. Note the deployed contract address.

### Step 2: Initial Setup (As Owner)

The deployer account is automatically the owner.

#### 2.1 Activate the Bank

```solidity
setBankStatus(true)
```

#### 2.2 Set Initial Interest Rate

Set to 100 BP (1% per minute):

```solidity
setInterestRatePerMinuteBP(100)
```

#### 2.3 Add Reserves

Add sufficient ETH to cover interest payments:

```solidity
addReserves() // Send 10 ETH
```

Check reserves:

```solidity
getReserves() // Should return 10000000000000000000 (10 ETH in wei)
```

#### 2.4 Create an Administrator

Switch to a different account in Remix, copy its address, then switch back to owner:

```solidity
addAdmin(0x...) // Paste admin address
```

Verify:

```solidity
admins(0x...) // Should return true
```

#### 2.5 Whitelist Users

Add the owner and the accounts that will participate in testing as authorized users:

```solidity
addAuthorizedUser(0x...) // Owner address, if needed for deposits
addAuthorizedUser(0x...) // Sender address (B)
addAuthorizedUser(0x...) // Recipient address (C)
```

The sender and recipient must both be authorized users.

### Step 3: Test Deposits (As Authorized User)

Switch to an authorized user account.

#### 3.1 Make First Deposit

```solidity
deposit() // Send 1 ETH
```

Check event `DepositMade` and note the `depositIndex` (should be 0 for the user's first deposit) and `rateBP` (should be 100).

#### 3.2 View Deposit Details

```solidity
getUserDepositsCount(0x...) // Your address
getDeposit(0x..., 0) // Your address and depositIndex 0
```

The deposit details include the amount, original timestamp, interest rate, maturity period, and withdrawal status.

### Step 4: Test Admin Functions

Switch to the admin account.

#### 4.1 Change Interest Rate

```solidity
setInterestRatePerMinuteBP(200) // Change to 2% per minute
```

Check event `InterestRateChanged` — old rate should be 100 and new rate should be 200.

#### 4.2 Whitelist a New User

```solidity
addAuthorizedUser(0x...) // New user address
```

#### 4.3 Remove a User

```solidity
removeAuthorizedUser(0x...) // Some user address
```

### Step 5: Test Multiple Deposits with Different Rates

Switch to an authorized user.

#### 5.1 Make Second Deposit (at New Rate)

```solidity
deposit() // Send 1 ETH
```

This deposit should capture the new rate (200 BP = 2% per minute).

Verify:

```solidity
getDeposit(0x..., 1) // Should show interestRateBPAtDeposit = 200
```

### Step 6: Test Interest Calculation Preview

While waiting for maturity, preview the interest:

```solidity
previewInterest(0x..., 0) // Your address, depositIndex 0
previewInterest(0x..., 1) // Your address, depositIndex 1
```

The second deposit should accrue interest at double the rate of the first, assuming the same elapsed time.

### Step 7: Wait for Maturity

**IMPORTANT**: In Remix VM, you need to wait 2 minutes after the original deposit was created.

To test immediately, you can:

1. Wait 2 minutes in real time.
2. Use Remix's time manipulation, if available.
3. For educational purposes, temporarily change `DEPOSIT_LOCK_MINUTES` to `0` in the contract. This changes the behavior and should only be used for a temporary test deployment.

### Step 8: Test Withdrawals

After 2 minutes have passed since the relevant deposit was created:

#### 8.1 Withdraw First Deposit (at Old Rate)

```solidity
withdrawDeposit(0) // depositIndex 0
```

Check event `WithdrawalMade`:

- `principal` should be the deposit amount.
- `interest` should be calculated at the rate stored when the deposit was created.
- The user receives `principal + interest`.

Verify reserves decreased by the interest paid:

```solidity
getReserves()
```

#### 8.2 Withdraw Second Deposit (at New Rate)

```solidity
withdrawDeposit(1) // depositIndex 1
```

The interest should be approximately double that of the first deposit if both have the same elapsed time (2% vs 1% per minute).

### Step 9: Test Insufficient Reserves Scenario

To test the reserve protection:

1. Make a large deposit (e.g., 50 ETH).
2. Wait for some time to accrue significant interest.
3. Try to withdraw when reserves are insufficient.

Expected: Transaction should revert with:

`Insufficient reserves to cover interest.`

### Step 10: Test Admin Rights Revocation

Switch to owner account.

#### 10.1 Revoke Admin Rights

```solidity
revokeAdmin(0x...) // Admin address
```

#### 10.2 Verify Admin Can No Longer Perform Actions

Switch to the former admin account and try:

```solidity
setInterestRatePerMinuteBP(300) // Should fail
addAuthorizedUser(0x...) // Should fail
```

Both should revert with:

`Only owner or admin can execute this.`

### Step 11: Test Access Control

#### 11.1 Test Unauthorized User Deposit

Switch to an account that was NOT whitelisted:

```solidity
deposit() // Should fail with "User is not authorized."
```

#### 11.2 Test Bank Deactivation

Switch to owner:

```solidity
setBankStatus(false)
```

Now try to deposit as an authorized user:

```solidity
deposit() // Should fail with "Bank is not active."
```

## Team 8 Extension: Deposit Transfer

### Overview

The Team 8 extension allows an authorized user to transfer an entire active deposit to another authorized user.

The transfer changes the ownership of the deposit without moving ETH and without changing the bank's reserves.

The recipient receives a new deposit record containing the original deposit conditions.

The sender's original record remains in the sender's deposit history but is marked as inactive.

### Transfer Rules

The `transferDeposit(uint256 depositIndex, address recipient)` function follows these rules:

1. Only an authorized user can initiate the transfer.
2. The bank must be active.
3. The specified deposit index must exist in the sender's deposit history.
4. The deposit must still be active.
5. The recipient cannot be the zero address.
6. The recipient cannot be the sender.
7. The recipient must be an authorized user.
8. The entire deposit is transferred; partial transfers are not supported.
9. The original amount, timestamp, interest rate, and maturity period are preserved.
10. The sender's original record is marked as inactive.
11. A new record is appended to the recipient's deposit history.
12. No ETH is transferred and `totalReserves` is not modified.

### Function

```solidity
function transferDeposit(uint256 depositIndex, address recipient)
    external
    onlyIfBankActive
    onlyAuthorizedUser
```

The function accepts:

- `depositIndex`: Index of the sender's deposit.
- `recipient`: Address of the new deposit owner.

### Deposit Transfer Logic

1. The sender selects an active deposit using its index.
2. The contract validates the deposit index and checks that the deposit is active.
3. The contract validates the recipient address and authorization.
4. The original deposit details are copied into memory.
5. The sender's original deposit is marked as inactive.
6. The copied deposit is appended to the recipient's deposit history.
7. The new deposit index is determined.
8. The `DepositTransferred` event is emitted.

The transfer preserves the original deposit conditions. It does not restart the maturity period.

### Successful Transfer Demonstration

Use three Remix accounts:

- **A**: Owner.
- **B**: Authorized user and sender.
- **C**: Authorized user and recipient.

Preparation:

1. Deploy the contract using account A.
2. Activate the bank.
3. Add sufficient reserves.
4. Set the interest rate to 100 BP.
5. Authorize accounts B and C.
6. Switch to account C and make a deposit of 1 ETH. Its first deposit index should be 0.
7. Switch to account B and make a deposit of 1 ETH. Its first deposit index should be 0.

Demonstration:

| # | Account | Call | Expected result |
|---|---|---|---|
| 1 | C | `deposit()` with 1 ETH | Recipient has a deposit at index 0 |
| 2 | B | `deposit()` with 1 ETH | Sender has a deposit at index 0 |
| 3 | B | `transferDeposit(0, C)` | Transfer succeeds |
| 4 | C | `getUserDepositsCount(C)` | Recipient has two deposit records |
| 5 | C | `getDeposit(C, 1)` | Transferred deposit appears at index 1 |
| 6 | B | `getDeposit(B, 0)` | Original record is marked as withdrawn/inactive |
| 7 | B | `withdrawDeposit(0)` | Rejected: deposit is not active |
| 8 | C | `withdrawDeposit(1)` after original maturity | Successful withdrawal, if sufficient reserves are available |

**Important:** The recipient must wait only for the remaining time until the original deposit reaches maturity. The transfer does not restart the 2-minute period.

### Example of Preserved Deposit Conditions

Suppose account B creates a deposit with:

- Amount: 1 ETH.
- Interest rate: 100 BP.
- Original timestamp: T.
- Maturity period: 2 minutes.

After one minute, B transfers the deposit to C.

The new record at C must preserve:

- Amount: 1 ETH.
- Interest rate: 100 BP.
- Original timestamp: T.
- Maturity period: 2 minutes.

After another minute, the original maturity period has elapsed. C can withdraw the transferred deposit, subject to the normal withdrawal and reserve checks.

B cannot withdraw the original record because it has been marked as inactive.

### Rejected Transfer Scenarios

The following tests should be performed using valid Remix account addresses and appropriate deposit indexes.

| Test | Expected result |
|---|---|
| Transfer to yourself | Reverts: `Cannot transfer to yourself.` |
| Transfer to an unauthorized recipient | Reverts: `Recipient is not authorized.` |
| Transfer to the zero address | Reverts: `Invalid recipient address.` |
| Transfer using an invalid deposit index | Reverts: `Invalid deposit index.` |
| Transfer an already inactive deposit | Reverts: `Deposit is not active.` |

The transaction should revert without changing the deposit histories or reserves.

### DepositTransferred Event

The contract emits the following event after a successful transfer:

```solidity
event DepositTransferred(
    address indexed from,
    address indexed to,
    uint256 fromDepositIndex,
    uint256 toDepositIndex
);
```

Event parameters:

| Parameter | Description |
|---|---|
| `from` | Address of the previous deposit owner |
| `to` | Address of the new deposit owner |
| `fromDepositIndex` | Index of the original deposit |
| `toDepositIndex` | Index of the new deposit in the recipient's history |

The event can be inspected in the Remix transaction logs.

### Verification Checklist

After performing a successful transfer, verify that:

- The transaction succeeds.
- The `DepositTransferred` event is emitted.
- The sender's original record is marked as inactive.
- The recipient's deposit count increases by one.
- The transferred deposit is appended instead of replacing an existing record.
- The amount remains unchanged.
- The original timestamp remains unchanged.
- The original interest rate remains unchanged.
- The original maturity period remains unchanged.
- The sender cannot withdraw the old record.
- The recipient can withdraw the transferred deposit after its original maturity, provided the bank is active and sufficient reserves are available.
- `getReserves()` remains unchanged immediately after the transfer.

## Interest Calculation Example

### Example 1: 1 ETH at 1% per Minute for 5 Minutes

- Principal: 1 ETH = 1,000,000,000,000,000,000 wei.
- Rate: 100 BP = 1%.
- Time: 5 minutes.
- Interest per minute: 1 ETH × 100 / 10,000 = 0.01 ETH.
- Total interest: 0.01 ETH × 5 = 0.05 ETH.
- **Total payout: 1.05 ETH.**

### Example 2: 1 ETH at 2% per Minute for 5 Minutes

- Principal: 1 ETH.
- Rate: 200 BP = 2%.
- Time: 5 minutes.
- Interest per minute: 1 ETH × 200 / 10,000 = 0.02 ETH.
- Total interest: 0.02 ETH × 5 = 0.1 ETH.
- **Total payout: 1.1 ETH.**

## Function Reference

### Owner Functions

- `setBankStatus(bool)` - Activate or deactivate the bank.
- `addReserves()` - Add ETH reserves to cover interest (payable).
- `addAdmin(address)` - Grant admin rights.
- `revokeAdmin(address)` - Revoke admin rights.

### Owner or Admin Functions

- `setInterestRatePerMinuteBP(uint256)` - Set interest rate for NEW deposits.
- `addAuthorizedUser(address)` - Whitelist a user.
- `removeAuthorizedUser(address)` - Remove a user from whitelist.

### User Functions

- `deposit()` - Deposit ETH (payable, must be authorized).
- `withdrawDeposit(uint256)` - Withdraw a specific deposit with interest.
- `transferDeposit(uint256, address)` - Transfer an entire active deposit to another authorized user while preserving its original conditions. **(Team 8)**

### View Functions

- `getEthBalance()` - Get the contract's total ETH balance.
- `getReserves()` - Get total reserves for interest.
- `getUserDepositsCount(address)` - Get the number of deposits for a user.
- `getDeposit(address, uint256)` - Get deposit details.
- `previewInterest(address, uint256)` - Preview current interest for a deposit.

### Events

- `BankActivated` - Emitted when the bank is activated.
- `BankDeactivated` - Emitted when the bank is deactivated.
- `ReserveAdded` - Emitted when reserves are added.
- `InterestRateChanged` - Emitted when the interest rate changes.
- `AdminAdded` - Emitted when an administrator is added.
- `AdminRevoked` - Emitted when an administrator is revoked.
- `UserWhitelisted` - Emitted when a user is authorized.
- `UserRemoved` - Emitted when a user is removed.
- `DepositMade` - Emitted when a deposit is created.
- `WithdrawalMade` - Emitted when a deposit is withdrawn.
- `DepositTransferred(from, to, fromDepositIndex, toDepositIndex)` - Emitted when a deposit is successfully transferred. **(Team 8)**

## Security Features

1. **Checks-Effects-Interactions Pattern**: Prevents reentrancy attacks.
2. **Separate Reserve Accounting**: Reserves are tracked separately from user deposits.
3. **Role-Based Access Control**: Three-tier permission system.
4. **Deposit Maturity Lock**: Prevents premature withdrawals.
5. **Interest Rate Snapshot**: Each deposit locks in its rate.
6. **Overflow Protection**: Solidity 0.8+ built-in checks.
7. **No Direct Transfers**: `receive()` and `fallback()` reject accidental ETH.
8. **Deposit Ownership Transfer (Team 8)**: Only active deposits can be transferred, and only to another authorized user.
9. **Deposit Conditions Preservation (Team 8)**: The original amount, timestamp, interest rate, and maturity period are preserved.
10. **No ETH or Reserve Movement (Team 8)**: Transferring a deposit does not move ETH or modify `totalReserves`.
11. **Transfer History (Team 8)**: The sender's original record is marked inactive and the recipient receives a new record.

## Common Issues

### "User is not authorized"

- The user must be whitelisted using `addAuthorizedUser()`.

### "Bank is not active"

- Owner must call `setBankStatus(true)`.

### "Your deposit has not reached maturity"

- Wait at least 2 minutes after the original deposit was created.

### "Insufficient reserves to cover interest"

- Owner needs to add more reserves using `addReserves()`.

### "Deposit does not exist"

- Check the deposit index using `getUserDepositsCount()`.

### "Invalid deposit index."

- Check the sender's deposit count and use a valid index.

### "Deposit is not active."

- The deposit may have already been withdrawn or transferred to another user.

### "Invalid recipient address."

- The zero address cannot receive a deposit.

### "Cannot transfer to yourself."

- The recipient must be a different address from the sender.

### "Recipient is not authorized."

- The recipient must be whitelisted using `addAuthorizedUser()`.

## Notes for Students

- Interest is calculated using **integer math**, which rounds down.
- Time is measured in **whole minutes** (partial minutes don't count).
- The interest rate is in **basis points**: 100 BP = 1%, 10 BP = 0.1%.
- Each user can have **multiple active deposits**.
- Each deposit remembers its own interest rate.
- The contract uses **wei** (1 ETH = 10^18 wei).
- **(Team 8)** A transferred deposit keeps its original timestamp, rate, amount, and maturity period.
- **(Team 8)** The transfer does not move ETH or modify the bank's reserves.
- **(Team 8)** The sender's old record remains in the deposit history but is marked as inactive.
- **(Team 8)** The recipient receives a new record appended to their deposit history.

## Frontend demonstration

The frontend uses MetaMask with Hardhat Local (chain ID 1337). This is separate
from Remix VM (Prague), so a contract deployed in Remix VM is not available to
the frontend. Deploy the contract to the network used by the frontend before
testing the UI.

## License

MIT License - Educational purposes
