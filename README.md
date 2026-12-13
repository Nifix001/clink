# Clink — Decentralized Payments & Rotating Savings on Solana

Clink is a Solana-based payment protocol that enables handle-based stablecoin transfers, payment requests, and decentralized rotating savings circles inspired by the traditional Nigerian savings systems.

Built with Rust and the Anchor framework, Clink provides a transparent, programmable and non-custodial payment infrastructure, with program-controlled custody limited to savings circle funds.

Developed as a capstone project for the Turbin3 Solana Builders Cohort, Q4 2026.

## 1. Project Status

| Component | Status |
|---|---|
| Anchor smart contract | Completed |
| Program instructions | 10 implemented |
| Devnet deployment | Completed |
| LiteSVM testing | At least 156 passing tests |
| Devnet integration testing | 48 passing tests |
| Trident fuzz testing | In progress |
| Frontend application | Planned |
| Mainnet deployment | Out of scope |

## 2. Deployment

| Property | Value |
|---|---|
| Network | Solana Devnet |
| Program ID | `8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ` |
| Upgrade authority | `5FaER8yXfEujMT7Q7N7BZ8hDdMgh15Vow7LgQpAeiTTy` |
| Framework | Anchor 0.31.1 |
| Token standard | SPL Token |
| Program language | Rust |

