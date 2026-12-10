import { expect } from "chai";

import {
  Keypair,
  PublicKey,
  SystemProgram,
} from "@solana/web3.js";

import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

import {
  setupTestEnvironment,
  TestEnvironment,
  fetchCircle,
} from "./helpers/setup";

import {
  initializeConfig,
  createCircle,
  contribute,
  claimPot,
  fundRound,
  reclaimContribution,
} from "./helpers/instructions";

import {
  sendTransaction,
  assertSuccess,
  assertFailure,
} from "./helpers/transaction";

import {
  getCirclePda,
  getCircleVault,
} from "./helpers/pda";

import {
  getTokenBalance,
  createMockMint,
  createTokenAccount,
  mintTokens,
} from "./helpers/token";

import {
  setTimestamp,
} from "./helpers/clock";

import {
  USDC_UNIT,
  MIN_ROUND_LENGTH,
  SECONDS_PER_DAY,
} from "./helpers/constants";

describe("IX-10: Reclaim Contribution", () => {
  let env: TestEnvironment;

  let circlePda: PublicKey;
  let circleVault: PublicKey;

  let members: Keypair[];

  const CIRCLE_ID = 0n;

  const CONTRIBUTION = 100n * USDC_UNIT;

  const ROUND_LENGTH = MIN_ROUND_LENGTH;

  const POT_AMOUNT = CONTRIBUTION * 3n;

  beforeEach(async () => {
    env = setupTestEnvironment();

    await initializeConfig(env);

    members = [
      env.alice,
      env.bob,
      env.charlie,
    ];

    assertSuccess(
      await createCircle(
        env,
        env.alice,
        CIRCLE_ID,
        CONTRIBUTION,
        ROUND_LENGTH,
        members.map(
          (member) => member.publicKey
        )
      )
    );

    [circlePda] = getCirclePda(
      env.alice.publicKey,
      CIRCLE_ID
    );

    circleVault = getCircleVault(
      circlePda,
      env.mint
    );
  });

  function readCircle() {
    return fetchCircle(
      env,
      env.alice.publicKey,
      CIRCLE_ID
    );
  }

  function vaultBalance(): bigint {
    return getTokenBalance(
      env.svm,
      circleVault
    );
  }

  function getDeadline(): bigint {
    return BigInt(
      readCircle().roundEndsAt.toString()
    );
  }

  function expireRound() {
    setTimestamp(
      env.svm,
      getDeadline()
    );
  }

  async function partiallyFundRound() {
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
  }

  async function prepareExpiredRound() {
    await partiallyFundRound();

    expireRound();
  }

  async function reclaimAs(
    member: Keypair
  ) {
    return assertSuccess(
      await reclaimContribution(
        env,
        member,
        env.alice.publicKey,
        CIRCLE_ID
      )
    );
  }

  async function completeCircle() {
    for (const recipient of members) {
      env.svm.expireBlockhash();

      await fundRound(
        env,
        env.alice.publicKey,
        CIRCLE_ID,
        members
      );

      assertSuccess(
        await claimPot(
          env,
          recipient,
          env.alice.publicKey,
          CIRCLE_ID
        )
      );
    }
  }

  // ==========================================
  // SUCCESSFUL REFUNDS
  // ==========================================

  // TC-10.01
  it("allows a paid member to reclaim after an incomplete round expires", async () => {
    await prepareExpiredRound();

    await reclaimAs(env.alice);

    expect(vaultBalance()).to.equal(
      CONTRIBUTION
    );
  });

  // TC-10.02
  it("returns the exact original contribution to the member", async () => {
    await prepareExpiredRound();

    const before = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    await reclaimAs(env.alice);

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(
      before + CONTRIBUTION
    );
  });

  // TC-10.03
  it("deducts exactly one contribution from the vault", async () => {
    await prepareExpiredRound();

    const before = vaultBalance();

    await reclaimAs(env.alice);

    expect(vaultBalance()).to.equal(
      before - CONTRIBUTION
    );
  });

  // TC-10.04
  it("resets the refunded member's paid flag", async () => {
    await prepareExpiredRound();

    expect(readCircle().paid[0]).to.equal(
      true
    );

    await reclaimAs(env.alice);

    expect(readCircle().paid[0]).to.equal(
      false
    );
  });

  // TC-10.05
  it("preserves the contribution flags of other members", async () => {
    await prepareExpiredRound();

    await reclaimAs(env.alice);

    expect(
      readCircle().paid.slice(0, 3)
    ).to.deep.equal([
      false,
      true,
      false,
    ]);
  });

  // TC-10.06
  it("allows all paid members to independently reclaim their contributions", async () => {
    const aliceInitial = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const bobInitial = getTokenBalance(
      env.svm,
      env.bobAta
    );

    await prepareExpiredRound();

    await reclaimAs(env.alice);

    await reclaimAs(env.bob);

    expect(vaultBalance()).to.equal(0n);

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(aliceInitial);

    expect(
      getTokenBalance(
        env.svm,
        env.bobAta
      )
    ).to.equal(bobInitial);

    expect(
      readCircle().paid.every(
        (paid) => paid === false
      )
    ).to.equal(true);
  });

  // ==========================================
  // DEADLINE ENFORCEMENT
  // ==========================================

  // TC-10.07
  it("rejects refunds one second before the deadline", async () => {
    await partiallyFundRound();

    setTimestamp(
      env.svm,
      getDeadline() - 1n
    );

    const aliceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const result =
      await reclaimContribution(
        env,
        env.alice,
        env.alice.publicKey,
        CIRCLE_ID
      );

    assertFailure(result, "RoundNotEnded");

    expect(vaultBalance()).to.equal(
      CONTRIBUTION * 2n
    );

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(aliceBefore);

    expect(readCircle().paid[0]).to.equal(
      true
    );
  });

  // TC-10.08
  it("allows refunds exactly at the deadline", async () => {
    await partiallyFundRound();

    setTimestamp(
      env.svm,
      getDeadline()
    );

    await reclaimAs(env.alice);

    expect(readCircle().paid[0]).to.equal(
      false
    );
  });

  // TC-10.09
  it("allows refunds after the deadline", async () => {
    await partiallyFundRound();

    setTimestamp(
      env.svm,
      getDeadline() + SECONDS_PER_DAY
    );

    await reclaimAs(env.alice);

    expect(vaultBalance()).to.equal(
      CONTRIBUTION
    );
  });

  // ==========================================
  // AUTHORIZATION AND REFUND VALIDATION
  // ==========================================

  // TC-10.10
  it("rejects refunds requested by non-members", async () => {
    await prepareExpiredRound();

    const outsiderAta = createTokenAccount(
      env.svm,
      env.deployer,
      env.mint,
      env.outsider.publicKey
    );

    const result =
      await reclaimContribution(
        env,
        env.outsider,
        env.alice.publicKey,
        CIRCLE_ID
      );

    assertFailure(result, "NotAMember");

    expect(
      getTokenBalance(
        env.svm,
        outsiderAta
      )
    ).to.equal(0n);

    expect(vaultBalance()).to.equal(
      CONTRIBUTION * 2n
    );
  });

  // TC-10.11
  it("rejects refunds requested by members who never contributed", async () => {
    await prepareExpiredRound();

    const charlieBefore = getTokenBalance(
      env.svm,
      env.charlieAta
    );

    const result =
      await reclaimContribution(
        env,
        env.charlie,
        env.alice.publicKey,
        CIRCLE_ID
      );

    assertFailure(result, "NotPaid");

    expect(
      getTokenBalance(
        env.svm,
        env.charlieAta
      )
    ).to.equal(charlieBefore);

    expect(vaultBalance()).to.equal(
      CONTRIBUTION * 2n
    );
  });

  // TC-10.12
  it("prevents a member from reclaiming twice", async () => {
    await prepareExpiredRound();

    await reclaimAs(env.alice);

    const aliceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const vaultBefore = vaultBalance();

    env.svm.expireBlockhash();

    const result =
      await reclaimContribution(
        env,
        env.alice,
        env.alice.publicKey,
        CIRCLE_ID
      );

    assertFailure(result, "NotPaid");

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(aliceBefore);

    expect(vaultBalance()).to.equal(
      vaultBefore
    );
  });

  // TC-10.13
  it("rejects refunds from fully funded rounds even after expiration", async () => {
    await fundRound(
      env,
      env.alice.publicKey,
      CIRCLE_ID,
      members
    );

    expireRound();

    const aliceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const result =
      await reclaimContribution(
        env,
        env.alice,
        env.alice.publicKey,
        CIRCLE_ID
      );

    assertFailure(result, "RoundComplete");

    expect(vaultBalance()).to.equal(
      POT_AMOUNT
    );

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(aliceBefore);

    expect(
      readCircle().paid.slice(0, 3)
    ).to.deep.equal([
      true,
      true,
      true,
    ]);

    // A fully funded expired round
    // must remain claimable.
    assertSuccess(
      await claimPot(
        env,
        env.alice,
        env.alice.publicKey,
        CIRCLE_ID
      )
    );

    expect(vaultBalance()).to.equal(0n);

    expect(readCircle().round).to.equal(1);
  });

  // ==========================================
  // MINT AND ACCOUNT SECURITY
  // ==========================================

  // TC-10.14
  it("rejects refunds using an incorrect mint", async () => {
    await prepareExpiredRound();

    const wrongMint = createMockMint(
      env.svm,
      env.deployer
    );

    const wrongVault = createTokenAccount(
      env.svm,
      env.deployer,
      wrongMint,
      circlePda
    );

    const wrongMemberAta =
      createTokenAccount(
        env.svm,
        env.deployer,
        wrongMint,
        env.alice.publicKey
      );

    mintTokens(
      env.svm,
      env.deployer,
      wrongMint,
      wrongVault,
      CONTRIBUTION * 2n
    );

    const result =
      await reclaimContribution(
        env,
        env.alice,
        env.alice.publicKey,
        CIRCLE_ID,
        wrongMint
      );

    assertFailure(result, "WrongMint");

    expect(
      getTokenBalance(
        env.svm,
        wrongVault
      )
    ).to.equal(
      CONTRIBUTION * 2n
    );

    expect(
      getTokenBalance(
        env.svm,
        wrongMemberAta
      )
    ).to.equal(0n);

    expect(vaultBalance()).to.equal(
      CONTRIBUTION * 2n
    );

    expect(readCircle().paid[0]).to.equal(
      true
    );
  });

  // TC-10.15
  it("rejects redirecting refunds to another user's token account", async () => {
    await prepareExpiredRound();

    const charlieBefore = getTokenBalance(
      env.svm,
      env.charlieAta
    );

    const instruction = await env.program.methods
      .reclaimContribution()
      .accountsStrict({
        member: env.alice.publicKey,
        circle: circlePda,
        mint: env.mint,
        circleVault,

        // Unauthorized refund destination.
        memberAta: env.charlieAta,

        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram:
          ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();

    const result = sendTransaction(
      env.svm,
      env.alice,
      [instruction]
    );

    assertFailure(result);

    expect(
      getTokenBalance(
        env.svm,
        env.charlieAta
      )
    ).to.equal(charlieBefore);

    expect(vaultBalance()).to.equal(
      CONTRIBUTION * 2n
    );

    expect(readCircle().paid[0]).to.equal(
      true
    );
  });

  // TC-10.16
  it("rejects substituting another circle's vault during a refund", async () => {
    await partiallyFundRound();

    const otherCircleId = 1n;

    assertSuccess(
      await createCircle(
        env,
        env.alice,
        otherCircleId,
        CONTRIBUTION,
        ROUND_LENGTH,
        members.map(
          (member) => member.publicKey
        )
      )
    );

    assertSuccess(
      await contribute(
        env,
        env.alice,
        env.alice.publicKey,
        otherCircleId
      )
    );

    const [otherCirclePda] = getCirclePda(
      env.alice.publicKey,
      otherCircleId
    );

    const otherVault = getCircleVault(
      otherCirclePda,
      env.mint
    );

    expireRound();

    const aliceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const instruction = await env.program.methods
      .reclaimContribution()
      .accountsStrict({
        member: env.alice.publicKey,
        circle: circlePda,
        mint: env.mint,

        // Substitute a different funded vault.
        circleVault: otherVault,

        memberAta: env.aliceAta,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram:
          ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();

    const result = sendTransaction(
      env.svm,
      env.alice,
      [instruction]
    );

    assertFailure(result);

    expect(
      getTokenBalance(
        env.svm,
        otherVault
      )
    ).to.equal(CONTRIBUTION);

    expect(vaultBalance()).to.equal(
      CONTRIBUTION * 2n
    );

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(aliceBefore);

    expect(readCircle().paid[0]).to.equal(
      true
    );
  });

  // ==========================================
  // ACCOUNTING AND INVARIANTS
  // ==========================================

  // TC-10.17
  it("refunds only recorded contributions and preserves unsolicited donations", async () => {
    const donation = 50n * USDC_UNIT;

    mintTokens(
      env.svm,
      env.deployer,
      env.mint,
      circleVault,
      donation
    );

    await prepareExpiredRound();

    const aliceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    await reclaimAs(env.alice);

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(
      aliceBefore + CONTRIBUTION
    );

    await reclaimAs(env.bob);

    expect(vaultBalance()).to.equal(
      donation
    );

    expect(
      readCircle().paid.every(
        (paid) => paid === false
      )
    ).to.equal(true);
  });

  // TC-10.18
  it("preserves total token balances during refunds", async () => {
    await prepareExpiredRound();

    const accounts = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
      circleVault,
    ];

    function totalBalance(): bigint {
      return accounts.reduce(
        (total, ata) =>
          total + getTokenBalance(
            env.svm,
            ata
          ),
        0n
      );
    }

    const before = totalBalance();

    await reclaimAs(env.alice);

    expect(totalBalance()).to.equal(before);

    await reclaimAs(env.bob);

    expect(totalBalance()).to.equal(before);
  });

  // TC-10.19
  it("maintains the vault accounting invariant after each refund", async () => {
    const donation = 25n * USDC_UNIT;

    mintTokens(
      env.svm,
      env.deployer,
      env.mint,
      circleVault,
      donation
    );

    await prepareExpiredRound();

    for (const member of [
      env.alice,
      env.bob,
    ]) {
      await reclaimAs(member);

      const circle = readCircle();

      const paidCount = circle.paid
        .slice(0, circle.memberCount)
        .filter(Boolean)
        .length;

      const accountedBalance =
        BigInt(paidCount) * CONTRIBUTION;

      expect(
        vaultBalance() >= accountedBalance
      ).to.equal(true);

      expect(vaultBalance()).to.equal(
        accountedBalance + donation
      );
    }
  });

  // ==========================================
  // CIRCLE LIFECYCLE
  // ==========================================

  // TC-10.20
  it("does not restart or advance an expired round after refunds", async () => {
    await prepareExpiredRound();

    const deadlineBefore = getDeadline();

    await reclaimAs(env.alice);

    await reclaimAs(env.bob);

    const circle = readCircle();

    expect(circle.round).to.equal(0);

    expect(getDeadline()).to.equal(
      deadlineBefore
    );

    expect(circle.status).to.deep.equal({
      active: {},
    });

    env.svm.expireBlockhash();

    // Alice cannot contribute again because
    // the original deadline has expired.
    const contributionResult =
      await contribute(
        env,
        env.alice,
        env.alice.publicKey,
        CIRCLE_ID
      );

    assertFailure(
      contributionResult,
      "RoundEnded"
    );

    const claimResult = await claimPot(
      env,
      env.alice,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(
      claimResult,
      "RoundIncomplete"
    );

    expect(vaultBalance()).to.equal(0n);
  });

  // TC-10.21
  it("rejects refunds after circle completion", async () => {
    await completeCircle();

    expireRound();

    env.svm.expireBlockhash();

    const result =
      await reclaimContribution(
        env,
        env.charlie,
        env.alice.publicKey,
        CIRCLE_ID
      );

    assertFailure(result, "CircleCompleted");

    expect(vaultBalance()).to.equal(0n);

    expect(
      readCircle().status
    ).to.deep.equal({
      completed: {},
    });
  });

  // TC-10.22
  it("does not treat unsolicited donations as member contributions", async () => {
    await partiallyFundRound();

    // Alice and Bob have contributed 200 USDC.
    // Donate another 100 USDC directly.
    mintTokens(
      env.svm,
      env.deployer,
      env.mint,
      circleVault,
      CONTRIBUTION
    );

    // The vault now contains the full pot,
    // but Charlie has not contributed.
    expect(vaultBalance()).to.equal(
      POT_AMOUNT
    );

    expect(
      readCircle().paid.slice(0, 3)
    ).to.deep.equal([
      true,
      true,
      false,
    ]);

    expireRound();

    // The round must not become claimable
    // simply because the vault is funded.
    const claimResult = await claimPot(
      env,
      env.alice,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(
      claimResult,
      "RoundIncomplete"
    );

    // Both actual contributors remain
    // eligible for their refunds.
    await reclaimAs(env.alice);

    await reclaimAs(env.bob);

    expect(vaultBalance()).to.equal(
      CONTRIBUTION
    );

    expect(
      readCircle().paid.every(
        (paid) => paid === false
      )
    ).to.equal(true);
  });
});