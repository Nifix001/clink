import { expect } from "chai";

import { address } from "@solana/kit";

import {
  Keypair,
  PublicKey,
} from "@solana/web3.js";

import {
  setupTestEnvironment,
  TestEnvironment,
  fetchCircle,
  fetchRequest,
  fetchRequestCounter,
  createFundedWallet,
} from "./helpers/setup";

import {
  initializeConfig,
  registerHandle,
  payByHandle,
  createRequest,
  payRequest,
  cancelRequest,
  createCircle,
  contribute,
  claimPot,
  reclaimContribution,
  fundRound,
} from "./helpers/instructions";

import {
  assertSuccess,
  assertFailure,
} from "./helpers/transaction";

import {
  getCirclePda,
  getCircleVault,
  getRequestPda,
} from "./helpers/pda";

import {
  createTokenAccount,
  mintTokens,
  getTokenBalance,
} from "./helpers/token";

import {
  setTimestamp,
  getTimestamp,
} from "./helpers/clock";

import {
  USDC_UNIT,
  MIN_ROUND_LENGTH,
  MAX_MEMBERS,
} from "./helpers/constants";

describe("Clink End-to-End Integration", () => {
  let env: TestEnvironment;

  const CIRCLE_ID = 0n;

  const CONTRIBUTION = 100n * USDC_UNIT;

  const ROUND_LENGTH = MIN_ROUND_LENGTH;

  beforeEach(async () => {
    env = setupTestEnvironment();

    await initializeConfig(env);
  });

  // ==========================================
  // REUSABLE INTEGRATION HELPERS
  // ==========================================

  function readCircle(
    circleId: bigint = CIRCLE_ID
  ) {
    return fetchCircle(
      env,
      env.alice.publicKey,
      circleId
    );
  }

  function getVault(
    circleId: bigint = CIRCLE_ID
  ): PublicKey {
    const [circlePda] = getCirclePda(
      env.alice.publicKey,
      circleId
    );

    return getCircleVault(
      circlePda,
      env.mint
    );
  }

  function vaultBalance(
    circleId: bigint = CIRCLE_ID
  ): bigint {
    return getTokenBalance(
      env.svm,
      getVault(circleId)
    );
  }

  function totalBalance(
    accounts: PublicKey[]
  ): bigint {
    return accounts.reduce(
      (total, account) =>
        total + getTokenBalance(
          env.svm,
          account
        ),
      0n
    );
  }

  async function openCircle(
    members: Keypair[],
    circleId: bigint = CIRCLE_ID
  ) {
    assertSuccess(
      await createCircle(
        env,
        env.alice,
        circleId,
        CONTRIBUTION,
        ROUND_LENGTH,
        members.map(
          (member) => member.publicKey
        )
      )
    );
  }

  async function fund(
    members: Keypair[],
    circleId: bigint = CIRCLE_ID
  ) {
    await fundRound(
      env,
      env.alice.publicKey,
      circleId,
      members
    );
  }

  async function claim(
    member: Keypair,
    circleId: bigint = CIRCLE_ID
  ) {
    assertSuccess(
      await claimPot(
        env,
        member,
        env.alice.publicKey,
        circleId
      )
    );
  }

  async function reclaim(
    member: Keypair,
    circleId: bigint = CIRCLE_ID
  ) {
    assertSuccess(
      await reclaimContribution(
        env,
        member,
        env.alice.publicKey,
        circleId
      )
    );
  }

  function assertVaultInvariant(
    circleId: bigint = CIRCLE_ID
  ) {
    const circle = readCircle(circleId);

    const paidCount = circle.paid
      .slice(0, circle.memberCount)
      .filter(Boolean)
      .length;

    const accountedBalance =
      BigInt(paidCount) *
      BigInt(circle.contribution.toString());

    expect(
      vaultBalance(circleId) >=
        accountedBalance
    ).to.equal(true);
  }

  async function completeLifecycle(
    members: Keypair[],
    circleId: bigint = CIRCLE_ID
  ) {
    for (let round = 0;
      round < members.length;
      round++
    ) {
      env.svm.expireBlockhash();

      const before = readCircle(circleId);

      expect(before.round).to.equal(round);

      expect(before.status).to.deep.equal({
        active: {},
      });

      expect(
        before.members[round].equals(
          members[round].publicKey
        )
      ).to.equal(true);

      await fund(members, circleId);

      assertVaultInvariant(circleId);

      expect(
        readCircle(circleId)
          .paid
          .slice(0, members.length)
          .every(Boolean)
      ).to.equal(true);

      await claim(
        members[round],
        circleId
      );

      assertVaultInvariant(circleId);

      expect(
        readCircle(circleId)
          .paid
          .every((paid) => !paid)
      ).to.equal(true);
    }

    const completed = readCircle(circleId);

    expect(completed.status).to.deep.equal({
      completed: {},
    });

    expect(completed.round).to.equal(
      members.length - 1
    );
  }

  // ==========================================
  // INT-01: TWO-MEMBER CIRCLE
  // ==========================================

  it("INT-01: completes a two-member circle", async () => {
    const members = [
      env.alice,
      env.bob,
    ];

    const accounts = [
      env.aliceAta,
      env.bobAta,
    ];

    const initialBalances = accounts.map(
      (ata) => getTokenBalance(
        env.svm,
        ata
      )
    );

    await openCircle(members);

    await completeLifecycle(members);

    expect(vaultBalance()).to.equal(0n);

    expect(
      accounts.map(
        (ata) => getTokenBalance(
          env.svm,
          ata
        )
      )
    ).to.deep.equal(initialBalances);
  });

  // ==========================================
  // INT-02: THREE-MEMBER CIRCLE
  // ==========================================

  it("INT-02: completes a three-member circle", async () => {
    const members = [
      env.alice,
      env.bob,
      env.charlie,
    ];

    const accounts = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
    ];

    const initialBalances = accounts.map(
      (ata) => getTokenBalance(
        env.svm,
        ata
      )
    );

    await openCircle(members);

    await completeLifecycle(members);

    expect(vaultBalance()).to.equal(0n);

    expect(
      accounts.map(
        (ata) => getTokenBalance(
          env.svm,
          ata
        )
      )
    ).to.deep.equal(initialBalances);
  });

  // ==========================================
  // INT-03: MAXIMUM TEN-MEMBER CIRCLE
  // ==========================================

  it("INT-03: completes all ten rounds of a maximum-size circle", async () => {
    const members: Keypair[] = [
      env.alice,
      env.bob,
      env.charlie,
    ];

    const tokenAccounts: PublicKey[] = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
    ];

    while (members.length < MAX_MEMBERS) {
      const member = createFundedWallet(
        env.svm
      );

      const ata = createTokenAccount(
        env.svm,
        env.deployer,
        env.mint,
        member.publicKey
      );

      mintTokens(
        env.svm,
        env.deployer,
        env.mint,
        ata,
        1_000n * USDC_UNIT
      );

      members.push(member);

      tokenAccounts.push(ata);
    }

    expect(members.length).to.equal(10);

    const initialBalances =
      tokenAccounts.map(
        (ata) => getTokenBalance(
          env.svm,
          ata
        )
      );

    await openCircle(members);

    await completeLifecycle(members);

    const circle = readCircle();

    expect(circle.memberCount).to.equal(
      MAX_MEMBERS
    );

    expect(circle.round).to.equal(9);

    expect(circle.status).to.deep.equal({
      completed: {},
    });

    expect(vaultBalance()).to.equal(0n);

    const finalBalances =
      tokenAccounts.map(
        (ata) => getTokenBalance(
          env.svm,
          ata
        )
      );

    expect(finalBalances).to.deep.equal(
      initialBalances
    );
  });

  // ==========================================
  // INT-04: EXACTLY ONE PAYOUT PER MEMBER
  // ==========================================

  it("INT-04: pays each member exactly one pot in the correct order", async () => {
    const members = [
      env.alice,
      env.bob,
      env.charlie,
    ];

    const accounts = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
    ];

    const payoutCounts = [0, 0, 0];

    const pot = CONTRIBUTION * 3n;

    await openCircle(members);

    for (let round = 0;
      round < members.length;
      round++
    ) {
      env.svm.expireBlockhash();

      await fund(members);

      const balancesBefore = accounts.map(
        (ata) => getTokenBalance(
          env.svm,
          ata
        )
      );

      await claim(members[round]);

      const balancesAfter = accounts.map(
        (ata) => getTokenBalance(
          env.svm,
          ata
        )
      );

      for (let i = 0;
        i < members.length;
        i++
      ) {
        const difference =
          balancesAfter[i] -
          balancesBefore[i];

        if (i === round) {
          expect(difference).to.equal(pot);

          payoutCounts[i]++;
        } else {
          expect(difference).to.equal(0n);
        }
      }
    }

    expect(payoutCounts).to.deep.equal([
      1,
      1,
      1,
    ]);

    expect(
      readCircle().status
    ).to.deep.equal({
      completed: {},
    });
  });

  // ==========================================
  // INT-05: TOKEN CONSERVATION
  // ==========================================

  it("INT-05: conserves tokens after every contribution and payout", async () => {
    const members = [
      env.alice,
      env.bob,
      env.charlie,
    ];

    await openCircle(members);

    const accounts = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
      getVault(),
    ];

    const initialTotal =
      totalBalance(accounts);

    for (const recipient of members) {
      env.svm.expireBlockhash();

      for (const member of members) {
        assertSuccess(
          await contribute(
            env,
            member,
            env.alice.publicKey,
            CIRCLE_ID
          )
        );

        expect(
          totalBalance(accounts)
        ).to.equal(initialTotal);

        assertVaultInvariant();
      }

      await claim(recipient);

      expect(
        totalBalance(accounts)
      ).to.equal(initialTotal);

      assertVaultInvariant();
    }

    expect(vaultBalance()).to.equal(0n);
  });

  // ==========================================
  // INT-06: FAILURE IN A LATER ROUND
  // ==========================================

  it("INT-06: refunds an expired second round without reversing the first payout", async () => {
    const members = [
      env.alice,
      env.bob,
      env.charlie,
    ];

    await openCircle(members);

    // Round 1 succeeds.
    await fund(members);

    await claim(env.alice);

    expect(readCircle().round).to.equal(1);

    const accounts = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
    ];

    const balancesAfterRoundOne =
      accounts.map(
        (ata) => getTokenBalance(
          env.svm,
          ata
        )
      );

    // Round 2 begins.
    env.svm.expireBlockhash();

    // Charlie fails to contribute.
    for (const member of [
      env.alice,
      env.bob,
    ]) {
      assertSuccess(
        await contribute(
          env,
          member,
          env.alice.publicKey,
          CIRCLE_ID
        )
      );
    }

    const deadline = BigInt(
      readCircle().roundEndsAt.toString()
    );

    setTimestamp(
      env.svm,
      deadline
    );

    // Bob cannot claim an incomplete pot.
    assertFailure(
      await claimPot(
        env,
        env.bob,
        env.alice.publicKey,
        CIRCLE_ID
      ),
      "RoundIncomplete"
    );

    await reclaim(env.alice);

    assertVaultInvariant();

    await reclaim(env.bob);

    assertVaultInvariant();

    expect(vaultBalance()).to.equal(0n);

    expect(readCircle().round).to.equal(1);

    expect(
      accounts.map(
        (ata) => getTokenBalance(
          env.svm,
          ata
        )
      )
    ).to.deep.equal(
      balancesAfterRoundOne
    );

    // The previous successful payout
    // must remain unaffected.
    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(1_200n * USDC_UNIT);
  });

  // ==========================================
  // INT-07: UNSOLICITED DONATIONS
  // ==========================================

  it("INT-07: preserves unsolicited donations throughout the complete lifecycle", async () => {
    const members = [
      env.alice,
      env.bob,
      env.charlie,
    ];

    await openCircle(members);

    const donation = 75n * USDC_UNIT;

    mintTokens(
      env.svm,
      env.deployer,
      env.mint,
      getVault(),
      donation
    );

    const accounts = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
    ];

    const initialBalances = accounts.map(
      (ata) => getTokenBalance(
        env.svm,
        ata
      )
    );

    for (const recipient of members) {
      env.svm.expireBlockhash();

      await fund(members);

      expect(vaultBalance()).to.equal(
        CONTRIBUTION * 3n + donation
      );

      await claim(recipient);

      expect(vaultBalance()).to.equal(
        donation
      );

      assertVaultInvariant();
    }

    expect(
      readCircle().status
    ).to.deep.equal({
      completed: {},
    });

    expect(
      accounts.map(
        (ata) => getTokenBalance(
          env.svm,
          ata
        )
      )
    ).to.deep.equal(initialBalances);
  });

  // ==========================================
  // INT-08: MULTIPLE CIRCLE ISOLATION
  // ==========================================

  it("INT-08: keeps multiple circles and their vaults independent", async () => {
    const firstMembers = [
      env.alice,
      env.bob,
    ];

    const secondMembers = [
      env.bob,
      env.charlie,
    ];

    await openCircle(firstMembers, 0n);

    await openCircle(secondMembers, 1n);

    expect(
      getVault(0n).equals(getVault(1n))
    ).to.equal(false);

    await fund(firstMembers, 0n);

    await fund(secondMembers, 1n);

    const secondVaultBefore =
      vaultBalance(1n);

    const secondCircleBefore =
      readCircle(1n);

    // Claim from the first circle.
    await claim(env.alice, 0n);

    expect(vaultBalance(0n)).to.equal(0n);

    expect(vaultBalance(1n)).to.equal(
      secondVaultBefore
    );

    expect(
      readCircle(1n).paid
    ).to.deep.equal(
      secondCircleBefore.paid
    );

    expect(readCircle(0n).round).to.equal(1);

    expect(readCircle(1n).round).to.equal(0);

    // Bob is the first recipient
    // in the second circle.
    await claim(env.bob, 1n);

    expect(vaultBalance(1n)).to.equal(0n);

    expect(readCircle(1n).round).to.equal(1);

    assertVaultInvariant(0n);

    assertVaultInvariant(1n);
  });

  // ==========================================
  // INT-09: COMPLETED CIRCLE PROTECTION
  // ==========================================

  it("INT-09: rejects all financial operations after circle completion", async () => {
    const members = [
      env.alice,
      env.bob,
    ];

    await openCircle(members);

    await completeLifecycle(members);

    env.svm.expireBlockhash();

    const aliceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    assertFailure(
      await contribute(
        env,
        env.alice,
        env.alice.publicKey,
        CIRCLE_ID
      ),
      "CircleCompleted"
    );

    assertFailure(
      await claimPot(
        env,
        env.bob,
        env.alice.publicKey,
        CIRCLE_ID
      ),
      "CircleCompleted"
    );

    assertFailure(
      await reclaimContribution(
        env,
        env.alice,
        env.alice.publicKey,
        CIRCLE_ID
      ),
      "CircleCompleted"
    );

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(aliceBefore);

    expect(vaultBalance()).to.equal(0n);

    expect(
      readCircle().status
    ).to.deep.equal({
      completed: {},
    });
  });

  // ==========================================
  // INT-10: PAYMENT AND REQUEST INTEGRATION
  // ==========================================

  it("INT-10: combines direct payments and payment requests", async () => {
    assertSuccess(
      await registerHandle(
        env,
        env.alice,
        "alice"
      )
    );

    assertSuccess(
      await registerHandle(
        env,
        env.bob,
        "bob"
      )
    );

    const accounts = [
      env.aliceAta,
      env.bobAta,
    ];

    const initialTotal =
      totalBalance(accounts);

    // Alice sends Bob 150 USDC.
    assertSuccess(
      await payByHandle(
        env,
        env.alice,
        env.bob.publicKey,
        "bob",
        150n * USDC_UNIT
      )
    );

    // Alice requests 50 USDC from Bob.
    assertSuccess(
      await createRequest(
        env,
        env.alice,
        env.bob.publicKey,
        0n,
        50n * USDC_UNIT
      )
    );

    assertSuccess(
      await payRequest(
        env,
        env.bob,
        env.alice.publicKey,
        0n
      )
    );

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(900n * USDC_UNIT);

    expect(
      getTokenBalance(
        env.svm,
        env.bobAta
      )
    ).to.equal(1_100n * USDC_UNIT);

    expect(
      totalBalance(accounts)
    ).to.equal(initialTotal);

    expect(
      fetchRequest(
        env,
        env.alice.publicKey,
        0n
      ).status
    ).to.deep.equal({
      paid: {},
    });
  });

  // ==========================================
  // INT-11: CANCELLATION AND NEW REQUEST
  // ==========================================

  it("INT-11: cancels an old request and successfully pays the next request", async () => {
    assertSuccess(
      await createRequest(
        env,
        env.alice,
        env.bob.publicKey,
        0n,
        100n * USDC_UNIT
      )
    );

    assertSuccess(
      await cancelRequest(
        env,
        env.alice,
        0n
      )
    );

    const [cancelledPda] =
      getRequestPda(
        env.alice.publicKey,
        0n
      );

    expect(
      env.svm.getAccount(
        address(cancelledPda.toBase58())
      ).exists
    ).to.equal(false);

    assertSuccess(
      await createRequest(
        env,
        env.alice,
        env.bob.publicKey,
        1n,
        200n * USDC_UNIT
      )
    );

    assertSuccess(
      await payRequest(
        env,
        env.bob,
        env.alice.publicKey,
        1n
      )
    );

    expect(
      fetchRequestCounter(
        env,
        env.alice.publicKey
      ).nextRequestId.toString()
    ).to.equal("2");

    expect(
      fetchRequest(
        env,
        env.alice.publicKey,
        1n
      ).status
    ).to.deep.equal({
      paid: {},
    });

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(1_200n * USDC_UNIT);

    expect(
      getTokenBalance(
        env.svm,
        env.bobAta
      )
    ).to.equal(800n * USDC_UNIT);
  });

  // ==========================================
  // INT-12: COMPLETE APPLICATION WORKFLOW
  // ==========================================

  it("INT-12: executes the complete Clink application workflow", async () => {
    const members = [
      env.alice,
      env.bob,
      env.charlie,
    ];

    const handles = [
      "alice",
      "bob",
      "charlie",
    ];

    const accounts = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
    ];

    const initialTotal =
      totalBalance(accounts);

    // 1. Register user handles.
    for (let i = 0;
      i < members.length;
      i++
    ) {
      assertSuccess(
        await registerHandle(
          env,
          members[i],
          handles[i]
        )
      );
    }

    // 2. Alice sends Bob 100 USDC.
    assertSuccess(
      await payByHandle(
        env,
        env.alice,
        env.bob.publicKey,
        "bob",
        100n * USDC_UNIT
      )
    );

    // 3. Bob requests 50 USDC
    // from Charlie.
    assertSuccess(
      await createRequest(
        env,
        env.bob,
        env.charlie.publicKey,
        0n,
        50n * USDC_UNIT
      )
    );

    // 4. Charlie pays Bob.
    assertSuccess(
      await payRequest(
        env,
        env.charlie,
        env.bob.publicKey,
        0n
      )
    );

    // 5. Alice creates and cancels
    // another request.
    assertSuccess(
      await createRequest(
        env,
        env.alice,
        env.charlie.publicKey,
        0n,
        25n * USDC_UNIT
      )
    );

    assertSuccess(
      await cancelRequest(
        env,
        env.alice,
        0n
      )
    );

    const balancesBeforeCircle =
      accounts.map(
        (ata) => getTokenBalance(
          env.svm,
          ata
        )
      );

    // 6. Create and complete a circle.
    await openCircle(members);

    await completeLifecycle(members);

    expect(
      accounts.map(
        (ata) => getTokenBalance(
          env.svm,
          ata
        )
      )
    ).to.deep.equal(
      balancesBeforeCircle
    );

    expect(vaultBalance()).to.equal(0n);

    // 7. Create another circle that fails.
    const failedCircleId = 1n;

    await openCircle(
      members,
      failedCircleId
    );

    assertSuccess(
      await contribute(
        env,
        env.alice,
        env.alice.publicKey,
        failedCircleId
      )
    );

    const deadline = BigInt(
      readCircle(
        failedCircleId
      ).roundEndsAt.toString()
    );

    setTimestamp(
      env.svm,
      deadline
    );

    // 8. Refund Alice's contribution.
    await reclaim(
      env.alice,
      failedCircleId
    );

    expect(
      vaultBalance(failedCircleId)
    ).to.equal(0n);

    // 9. Verify final balances.
    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(900n * USDC_UNIT);

    expect(
      getTokenBalance(
        env.svm,
        env.bobAta
      )
    ).to.equal(1_150n * USDC_UNIT);

    expect(
      getTokenBalance(
        env.svm,
        env.charlieAta
      )
    ).to.equal(950n * USDC_UNIT);

    // 10. Verify token conservation.
    expect(
      totalBalance([
        ...accounts,
        getVault(CIRCLE_ID),
        getVault(failedCircleId),
      ])
    ).to.equal(initialTotal);

    assertVaultInvariant(CIRCLE_ID);

    assertVaultInvariant(failedCircleId);
  });
});