[View deployed program on Solana Explorer](https://explorer.solana.com/address/8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ?cluster=devnet)


### Tests Screeenshots
![Clink test](/clink//docs/screenshots/test%20screenshot%201.png)
![Clink test](/clink//docs/screenshots/test%20screenshot%202.png)
![Clink test](/clink//docs/screenshots/test%20screenshot%203.png)
![Clink test](/clink//docs/screenshots/test%20screenshot%204.png)
![Clink test](/clink//docs/screenshots/test%20screenshot%205.png)

### Deployment evidence

![Clink Devnet Deployment](/clink//docs/screenshots/devnet-deployment.png)

## 3. Problem Statement

Traditional peer-to-peer payments and informal savings systems face several challenges:

- Long cryptocurrency wallet addresses make payments inconvenient and susceptible to errors.
- Payment requests are frequently managed through informal communication channels.
- Traditional rotating savings groups rely on individuals to collect, manage and distribute contributions.
- Participants may lack transparent records of contributions and payouts.
- Centralized fund management introduces unnecessary custody risks.

Clink addresses these challenges through an on-chain protocol that automates payment execution, contribution accounting and savings circle distribution.

## 4. Core Features

### Handle-Based Payments

Users register a unique human-readable handle associated with their Solana wallet.

Instead of manually entering a long wallet address, a sender can resolve the recipient through their registered handle and transfer the configured stablecoin directly to the recipient's token account.

### Payment Requests

Users can create payment requests specifying a payer and an amount.

Only the designated payer can settle a request, and only the requester can cancel an unpaid request.

Request identifiers cannot be reused, including after cancellation.

### Rotating Savings Circles

Clink supports fixed-membership savings circles containing between two and ten members.

Each member contributes a predetermined amount during every round. Once all members have contributed, the designated recipient can claim the accumulated pot.

The recipient rotates according to the original membership order until every member has received a payout.

### Contribution Recovery

If a round expires without all members contributing, members who have already contributed can reclaim their individual contributions.

This prevents incomplete rounds from indefinitely holding those contributions.

## 5. Technology Stack

| Technology | Purpose |
|---|---|
| Solana | Blockchain execution and settlement |
| Rust | On-chain program development |
| Anchor 0.31.1 | Program framework and account validation |
| SPL Token | Stablecoin transfers |
| Program Derived Addresses | Deterministic program state and vault authority |
| TypeScript | Client and test implementation |
| LiteSVM 1.6.4 | Local program simulation |
| Trident 0.11.1 | Fuzz testing infrastructure |
| Mocha and Chai | Test execution and assertions |
| Solana Web3.js 1.98.4 | Blockchain interaction |
| Solana Kit 8.6.0 | LiteSVM client compatibility |

## 6. System Architecture

```mermaid
flowchart TD
    U[User Wallets] --> C[Anchor TypeScript Client]
    C --> P[Clink Solana Program]

    P --> CFG[Config PDA]
    P --> H[Handle PDA]
    P --> PR[Profile PDA]
    P --> R[Request PDA]
    P --> RC[Request Counter PDA]
    P --> SC[Circle PDA]

    P -->|Cross Program Invocation| SPL[SPL Token Program]

    SPL --> UA[User Token Accounts]
    SPL --> V[Circle Vault ATA]

    SC -->|PDA Signing Authority| V
    CFG -->|Accepted Mint| SPL
```

Clink separates program state from token custody.

Program-derived accounts store configuration, user identities, payment requests and savings circle state.

The SPL Token Program manages token balances and executes transfers through cross-program invocations.

Direct payments and payment request settlements move tokens between user-owned token accounts. Only savings circle contributions are held in program-controlled vaults.

## 7. Program Account Architecture

Clink uses six program-owned account types.

| Account | PDA seeds | Purpose |
|---|---|---|
| Config | `["config"]` | Stores the accepted token mint |
| Profile | `["profile", owner]` | Associates a wallet with its handle |
| Handle | `["handle", handle_bytes]` | Resolves a unique handle to its owner |
| Request | `["request", requester, request_id]` | Stores a payment request |
| RequestCounter | `["request_counter", requester]` | Enforces sequential, non-reusable request IDs |
| Circle | `["circle", organiser, circle_id]` | Stores savings circle state |

Numeric identifiers used in PDA derivation are encoded as little-endian unsigned 64-bit integers.

The circle vault is the canonical associated token account of the Circle PDA for the configured mint.

```mermaid
flowchart LR
    W[Wallet] --> PR[Profile PDA]
    PR --> H[Handle PDA]
    H --> W

    W --> RC[Request Counter PDA]
    RC --> R1[Request ID 0]
    RC --> R2[Request ID 1]
    RC --> R3[Request ID 2]

    W --> C[Circle PDA]
    C --> V[Circle Vault ATA]
    CFG[Config PDA] --> M[Accepted Mint]
    M --> V
```

### Config

Stores the globally accepted SPL token mint and PDA bump.

The configuration is initialized once by the authorized deployer and cannot be changed through the current instruction set.

### Profile

Stores the wallet owner, registered handle, handle length and PDA bump.

### Handle

Stores the owner of a unique registered handle and its PDA bump.

### Request

Stores the requester, designated payer, request identifier, amount, status and PDA bump.

### RequestCounter

Stores the requester, next available request identifier and PDA bump.

The counter persists even when an individual request account is closed.

### Circle

Stores:

- Organiser address
- Circle identifier
- Accepted token mint
- Fixed contribution amount
- Ordered member addresses
- Member count
- Contribution flags
- Current round index
- Round duration
- Round deadline
- Circle status
- PDA bump

## 8. Program Instructions

Clink exposes ten instructions.

| ID | Instruction | Authorized signer | Purpose |
|---|---|---|---|
| IX-01 | `initialize_config` | Deployer | Initialize the accepted mint |
| IX-02 | `register_handle` | User | Register a unique handle |
| IX-03 | `pay_by_handle` | Sender | Transfer tokens to a handle owner |
| IX-04 | `create_request` | Requester | Create a payment request |
| IX-05 | `pay_request` | Named payer | Settle an open request |
| IX-06 | `cancel_request` | Requester | Cancel an unpaid request |
| IX-07 | `create_circle` | Organiser | Create a savings circle |
| IX-08 | `contribute` | Circle member | Contribute to the current round |
| IX-09 | `claim_pot` | Designated recipient | Claim a fully funded pot |
| IX-10 | `reclaim_contribution` | Paid member | Recover funds from an expired incomplete round |

### IX-01: Initialize Config

```rust
initialize_config()
```

Initializes the global configuration PDA using a valid SPL token mint.

Requirements:

- Only the authorized deployer can initialize the configuration.
- Initialization can occur only once.
- The supplied mint must be a valid SPL token mint.

### IX-02: Register Handle

```rust
register_handle(handle: String)
```

Creates a Profile PDA and a Handle PDA.

Requirements:

- Handles must contain between 3 and 16 characters.
- Only lowercase ASCII letters, digits and underscores are accepted.
- Each wallet can register only one handle.
- Each handle can belong to only one wallet.

### IX-03: Pay By Handle

```rust
pay_by_handle(handle: String, amount: u64)
```

Transfers the configured token directly from the sender to the registered handle owner.

Requirements:

- Amount must be greater than zero.
- Recipient handle must exist.
- Sender must authorize the transfer.
- Self-payments are prohibited.
- Sender must have sufficient token balance.
- The configured token mint must be used.

### IX-04: Create Request

```rust
create_request(request_id: u64, amount: u64)
```

Creates an open payment request addressed to a specific payer.

Requirements:

- Amount must be greater than zero.
- Requester and payer must be different wallets.
- Request identifiers must follow the requester's sequential counter.
- Previously used identifiers cannot be reused.

### IX-05: Pay Request

```rust
pay_request()
```

Settles an open request by transferring the recorded amount from the designated payer to the requester.

Requirements:

- Only the named payer can settle the request.
- The request must be open.
- The configured token mint must be used.
- The transferred amount must equal the stored request amount.
- A paid request cannot be paid again.

### IX-06: Cancel Request

```rust
cancel_request()
```

Closes an open payment request and returns its rent-exempt lamports to the requester.

Requirements:

- Only the original requester can cancel.
- Paid requests cannot be cancelled.
- Cancelled request identifiers remain permanently consumed.

### IX-07: Create Circle

```rust
create_circle(
    circle_id: u64,
    contribution: u64,
    round_length: i64,
    members: Vec<Pubkey>
)
```

Creates a savings circle and its associated token vault.

Requirements:

- Between 2 and 10 unique members.
- Contribution amount must be greater than zero.
- Round duration must be between 30 and 365 days.
- The configured token mint must be used.
- Pot calculation and deadline arithmetic must not overflow.
- Initial round index is zero.
- All contribution flags initially indicate unpaid.

### IX-08: Contribute

```rust
contribute()
```

Transfers the fixed contribution amount from a member's token account to the circle vault.

Requirements:

- Circle must be active.
- Signer must be a registered circle member.
- Member must not have contributed during the current round.
- Current timestamp must be earlier than the round deadline.
- The contribution must use the circle's configured mint.

### IX-09: Claim Pot

```rust
claim_pot()
```

Transfers the accumulated pot to the member whose turn it is.

Requirements:

- Circle must be active.
- Every member must have contributed.
- Only the designated recipient can claim.
- Payout equals the fixed contribution multiplied by the number of members.
- Contribution flags are reset after payout.
- The next round begins unless the final recipient has been paid.
- The final payout marks the circle as completed.

### IX-10: Reclaim Contribution

```rust
reclaim_contribution()
```

Allows a paid member to recover their contribution from an expired, incomplete round.

Requirements:

- Circle must be active.
- Round deadline must have been reached.
- Not all members have contributed.
- Signer must be a member who has already contributed.
- Only the member's recorded contribution can be reclaimed.
- The member's contribution flag is cleared after reclamation.

## 9. Payment Flow

```mermaid
sequenceDiagram
    participant S as Sender
    participant C as Clink Program
    participant H as Handle PDA
    participant T as SPL Token Program
    participant R as Recipient Token Account

    S->>C: pay_by_handle(handle, amount)
    C->>H: Resolve recipient
    H-->>C: Recipient public key
    C->>C: Validate amount, mint and authority
    C->>T: transfer_checked
    T->>R: Credit recipient
    T-->>C: Transfer successful
    C-->>S: Transaction confirmed
```

The recipient does not need to sign a direct payment transaction.

Clink does not retain custody of direct payment funds.

## 10. Payment Request Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Open: create_request
    Open --> Paid: pay_request
    Open --> Cancelled: cancel_request
    Paid --> [*]
    Cancelled --> [*]: Request PDA closed
```

Cancelled is a conceptual lifecycle state rather than a stored account status. Cancellation closes the Request PDA, while the RequestCounter PDA remains.

## 11. Savings Circle Lifecycle

```mermaid
flowchart TD
    A[Create Circle] --> B[Active Round]
    B --> C[Members Contribute]
    C --> D{All members paid?}

    D -->|Yes| E[Designated Recipient Claims Pot]
    E --> F{Final round?}
    F -->|Yes| G[Circle Completed]
    F -->|No| H[Reset Flags and Advance Round]
    H --> B

    D -->|No| I{Deadline reached?}
    I -->|No| C
    I -->|Yes| J[Paid Members Reclaim Contributions]
    J --> K[Expired Round - No Restart]
```

A round can complete before its deadline if every member contributes.

The 30-day minimum duration defines the contribution window rather than a mandatory waiting period for a fully funded payout.

### Example: Three-Member Circle

Assume Alice, Bob and Charlie each contribute 100 tokens per round.

| Round | Alice contributes | Bob contributes | Charlie contributes | Pot | Recipient |
|---|---:|---:|---:|---:|---|
| 1 | 100 | 100 | 100 | 300 | Alice |
| 2 | 100 | 100 | 100 | 300 | Bob |
| 3 | 100 | 100 | 100 | 300 | Charlie |

Each member contributes 300 tokens over the complete lifecycle and receives a single payout of 300 tokens.

```mermaid
flowchart LR
    A[Alice: 100] --> V[Circle Vault: 300]
    B[Bob: 100] --> V
    C[Charlie: 100] --> V
    V -->|Round 1 payout| R[Alice: 300]
```

The payout recipient rotates according to the fixed member ordering.

## 12. Security Architecture

### Signer Authorization

Sensitive instructions require signatures from the appropriate wallet.

A transaction cannot spend another user's tokens or cancel another user's payment request without satisfying the program's authorization constraints.

### Deterministic Account Validation

PDA seed constraints ensure that supplied accounts correspond to the expected program state.

This protects against account substitution and unauthorized access to unrelated program accounts.

### Token Mint Validation

All payment and savings operations use the configured SPL token mint.

Incorrect token mints and invalid token accounts are rejected.

### Vault Authority

Circle vaults are controlled by their corresponding Circle PDAs.

Outgoing transfers are authorized using PDA signer seeds through cross-program invocations.

### Duplicate Protection

The program prevents:

- Duplicate handle registrations
- Multiple handles per wallet
- Reused payment request identifiers
- Repeated request settlement
- Duplicate circle members
- Multiple contributions during a single round
- Unauthorized or repeated pot claims

### Arithmetic Safety

Checked arithmetic is used for critical calculations, including:

- Total pot calculation
- Round deadline calculation
- Request counter advancement
- Accounted vault balances

### Account Closure

Cancelling an open payment request closes its PDA and returns the account's rent-exempt lamports to the requester.

The persistent request counter prevents the closed identifier from being reused.

### Vault Pre-Creation Protection

Circle creation supports an existing canonical vault through conditional initialization, preventing an attacker from blocking circle creation simply by pre-creating its associated token account.

## 13. Protocol Invariants

The protocol defines the following financial and state invariants.

| ID | Invariant |
|---|---|
| REQ-44 | Circle vault balance must be at least the total outstanding recorded contributions |
| REQ-45 | Circle funds can only be distributed to authorized circle members |
| REQ-46 | Clink transfer operations conserve token balances |
| REQ-47 | A registered handle cannot belong to multiple wallets |

### Vault Solvency

For a circle with contribution amount C and N members marked as paid:

```
Accounted balance = C × N

Actual vault balance >= Accounted balance
```

The actual balance may exceed the accounted balance because third parties can transfer unsolicited tokens directly into a vault.

Such donations do not increase the authorized pot or individual reclaim amount.

### Token Conservation

For a successful token transfer:

```
Sender balance before + Recipient balance before
=
Sender balance after + Recipient balance after
```

Clink does not mint or burn tokens during its payment and savings instructions.

### Handle Uniqueness

Every registered handle maps to a single owner through its deterministic Handle PDA.

### Membership Authorization

Only members listed in a circle can receive funds through its claim and reclaim instructions, subject to the corresponding eligibility rules.

## 14. Project Structure

```
clink/
├── programs/
│   └── clink/
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs
│           ├── constants.rs
│           ├── error.rs
│           ├── instructions/
│           │   ├── mod.rs
│           │   ├── initialize_config.rs
│           │   ├── register_handle.rs
│           │   ├── pay_by_handle.rs
│           │   ├── create_request.rs
│           │   ├── pay_request.rs
│           │   ├── cancel_request.rs
│           │   ├── create_circle.rs
│           │   ├── contribute.rs
│           │   ├── claim_pot.rs
│           │   └── reclaim_contribution.rs
│           └── state/
│               ├── mod.rs
│               ├── config.rs
│               ├── profile.rs
│               ├── handle.rs
│               ├── request.rs
│               ├── request_counter.rs
│               └── circle.rs
├── tests/
│   ├── helpers/
│   ├── 01-initialize-config.test.ts
│   ├── 02-register-handle.test.ts
│   ├── 03-pay-by-handle.test.ts
│   ├── 04-payment-request.test.ts
│   ├── 05-create-circle.test.ts
│   ├── 06-contribute.test.ts
│   ├── 07-claim-pot.test.ts
│   ├── 08-reclaim-contribution.test.ts
│   └── 09-circle-lifecycle.test.ts
├── devnet-tests/
│   ├── helpers/
│   │   ├── setup.ts
│   │   └── instructions.ts
│   └── clink.devnet.test.ts
├── trident-tests/
├── docs/
│   └── screenshots/
├── Anchor.toml
├── Cargo.toml
├── package.json
├── tsconfig.json
└── README.md
```

The modular architecture separates instruction execution, account state, constants, error handling and testing infrastructure.

## 15. Testing Strategy

Clink uses multiple testing environments to validate program correctness.

### LiteSVM

LiteSVM provides fast, isolated local execution of the compiled Solana program.

The test suite covers:

- Successful instruction execution
- Invalid input rejection
- Signer authorization
- PDA validation
- Token mint validation
- Account closure
- Request identifier persistence
- Duplicate contribution prevention
- Savings circle lifecycle
- Deadline boundary conditions
- Expired-round contribution recovery
- Token balance conservation

LiteSVM also supports simulated clock advancement, allowing the 30-day deadline to be tested without weakening the deployed program's restrictions.

At least 156 local tests have been confirmed passing.

![LiteSVM Test Results](docs/screenshots/litesvm-tests.png)

### Devnet Integration Tests

The devnet suite executes transactions against the actual deployed Clink program.

The test environment uses:

- A six-decimal mock stablecoin
- Four independently generated test wallets
- A funded devnet deployer wallet
- Anchor RPC transactions
- On-chain account state verification
- Actual SPL token balance verification

### Devnet Test Results

**48 passing tests — 100% pass rate.**

| Test category | Passing tests |
|---|---:|
| Initialize Config | 4 |
| Register Handle | 5 |
| Pay By Handle | 5 |
| Create Request | 4 |
| Pay Request | 3 |
| Cancel Request | 6 |
| Create Circle | 5 |
| Contribute | 4 |
| Reclaim Contribution | 1 |
| Claim Pot | 5 |
| Complete Circle Lifecycle | 6 |
| **Total** | **48** |

All ten program instructions are exercised by the devnet test suite.

Successful expired-round reclamation is verified locally using LiteSVM. The devnet suite verifies rejection of premature reclamation and completed-circle reclamation.

![Devnet Integration Test Results](docs/screenshots/devnet-tests.png)

### Trident Fuzz Testing

Trident fuzz testing infrastructure has been initialized and compiles successfully.

The current fuzzing implementation includes initial handle uniqueness and handle validation flows.

Runtime execution remains blocked by a local program-loading issue. Consequently, complete fuzz testing and invariant verification through Trident remain outstanding.

No successful Trident fuzzing result is claimed.

## 16. Development Setup

### Prerequisites

- Rust and Cargo
- Solana CLI with SBF build tooling
- Anchor CLI 0.31.1
- Node.js
- Yarn Classic
- A funded Solana devnet wallet for integration testing

### Installation

Clone the repository and install dependencies.

```bash
git clone <repository-url>
cd clink
yarn install
```

### Build the Program

```bash
anchor build
```

The compiled program and generated client interfaces are available under:

```
target/deploy/clink.so
target/idl/clink.json
target/types/clink.ts
```

### TypeScript Validation

```bash
yarn typecheck
```

### Run Local Tests

```bash
yarn test
```

The current local initialization tests require a test keypair matching the program's configured deployer authority.

Never publish or commit the deployer's private key.

### Build and Run Local Tests

```bash
yarn test:build
```

### Run Devnet Integration Tests

```bash
export ANCHOR_PROVIDER_URL="https://api.devnet.solana.com"

export ANCHOR_WALLET="$HOME/.config/solana/dev-wallet.json"

yarn test:devnet
```

The current devnet suite requires the authorized deployer wallet and control of the configured mock mint's mint authority.

The test suite reuses the existing configuration when available and generates fresh test wallets for each execution.

### Verify Deployment

```bash
solana program show \
  8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ \
  --url devnet
```

### Run Experimental Trident Tests

```bash
cd trident-tests

TRIDENT_LOG=1 trident fuzz run fuzz_0
```

Trident runtime compatibility remains an outstanding development task.

## 17. Specification and Implementation Decisions

During implementation, several design decisions were introduced or refined to strengthen the original specification.

| Decision | Implementation |
|---|---|
| Circle membership capacity | Increased from 5 to 10 members |
| Request identifier reuse | Prevented through a persistent RequestCounter PDA |
| Request cancellation | Closes the request account and returns rent |
| Minimum round duration | 30 days |
| Maximum round duration | 365 days |
| Deadline boundary | Contribution allowed before deadline; reclaim eligible at or after deadline |
| Vault initialization | Conditional initialization of the canonical ATA |
| Final round handling | Circle marked completed without advancing beyond the member list |
| Vault accounting | Allows unsolicited deposits without increasing authorized payouts |
| Token validation | Enforced across payments, requests and circles |
| Reclaim destination | Canonical member ATA, created if necessary |

These decisions address account lifecycle management, arithmetic safety, authorization and protocol consistency.

## 18. Known Limitations

Clink is a proof-of-concept protocol and is not production-ready.

### Member Default Risk

A member who receives an early payout may refuse to contribute during subsequent rounds.

The current protocol does not enforce collateral, penalties or credit guarantees. Savings circles are therefore intended for members who trust one another.

### Expired Circle Recovery

An incomplete expired round allows paid members to reclaim their contributions.

However, the current program does not support restarting, cancelling or replacing members within an expired circle.

### Unavailable Recipient

If a fully funded round's designated recipient loses access to their wallet or cannot sign, the current program may be unable to distribute the pot.

A permissionless payout or alternative recovery mechanism is reserved for future development.

### Unsolicited Vault Deposits

Third parties can transfer tokens directly to a circle vault.

These deposits are excluded from authorized payout calculations, and the current program does not provide a surplus recovery instruction.

### Single Token Support

The program supports one configured SPL token mint.

Token-2022, multiple currencies and token conversion are outside the current scope.

### Handle Impersonation

Handles are unique but are not verified identities.

The protocol does not provide identity verification or protection against misleading handle names.

### Mint Authority and Freeze Risk

The devnet implementation uses a mock stablecoin for testing.

A production deployment would require careful evaluation of mint authority, freeze authority and issuer-related risks.

### Upgrade Authority

The program is deployed using Solana's upgradeable loader. The upgrade authority remains active.

The current deployment should not be treated as immutable or independently audited.

### Fuzz Testing

Full Trident fuzz coverage is outstanding due to the local runtime issue.

### Frontend

The user-facing application has not yet been implemented. Current interactions are performed through program clients and automated tests.

## 19. Future Development

Planned improvements include:

- Complete Trident fuzz testing and invariant coverage
- Next.js frontend application
- Solana wallet integration
- Handle-based payment interface
- Payment request management dashboard
- Savings circle creation and contribution dashboard
- Permissionless payout and recipient recovery mechanisms
- Member default mitigation
- Circle cancellation and restart mechanisms
- Independent smart contract security audit
- Production deployment preparation

## 20. Conclusion

Clink demonstrates how Solana smart contracts can support simplified peer-to-peer payments and transparent rotating savings systems.

By combining deterministic account architecture, SPL token transfers, signer authorization and program-controlled savings vaults, Clink provides a foundation for accessible decentralized financial coordination.

The successful devnet deployment and 48 passing on-chain integration tests demonstrate the operation of its core payment, request and savings circle workflows.

Further security testing, recovery mechanisms and frontend development are required before production use.

---

Built for the Turbin3 Solana Builders Cohort — Q4 2026.

**Clink — Simplifying payments. Enabling collective savings.**