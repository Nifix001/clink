import { expect } from "chai";

import { address } from "@solana/kit";

import {
  Keypair,
  PublicKey,
} from "@solana/web3.js";

import {
  AccountLayout,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

import {
  setupTestEnvironment,
  TestEnvironment,
  fetchCircle,
} from "./helpers/setup";

import {
  initializeConfig,
  createCircle,
} from "./helpers/instructions";

import {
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
  PROGRAM_ID,
  USDC_UNIT,
  MIN_MEMBERS,
  MAX_MEMBERS,
  MIN_ROUND_LENGTH,
  MAX_ROUND_LENGTH,
} from "./helpers/constants";

describe("IX-07: Create Circle", () => {
  let env: TestEnvironment;

  let members: PublicKey[];

  const CIRCLE_ID = 0n;

  const CONTRIBUTION = 100n * USDC_UNIT;

  const ROUND_LENGTH = MIN_ROUND_LENGTH;

  beforeEach(async () => {
    env = setupTestEnvironment();

    await initializeConfig(env);

    members = [
      env.alice.publicKey,
      env.bob.publicKey,
      env.charlie.publicKey,
    ];
  });

  async function createDefaultCircle() {
    assertSuccess(
      await createCircle(
        env,
        env.alice,
        CIRCLE_ID,
        CONTRIBUTION,
        ROUND_LENGTH,
        members
      )
    );
  }

  function readCircle() {
    return fetchCircle(
      env,
      env.alice.publicKey,
      CIRCLE_ID
    );
  }

  function generateMembers(
    count: number
  ): PublicKey[] {
    return Array.from(
      { length: count },
      () => Keypair.generate().publicKey
    );
  }

  // ==========================================
  // INITIALIZATION AND ACCOUNT STATE
  // ==========================================

  // TC-07.01
  it("successfully creates a savings circle", async () => {
    await createDefaultCircle();

    const [circlePda] = getCirclePda(
      env.alice.publicKey,
      CIRCLE_ID
    );

    const account = env.svm.getAccount(
      address(circlePda.toBase58())
    );

    expect(account.exists).to.equal(true);

    if (!account.exists) {
      throw new Error("Circle was not created");
    }

    expect(account.programAddress).to.equal(
      PROGRAM_ID.toBase58()
    );
  });

  // TC-07.02
  it("stores the correct organiser and circle ID", async () => {
    await createDefaultCircle();

    const circle = readCircle();

    expect(
      circle.organiser.equals(env.alice.publicKey)
    ).to.equal(true);

    expect(
      circle.circleId.toString()
    ).to.equal(CIRCLE_ID.toString());
  });

  // TC-07.03
  it("stores the configured mint and contribution", async () => {
    await createDefaultCircle();

    const circle = readCircle();

    expect(
      circle.mint.equals(env.mint)
    ).to.equal(true);

    expect(
      circle.contribution.toString()
    ).to.equal(CONTRIBUTION.toString());
  });

  // TC-07.04
  it("preserves the supplied member order", async () => {
    await createDefaultCircle();

    const circle = readCircle();

    expect(circle.memberCount).to.equal(3);

    expect(
      circle.members
        .slice(0, circle.memberCount)
        .map((member) => member.toBase58())
    ).to.deep.equal(
      members.map((member) => member.toBase58())
    );

    expect(circle.members.length).to.equal(
      MAX_MEMBERS
    );
  });

  // TC-07.05
  it("initializes all contribution flags as unpaid", async () => {
    await createDefaultCircle();

    const circle = readCircle();

    expect(circle.paid).to.deep.equal(
      Array(MAX_MEMBERS).fill(false)
    );
  });

  // TC-07.06
  it("starts at round zero with active status", async () => {
    await createDefaultCircle();

    const circle = readCircle();

    expect(circle.round).to.equal(0);

    expect(circle.status).to.deep.equal({
      active: {},
    });

    expect(
      circle.members[circle.round].equals(
        env.alice.publicKey
      )
    ).to.equal(true);
  });

  // TC-07.07
  it("stores the correct circle PDA bump", async () => {
    await createDefaultCircle();

    const [, expectedBump] = getCirclePda(
      env.alice.publicKey,
      CIRCLE_ID
    );

    expect(readCircle().bump).to.equal(
      expectedBump
    );
  });

  // TC-07.08
  it("sets the correct first round deadline", async () => {
    const clockBefore = env.svm.getClock();

    const timestampBefore =
      clockBefore.unixTimestamp;

    await createDefaultCircle();

    const circle = readCircle();

    const expectedDeadline =
      timestampBefore + ROUND_LENGTH;

    expect(
      circle.roundLength.toString()
    ).to.equal(ROUND_LENGTH.toString());

    expect(
      circle.roundEndsAt.toString()
    ).to.equal(expectedDeadline.toString());
  });

  // ==========================================
  // VAULT INITIALIZATION
  // ==========================================

  // TC-07.09
  it("creates the canonical circle vault", async () => {
    await createDefaultCircle();

    const [circlePda] = getCirclePda(
      env.alice.publicKey,
      CIRCLE_ID
    );

    const vault = getCircleVault(
      circlePda,
      env.mint
    );

    const account = env.svm.getAccount(
      address(vault.toBase58())
    );

    if (!account.exists) {
      throw new Error("Circle vault is missing");
    }

    expect(account.programAddress).to.equal(
      TOKEN_PROGRAM_ID.toBase58()
    );

    const decoded = AccountLayout.decode(
      Buffer.from(account.data)
    );

    // Token authority must be the circle PDA.
    expect(
      decoded.owner.equals(circlePda)
    ).to.equal(true);

    expect(
      decoded.mint.equals(env.mint)
    ).to.equal(true);

    expect(decoded.amount).to.equal(0n);
  });

  // TC-07.10
  it("does not transfer member tokens during creation", async () => {
    const accounts = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
    ];

    const balancesBefore = accounts.map(
      (ata) => getTokenBalance(env.svm, ata)
    );

    await createDefaultCircle();

    const balancesAfter = accounts.map(
      (ata) => getTokenBalance(env.svm, ata)
    );

    expect(balancesAfter).to.deep.equal(
      balancesBefore
    );
  });

  // TC-07.11
  it("accepts a pre-existing canonical vault", async () => {
    const [circlePda] = getCirclePda(
      env.alice.publicKey,
      CIRCLE_ID
    );

    const existingVault = createTokenAccount(
      env.svm,
      env.deployer,
      env.mint,
      circlePda
    );

    expect(
      existingVault.equals(
        getCircleVault(circlePda, env.mint)
      )
    ).to.equal(true);

    await createDefaultCircle();

    expect(
      getTokenBalance(env.svm, existingVault)
    ).to.equal(0n);
  });

  // TC-07.12
  it("preserves unsolicited tokens in a pre-existing vault", async () => {
    const [circlePda] = getCirclePda(
      env.alice.publicKey,
      CIRCLE_ID
    );

    const vault = createTokenAccount(
      env.svm,
      env.deployer,
      env.mint,
      circlePda
    );

    const donation = 5n * USDC_UNIT;

    mintTokens(
      env.svm,
      env.deployer,
      env.mint,
      vault,
      donation
    );

    await createDefaultCircle();

    expect(
      getTokenBalance(env.svm, vault)
    ).to.equal(donation);

    expect(
      readCircle().paid.every(
        (paid) => paid === false
      )
    ).to.equal(true);
  });

  // ==========================================
  // MEMBERSHIP VALIDATION
  // ==========================================

  // TC-07.13
  it("accepts the minimum number of members", async () => {
    const minimumMembers =
      generateMembers(MIN_MEMBERS);

    assertSuccess(
      await createCircle(
        env,
        env.alice,
        CIRCLE_ID,
        CONTRIBUTION,
        ROUND_LENGTH,
        minimumMembers
      )
    );

    expect(
      readCircle().memberCount
    ).to.equal(MIN_MEMBERS);
  });

  // TC-07.14
  it("accepts the maximum number of members", async () => {
    const maximumMembers =
      generateMembers(MAX_MEMBERS);

    assertSuccess(
      await createCircle(
        env,
        env.alice,
        CIRCLE_ID,
        CONTRIBUTION,
        ROUND_LENGTH,
        maximumMembers
      )
    );

    const circle = readCircle();

    expect(circle.memberCount).to.equal(
      MAX_MEMBERS
    );

    expect(
      circle.members.map(
        (member) => member.toBase58()
      )
    ).to.deep.equal(
      maximumMembers.map(
        (member) => member.toBase58()
      )
    );
  });

  // TC-07.15 to TC-07.17
  for (const count of [
    0,
    MIN_MEMBERS - 1,
    MAX_MEMBERS + 1,
  ]) {
    it(`rejects a circle with ${count} members`, async () => {
      const result = await createCircle(
        env,
        env.alice,
        CIRCLE_ID,
        CONTRIBUTION,
        ROUND_LENGTH,
        generateMembers(count)
      );

      assertFailure(
        result,
        "InvalidMemberCount"
      );

      const [circlePda] = getCirclePda(
        env.alice.publicKey,
        CIRCLE_ID
      );

      expect(
        env.svm.getAccount(
          address(circlePda.toBase58())
        ).exists
      ).to.equal(false);
    });
  }

  // TC-07.18
  it("rejects duplicate members", async () => {
    const duplicateMembers = [
      env.alice.publicKey,
      env.bob.publicKey,
      env.bob.publicKey,
    ];

    const result = await createCircle(
      env,
      env.alice,
      CIRCLE_ID,
      CONTRIBUTION,
      ROUND_LENGTH,
      duplicateMembers
    );

    assertFailure(result, "DuplicateMember");
  });

  // ==========================================
  // CONTRIBUTION AND DURATION VALIDATION
  // ==========================================

  // TC-07.19
  it("rejects a zero contribution amount", async () => {
    const result = await createCircle(
      env,
      env.alice,
      CIRCLE_ID,
      0n,
      ROUND_LENGTH,
      members
    );

    assertFailure(result, "ZeroAmount");
  });

  // TC-07.20
  it("rejects contribution amounts that overflow the total pot", async () => {
    const U64_MAX = (1n << 64n) - 1n;

    const result = await createCircle(
      env,
      env.alice,
      CIRCLE_ID,
      U64_MAX,
      ROUND_LENGTH,
      members
    );

    assertFailure(result, "Overflow");
  });

  // TC-07.21
  it("rejects a round shorter than 30 days", async () => {
    const result = await createCircle(
      env,
      env.alice,
      CIRCLE_ID,
      CONTRIBUTION,
      MIN_ROUND_LENGTH - 1n,
      members
    );

    assertFailure(
      result,
      "InvalidRoundLength"
    );
  });

  // TC-07.22
  it("accepts the maximum round duration", async () => {
    assertSuccess(
      await createCircle(
        env,
        env.alice,
        CIRCLE_ID,
        CONTRIBUTION,
        MAX_ROUND_LENGTH,
        members
      )
    );

    expect(
      readCircle().roundLength.toString()
    ).to.equal(
      MAX_ROUND_LENGTH.toString()
    );
  });

  // TC-07.23
  it("rejects a round exceeding the maximum duration", async () => {
    const result = await createCircle(
      env,
      env.alice,
      CIRCLE_ID,
      CONTRIBUTION,
      MAX_ROUND_LENGTH + 1n,
      members
    );

    assertFailure(
      result,
      "InvalidRoundLength"
    );
  });

  // ==========================================
  // MINT AND PDA SECURITY
  // ==========================================

  // TC-07.24
  it("rejects an unsupported stablecoin mint", async () => {
    const wrongMint = createMockMint(
      env.svm,
      env.deployer
    );

    const result = await createCircle(
      env,
      env.alice,
      CIRCLE_ID,
      CONTRIBUTION,
      ROUND_LENGTH,
      members,
      wrongMint
    );

    assertFailure(result, "WrongMint");
  });

  // TC-07.25
  it("rejects duplicate circle IDs for the same organiser", async () => {
    await createDefaultCircle();

    const result = await createCircle(
      env,
      env.alice,
      CIRCLE_ID,
      CONTRIBUTION + USDC_UNIT,
      ROUND_LENGTH,
      members
    );

    assertFailure(result);

    expect(
      readCircle().contribution.toString()
    ).to.equal(
      CONTRIBUTION.toString()
    );
  });
});