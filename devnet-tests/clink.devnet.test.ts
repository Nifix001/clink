import { expect } from "chai";

import {
  SystemProgram,
} from "@solana/web3.js";

import {
  setupDevnetEnvironment,
  DevnetEnvironment,
  getTokenBalance,
  INITIAL_TOKEN_BALANCE,
  PROGRAM_ID,
  UNIT,
  ROUND_LENGTH,
  uniqueHandle,
  uniqueCircleId,
} from "./helpers/setup";

import {
  registerHandle,
  payByHandle,
  createRequest,
  payRequest,
  cancelRequest,
  createCircle,
  contribute,
  claimPot,
  reclaimContribution,
  fetchProfile,
  fetchHandle,
  fetchRequest,
  fetchCircle,
  expectFailure,
} from "./helpers/instructions";

import {
  getProfilePda,
  getHandlePda,
  getRequestPda,
  getRequestCounterPda,
  getCirclePda,
  getCircleVault,
} from "../tests/helpers/pda";

describe("Clink — Devnet Integration Tests", function () {
  this.timeout(1_000_000);

  let env: DevnetEnvironment;

  const aliceHandle = uniqueHandle("alice");
  const bobHandle = uniqueHandle("bob");

  const circleId = uniqueCircleId();
  const contribution = 10n * UNIT;

  before(async function () {
    env = await setupDevnetEnvironment();
  });

  // ==========================================
  // IX-01: INITIALIZE CONFIG
  // ==========================================

  describe("IX-01: Initialize Config", function () {
    it("should verify the deployed Clink program", async function () {
      const account =
        await env.connection.getAccountInfo(
          PROGRAM_ID
        );

      expect(account).not.to.equal(null);
      expect(account?.executable).to.equal(true);
    });

    it("should have an initialized config PDA", async function () {
      const config =
        await env.program.account.config.fetch(
          env.configPda
        );

      expect(
        config.mint.equals(env.mint)
      ).to.equal(true);
    });

    it("should reject duplicate initialization", async function () {
      await expectFailure(
        () =>
          env.program.methods
            .initializeConfig()
            .accountsStrict({
              deployer: env.deployer.publicKey,
              config: env.configPda,
              mint: env.mint,
              systemProgram: SystemProgram.programId,
            })
            .rpc(),
        /already in use|already initialized|Allocate.*in use/i
      );
    });

    it("should fund all test users with mock stablecoins", async function () {
      const accounts = [
        env.aliceAta,
        env.bobAta,
        env.charlieAta,
        env.outsiderAta,
      ];

      for (const account of accounts) {
        const balance = await getTokenBalance(
          env,
          account
        );

        expect(balance.toString()).to.equal(
          INITIAL_TOKEN_BALANCE.toString()
        );
      }
    });
  });

  // ==========================================
  // IX-02: REGISTER HANDLE
  // ==========================================

  describe("IX-02: Register Handle", function () {
    it("should register Alice's handle", async function () {
      await registerHandle(
        env,
        env.alice,
        aliceHandle
      );

      const profile = await fetchProfile(
        env,
        env.alice.publicKey
      );

      const handle = await fetchHandle(
        env,
        aliceHandle
      );

      expect(
        profile.owner.equals(env.alice.publicKey)
      ).to.equal(true);

      expect(
        handle.owner.equals(env.alice.publicKey)
      ).to.equal(true);

      const storedHandle = Buffer.from(
        profile.handle
      )
        .subarray(0, profile.handleLen)
        .toString("utf8");

      expect(storedHandle).to.equal(aliceHandle);
    });

    it("should register Bob's handle", async function () {
      await registerHandle(
        env,
        env.bob,
        bobHandle
      );

      const handle = await fetchHandle(
        env,
        bobHandle
      );

      expect(
        handle.owner.equals(env.bob.publicKey)
      ).to.equal(true);
    });

    it("should reject duplicate handles", async function () {
      await expectFailure(
        () =>
          registerHandle(
            env,
            env.charlie,
            aliceHandle
          ),
        /already in use|already initialized/i
      );

      const handle = await fetchHandle(
        env,
        aliceHandle
      );

      expect(
        handle.owner.equals(env.alice.publicKey)
      ).to.equal(true);
    });

    it("should reject a second handle for the same wallet", async function () {
      await expectFailure(
        () =>
          registerHandle(
            env,
            env.alice,
            uniqueHandle("new")
          ),
        /already in use|already initialized/i
      );
    });

    it("should reject invalid handle characters", async function () {
      await expectFailure(
        () =>
          registerHandle(
            env,
            env.charlie,
            "INVALID"
          ),
        "InvalidHandle"
      );

      const [profile] = getProfilePda(
        env.charlie.publicKey
      );

      expect(
        await env.connection.getAccountInfo(profile)
      ).to.equal(null);
    });
  });

  // ==========================================
  // IX-03: PAY BY HANDLE
  // ==========================================

  describe("IX-03: Pay By Handle", function () {
    it("should transfer tokens from Alice to Bob", async function () {
      const amount = 25n * UNIT;

      const aliceBefore = await getTokenBalance(
        env,
        env.aliceAta
      );

      const bobBefore = await getTokenBalance(
        env,
        env.bobAta
      );

      await payByHandle(
        env,
        env.alice,
        env.bob.publicKey,
        bobHandle,
        amount
      );

      const aliceAfter = await getTokenBalance(
        env,
        env.aliceAta
      );

      const bobAfter = await getTokenBalance(
        env,
        env.bobAta
      );

      expect(aliceAfter).to.equal(
        aliceBefore - amount
      );

      expect(bobAfter).to.equal(
        bobBefore + amount
      );

      expect(aliceAfter + bobAfter).to.equal(
        aliceBefore + bobBefore
      );
    });

    it("should reject zero-value payments", async function () {
      await expectFailure(
        () =>
          payByHandle(
            env,
            env.alice,
            env.bob.publicKey,
            bobHandle,
            0n
          ),
        "ZeroAmount"
      );
    });

    it("should reject self-payments", async function () {
      await expectFailure(
        () =>
          payByHandle(
            env,
            env.alice,
            env.alice.publicKey,
            aliceHandle,
            UNIT
          ),
        "SelfPayment"
      );
    });

    it("should reject payments exceeding the sender balance", async function () {
      const balance = await getTokenBalance(
        env,
        env.aliceAta
      );

      await expectFailure(
        () =>
          payByHandle(
            env,
            env.alice,
            env.bob.publicKey,
            bobHandle,
            balance + UNIT
          ),
        /insufficient funds|custom program error: 0x1\b/i
      );

      expect(
        await getTokenBalance(env, env.aliceAta)
      ).to.equal(balance);
    });

    it("should reject a nonexistent handle", async function () {
      await expectFailure(
        () =>
          payByHandle(
            env,
            env.alice,
            env.bob.publicKey,
            uniqueHandle("none"),
            UNIT
          ),
        /AccountNotInitialized|AccountOwnedByWrongProgram/i
      );
    });
  });

  // ==========================================
  // IX-04: CREATE REQUEST
  // ==========================================

  describe("IX-04: Create Request", function () {
    it("should create an open payment request", async function () {
      await createRequest(
        env,
        env.alice,
        env.bob.publicKey,
        0n,
        50n * UNIT
      );

      const request = await fetchRequest(
        env,
        env.alice.publicKey,
        0n
      );

      expect(
        request.requester.equals(
          env.alice.publicKey
        )
      ).to.equal(true);

      expect(
        request.payer.equals(env.bob.publicKey)
      ).to.equal(true);

      expect(request.amount.toString()).to.equal(
        (50n * UNIT).toString()
      );

      expect(request.status).to.have.property(
        "open"
      );
    });

    it("should reject duplicate request IDs", async function () {
      await expectFailure(
        () =>
          createRequest(
            env,
            env.alice,
            env.bob.publicKey,
            0n,
            UNIT
          ),
        /already in use|InvalidRequestId/i
      );
    });

    it("should reject zero-value requests", async function () {
      await expectFailure(
        () =>
          createRequest(
            env,
            env.alice,
            env.bob.publicKey,
            1n,
            0n
          ),
        "ZeroAmount"
      );
    });

    it("should reject self-requests", async function () {
      await expectFailure(
        () =>
          createRequest(
            env,
            env.alice,
            env.alice.publicKey,
            1n,
            UNIT
          ),
        "SelfRequest"
      );
    });
  });

  // ==========================================
  // IX-05: PAY REQUEST
  // ==========================================

  describe("IX-05: Pay Request", function () {
    it("should reject payment by an unauthorized wallet", async function () {
      await expectFailure(
        () =>
          payRequest(
            env,
            env.charlie,
            env.alice.publicKey,
            0n
          ),
        /NotNamedPayer|ConstraintHasOne|ConstraintAddress/i
      );
    });

    it("should settle the request using the named payer", async function () {
      const amount = 50n * UNIT;

      const aliceBefore = await getTokenBalance(
        env,
        env.aliceAta
      );

      const bobBefore = await getTokenBalance(
        env,
        env.bobAta
      );

      await payRequest(
        env,
        env.bob,
        env.alice.publicKey,
        0n
      );

      const request = await fetchRequest(
        env,
        env.alice.publicKey,
        0n
      );

      expect(request.status).to.have.property(
        "paid"
      );

      expect(
        await getTokenBalance(env, env.aliceAta)
      ).to.equal(aliceBefore + amount);

      expect(
        await getTokenBalance(env, env.bobAta)
      ).to.equal(bobBefore - amount);
    });

    it("should reject double payment", async function () {
      await expectFailure(
        () =>
          payRequest(
            env,
            env.bob,
            env.alice.publicKey,
            0n
          ),
        "RequestAlreadyPaid"
      );
    });
  });

  // ==========================================
  // IX-06: CANCEL REQUEST
  // ==========================================

  describe("IX-06: Cancel Request", function () {
    it("should create another request for cancellation", async function () {
      await createRequest(
        env,
        env.alice,
        env.bob.publicKey,
        1n,
        20n * UNIT
      );

      const request = await fetchRequest(
        env,
        env.alice.publicKey,
        1n
      );

      expect(request.status).to.have.property(
        "open"
      );
    });

    it("should reject cancellation by an unauthorized wallet", async function () {
      await expectFailure(
        () =>
          cancelRequest(
            env,
            env.bob,
            1n,
            env.alice.publicKey
          ),
        /NotRequester|ConstraintSeeds|ConstraintHasOne/i
      );
    });

    it("should cancel an open request and return its rent", async function () {
      const [requestPda] = getRequestPda(
        env.alice.publicKey,
        1n
      );

      const requestAccount =
        await env.connection.getAccountInfo(
          requestPda
        );

      expect(requestAccount).not.to.equal(null);

      const balanceBefore =
        await env.connection.getBalance(
          env.alice.publicKey
        );

      await cancelRequest(
        env,
        env.alice,
        1n
      );

      const closedAccount =
        await env.connection.getAccountInfo(
          requestPda
        );

      expect(closedAccount).to.equal(null);

      const balanceAfter =
        await env.connection.getBalance(
          env.alice.publicKey
        );

      // The provider deployer pays transaction fees.
      expect(balanceAfter - balanceBefore).to.equal(
        requestAccount!.lamports
      );
    });

    it("should reject reuse of a cancelled request ID", async function () {
      await expectFailure(
        () =>
          createRequest(
            env,
            env.alice,
            env.bob.publicKey,
            1n,
            UNIT
          ),
        "InvalidRequestId"
      );

      const [counterPda] =
        getRequestCounterPda(
          env.alice.publicKey
        );

      const counter =
        await env.program.account.requestCounter.fetch(
          counterPda
        );

      expect(
        counter.nextRequestId.toString()
      ).to.equal("2");
    });

    it("should reject cancellation of a paid request", async function () {
      await expectFailure(
        () =>
          cancelRequest(
            env,
            env.alice,
            0n
          ),
        "RequestAlreadyPaid"
      );
    });

    it("should reject payment of a cancelled request", async function () {
      await expectFailure(
        () =>
          payRequest(
            env,
            env.bob,
            env.alice.publicKey,
            1n
          ),
        /AccountNotInitialized|AccountOwnedByWrongProgram/i
      );
    });
  });

  // ==========================================
  // IX-07: CREATE CIRCLE
  // ==========================================

  describe("IX-07: Create Circle", function () {
    it("should create a three-member savings circle", async function () {
      await createCircle(
        env,
        env.alice,
        circleId,
        contribution,
        ROUND_LENGTH,
        [
          env.alice.publicKey,
          env.bob.publicKey,
          env.charlie.publicKey,
        ]
      );

      const circle = await fetchCircle(
        env,
        env.alice.publicKey,
        circleId
      );

      expect(circle.memberCount).to.equal(3);
      expect(circle.round).to.equal(0);

      expect(circle.status).to.have.property(
        "active"
      );

      expect(
        circle.contribution.toString()
      ).to.equal(contribution.toString());

      expect(
        circle.roundLength.toString()
      ).to.equal(ROUND_LENGTH.toString());

      expect(
        circle.paid.slice(0, 3)
      ).to.deep.equal([false, false, false]);

      const [circlePda] = getCirclePda(
        env.alice.publicKey,
        circleId
      );

      const vault = getCircleVault(
        circlePda,
        env.mint
      );

      expect(
        await getTokenBalance(env, vault)
      ).to.equal(0n);
    });

    it("should reject duplicate members", async function () {
      await expectFailure(
        () =>
          createCircle(
            env,
            env.alice,
            uniqueCircleId(),
            contribution,
            ROUND_LENGTH,
            [
              env.alice.publicKey,
              env.alice.publicKey,
            ]
          ),
        "DuplicateMember"
      );
    });

    it("should reject a circle with fewer than two members", async function () {
      await expectFailure(
        () =>
          createCircle(
            env,
            env.alice,
            uniqueCircleId(),
            contribution,
            ROUND_LENGTH,
            [env.alice.publicKey]
          ),
        "InvalidMemberCount"
      );
    });

    it("should reject a zero contribution amount", async function () {
      await expectFailure(
        () =>
          createCircle(
            env,
            env.alice,
            uniqueCircleId(),
            0n,
            ROUND_LENGTH,
            [
              env.alice.publicKey,
              env.bob.publicKey,
            ]
          ),
        "ZeroAmount"
      );
    });

    it("should reject a round shorter than 30 days", async function () {
      await expectFailure(
        () =>
          createCircle(
            env,
            env.alice,
            uniqueCircleId(),
            contribution,
            ROUND_LENGTH - 1n,
            [
              env.alice.publicKey,
              env.bob.publicKey,
            ]
          ),
        "InvalidRoundLength"
      );
    });
  });

  // ==========================================
  // IX-08: CONTRIBUTE
  // ==========================================

  describe("IX-08: Contribute", function () {
    it("should reject contributions from non-members", async function () {
      await expectFailure(
        () =>
          contribute(
            env,
            env.outsider,
            env.alice.publicKey,
            circleId
          ),
        "NotAMember"
      );
    });

    it("should accept Alice's contribution", async function () {
      const before = await getTokenBalance(
        env,
        env.aliceAta
      );

      await contribute(
        env,
        env.alice,
        env.alice.publicKey,
        circleId
      );

      const circle = await fetchCircle(
        env,
        env.alice.publicKey,
        circleId
      );

      expect(circle.paid[0]).to.equal(true);

      expect(
        await getTokenBalance(env, env.aliceAta)
      ).to.equal(before - contribution);
    });

    it("should reject duplicate contributions", async function () {
      await expectFailure(
        () =>
          contribute(
            env,
            env.alice,
            env.alice.publicKey,
            circleId
          ),
        "AlreadyPaid"
      );
    });

    it("should maintain the expected vault balance", async function () {
      const [circlePda] = getCirclePda(
        env.alice.publicKey,
        circleId
      );

      const vault = getCircleVault(
        circlePda,
        env.mint
      );

      expect(
        await getTokenBalance(env, vault)
      ).to.equal(contribution);
    });
  });

  // ==========================================
  // IX-10: RECLAIM CONTRIBUTION
  // Early reclaim checks before completing circle
  // ==========================================

  describe("IX-10: Reclaim Contribution", function () {
    it("should reject reclamation before the deadline", async function () {
      const before = await getTokenBalance(
        env,
        env.aliceAta
      );

      await expectFailure(
        () =>
          reclaimContribution(
            env,
            env.alice,
            env.alice.publicKey,
            circleId
          ),
        "RoundNotEnded"
      );

      expect(
        await getTokenBalance(env, env.aliceAta)
      ).to.equal(before);

      const circle = await fetchCircle(
        env,
        env.alice.publicKey,
        circleId
      );

      expect(circle.paid[0]).to.equal(true);
    });
  });

  // ==========================================
  // IX-09: CLAIM POT
  // ==========================================

  describe("IX-09: Claim Pot", function () {
    it("should reject claims before all members contribute", async function () {
      await expectFailure(
        () =>
          claimPot(
            env,
            env.alice,
            env.alice.publicKey,
            circleId
          ),
        "RoundIncomplete"
      );
    });

    it("should accept Bob and Charlie's contributions", async function () {
      await contribute(
        env,
        env.bob,
        env.alice.publicKey,
        circleId
      );

      await contribute(
        env,
        env.charlie,
        env.alice.publicKey,
        circleId
      );

      const circle = await fetchCircle(
        env,
        env.alice.publicKey,
        circleId
      );

      expect(
        circle.paid.slice(0, 3)
      ).to.deep.equal([true, true, true]);

      const [circlePda] = getCirclePda(
        env.alice.publicKey,
        circleId
      );

      const vault = getCircleVault(
        circlePda,
        env.mint
      );

      expect(
        await getTokenBalance(env, vault)
      ).to.equal(contribution * 3n);
    });

    it("should reject claims by the wrong recipient", async function () {
      await expectFailure(
        () =>
          claimPot(
            env,
            env.bob,
            env.alice.publicKey,
            circleId
          ),
        "NotYourTurn"
      );
    });

    it("should pay the first pot to Alice and advance the round", async function () {
      const before = await getTokenBalance(
        env,
        env.aliceAta
      );

      await claimPot(
        env,
        env.alice,
        env.alice.publicKey,
        circleId
      );

      expect(
        await getTokenBalance(env, env.aliceAta)
      ).to.equal(before + contribution * 3n);

      const circle = await fetchCircle(
        env,
        env.alice.publicKey,
        circleId
      );

      expect(circle.round).to.equal(1);

      expect(
        circle.paid.slice(0, 3)
      ).to.deep.equal([false, false, false]);

      expect(circle.status).to.have.property(
        "active"
      );
    });

    it("should reject another claim by Alice", async function () {
      await expectFailure(
        () =>
          claimPot(
            env,
            env.alice,
            env.alice.publicKey,
            circleId
          ),
        /NotYourTurn|RoundIncomplete/i
      );
    });
  });

  // ==========================================
  // COMPLETE SAVINGS CIRCLE LIFECYCLE
  // ==========================================

  describe("Integration: Complete Circle Lifecycle", function () {
    it("should complete the second round and pay Bob", async function () {
      for (const member of [
        env.alice,
        env.bob,
        env.charlie,
      ]) {
        await contribute(
          env,
          member,
          env.alice.publicKey,
          circleId
        );
      }

      const before = await getTokenBalance(
        env,
        env.bobAta
      );

      await claimPot(
        env,
        env.bob,
        env.alice.publicKey,
        circleId
      );

      expect(
        await getTokenBalance(env, env.bobAta)
      ).to.equal(before + contribution * 3n);

      const circle = await fetchCircle(
        env,
        env.alice.publicKey,
        circleId
      );

      expect(circle.round).to.equal(2);

      expect(circle.status).to.have.property(
        "active"
      );
    });

    it("should complete the final round and pay Charlie", async function () {
      for (const member of [
        env.alice,
        env.bob,
        env.charlie,
      ]) {
        await contribute(
          env,
          member,
          env.alice.publicKey,
          circleId
        );
      }

      const before = await getTokenBalance(
        env,
        env.charlieAta
      );

      await claimPot(
        env,
        env.charlie,
        env.alice.publicKey,
        circleId
      );

      expect(
        await getTokenBalance(env, env.charlieAta)
      ).to.equal(before + contribution * 3n);

      const circle = await fetchCircle(
        env,
        env.alice.publicKey,
        circleId
      );

      expect(circle.status).to.have.property(
        "completed"
      );

      const [circlePda] = getCirclePda(
        env.alice.publicKey,
        circleId
      );

      const vault = getCircleVault(
        circlePda,
        env.mint
      );

      expect(
        await getTokenBalance(env, vault)
      ).to.equal(0n);
    });

    it("should reject contributions to a completed circle", async function () {
      await expectFailure(
        () =>
          contribute(
            env,
            env.alice,
            env.alice.publicKey,
            circleId
          ),
        "CircleCompleted"
      );
    });

    it("should reject claims from a completed circle", async function () {
      await expectFailure(
        () =>
          claimPot(
            env,
            env.charlie,
            env.alice.publicKey,
            circleId
          ),
        "CircleCompleted"
      );
    });

    it("should reject reclamation from a completed circle", async function () {
      await expectFailure(
        () =>
          reclaimContribution(
            env,
            env.alice,
            env.alice.publicKey,
            circleId
          ),
        "CircleCompleted"
      );
    });

    it("should conserve the total token balance across all workflows", async function () {
      const aliceBalance = await getTokenBalance(
        env,
        env.aliceAta
      );

      const bobBalance = await getTokenBalance(
        env,
        env.bobAta
      );

      const charlieBalance = await getTokenBalance(
        env,
        env.charlieAta
      );

      const outsiderBalance = await getTokenBalance(
        env,
        env.outsiderAta
      );

      const total =
        aliceBalance +
        bobBalance +
        charlieBalance +
        outsiderBalance;

      expect(total).to.equal(
        INITIAL_TOKEN_BALANCE * 4n
      );

      expect(aliceBalance).to.equal(
        INITIAL_TOKEN_BALANCE + 25n * UNIT
      );

      expect(bobBalance).to.equal(
        INITIAL_TOKEN_BALANCE - 25n * UNIT
      );

      expect(charlieBalance).to.equal(
        INITIAL_TOKEN_BALANCE
      );

      expect(outsiderBalance).to.equal(
        INITIAL_TOKEN_BALANCE
      );
    });
  });
});