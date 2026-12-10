import { expect } from "chai";

import { address } from "@solana/kit";

import {
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";

import {
  setupTestEnvironment,
  TestEnvironment,
  fetchRequest,
  fetchRequestCounter,
} from "./helpers/setup";

import {
  initializeConfig,
  createRequest,
  payRequest,
  cancelRequest,
} from "./helpers/instructions";

import {
  assertSuccess,
  assertFailure,
} from "./helpers/transaction";

import {
  getTokenBalance,
  createMockMint,
  createTokenAccount,
  mintTokens,
} from "./helpers/token";

import {
  getRequestPda,
  getRequestCounterPda,
} from "./helpers/pda";

import {
  USDC_UNIT,
  PROGRAM_ID,
} from "./helpers/constants";

describe("Payment Request Lifecycle", () => {
  let env: TestEnvironment;

  const REQUEST_ID = 0n;
  const AMOUNT = 100n * USDC_UNIT;

  beforeEach(async () => {
    env = setupTestEnvironment();

    await initializeConfig(env);
  });

  // Shared helper for creating Alice's request to Bob.
  async function createDefaultRequest() {
    assertSuccess(
      await createRequest(
        env,
        env.alice,
        env.bob.publicKey,
        REQUEST_ID,
        AMOUNT
      )
    );
  }

  // ==========================================
  // IX-04: CREATE REQUEST
  // ==========================================

  describe("IX-04: Create Request", () => {

    // TC-04.01
    it("successfully creates a payment request", async () => {
      await createDefaultRequest();

      const [requestPda] = getRequestPda(
        env.alice.publicKey,
        REQUEST_ID
      );

      const account = env.svm.getAccount(
        address(requestPda.toBase58())
      );

      expect(account.exists).to.equal(true);

      if (!account.exists) {
        throw new Error("Request was not created");
      }

      expect(account.programAddress).to.equal(
        PROGRAM_ID.toBase58()
      );
    });

    // TC-04.02
    it("stores the correct request information", async () => {
      await createDefaultRequest();

      const request = fetchRequest(
        env,
        env.alice.publicKey,
        REQUEST_ID
      );

      const [, bump] = getRequestPda(
        env.alice.publicKey,
        REQUEST_ID
      );

      expect(
        request.requester.equals(env.alice.publicKey)
      ).to.equal(true);

      expect(
        request.payer.equals(env.bob.publicKey)
      ).to.equal(true);

      expect(
        request.requestId.toString()
      ).to.equal(REQUEST_ID.toString());

      expect(
        request.amount.toString()
      ).to.equal(AMOUNT.toString());

      expect(request.status).to.deep.equal({
        open: {},
      });

      expect(request.bump).to.equal(bump);
    });

    // TC-04.03
    it("does not transfer tokens when creating a request", async () => {
      const aliceBefore = getTokenBalance(
        env.svm,
        env.aliceAta
      );

      const bobBefore = getTokenBalance(
        env.svm,
        env.bobAta
      );

      await createDefaultRequest();

      expect(
        getTokenBalance(env.svm, env.aliceAta)
      ).to.equal(aliceBefore);

      expect(
        getTokenBalance(env.svm, env.bobAta)
      ).to.equal(bobBefore);
    });

    // TC-04.04
    it("rejects a request with zero amount", async () => {
      const result = await createRequest(
        env,
        env.alice,
        env.bob.publicKey,
        REQUEST_ID,
        0n
      );

      assertFailure(result, "ZeroAmount");

      const [requestPda] = getRequestPda(
        env.alice.publicKey,
        REQUEST_ID
      );

      expect(
        env.svm.getAccount(
          address(requestPda.toBase58())
        ).exists
      ).to.equal(false);
    });

    // TC-04.05
    it("rejects a request to oneself", async () => {
      const result = await createRequest(
        env,
        env.alice,
        env.alice.publicKey,
        REQUEST_ID,
        AMOUNT
      );

      assertFailure(result, "SelfRequest");
    });

    // TC-04.06
    it("rejects duplicate request IDs", async () => {
      await createDefaultRequest();

      const result = await createRequest(
        env,
        env.alice,
        env.charlie.publicKey,
        REQUEST_ID,
        AMOUNT
      );

      assertFailure(result);

      const request = fetchRequest(
        env,
        env.alice.publicKey,
        REQUEST_ID
      );

      expect(
        request.payer.equals(env.bob.publicKey)
      ).to.equal(true);
    });

    // TC-04.07
    it("increments the request counter", async () => {
      await createDefaultRequest();

      const counter = fetchRequestCounter(
        env,
        env.alice.publicKey
      );

      expect(
        counter.requester.equals(env.alice.publicKey)
      ).to.equal(true);

      expect(
        counter.nextRequestId.toString()
      ).to.equal("1");
    });

    // TC-04.08
    it("rejects skipping request IDs", async () => {
      const result = await createRequest(
        env,
        env.alice,
        env.bob.publicKey,
        5n,
        AMOUNT
      );

      assertFailure(result, "InvalidRequestId");

      const [counterPda] =
        getRequestCounterPda(env.alice.publicKey);

      // Failed initialization must be rolled back.
      expect(
        env.svm.getAccount(
          address(counterPda.toBase58())
        ).exists
      ).to.equal(false);
    });

    // TC-04.09
    it("allows sequential requests and independent requester counters", async () => {
      await createDefaultRequest();

      assertSuccess(
        await createRequest(
          env,
          env.alice,
          env.charlie.publicKey,
          1n,
          AMOUNT
        )
      );

      assertSuccess(
        await createRequest(
          env,
          env.bob,
          env.alice.publicKey,
          0n,
          AMOUNT
        )
      );

      expect(
        fetchRequestCounter(
          env,
          env.alice.publicKey
        ).nextRequestId.toString()
      ).to.equal("2");

      expect(
        fetchRequestCounter(
          env,
          env.bob.publicKey
        ).nextRequestId.toString()
      ).to.equal("1");
    });
  });

  // ==========================================
  // IX-05: PAY REQUEST
  // ==========================================

  describe("IX-05: Pay Request", () => {

    beforeEach(async () => {
      await createDefaultRequest();
    });

    // TC-05.01
    it("allows the named payer to pay the request", async () => {
      assertSuccess(
        await payRequest(
          env,
          env.bob,
          env.alice.publicKey,
          REQUEST_ID
        )
      );
    });

    // TC-05.02
    it("deducts the exact requested amount from the payer", async () => {
      const before = getTokenBalance(
        env.svm,
        env.bobAta
      );

      assertSuccess(
        await payRequest(
          env,
          env.bob,
          env.alice.publicKey,
          REQUEST_ID
        )
      );

      expect(
        getTokenBalance(env.svm, env.bobAta)
      ).to.equal(before - AMOUNT);
    });

    // TC-05.03
    it("credits the exact requested amount to the requester", async () => {
      const before = getTokenBalance(
        env.svm,
        env.aliceAta
      );

      assertSuccess(
        await payRequest(
          env,
          env.bob,
          env.alice.publicKey,
          REQUEST_ID
        )
      );

      expect(
        getTokenBalance(env.svm, env.aliceAta)
      ).to.equal(before + AMOUNT);
    });

    // TC-05.04
    it("changes the request status from Open to Paid", async () => {
      assertSuccess(
        await payRequest(
          env,
          env.bob,
          env.alice.publicKey,
          REQUEST_ID
        )
      );

      const request = fetchRequest(
        env,
        env.alice.publicKey,
        REQUEST_ID
      );

      expect(request.status).to.deep.equal({
        paid: {},
      });
    });

    // TC-05.05
    it("rejects payment by an unauthorized payer", async () => {
      const charlieBefore = getTokenBalance(
        env.svm,
        env.charlieAta
      );

      const aliceBefore = getTokenBalance(
        env.svm,
        env.aliceAta
      );

      const result = await payRequest(
        env,
        env.charlie,
        env.alice.publicKey,
        REQUEST_ID
      );

      assertFailure(result, "NotNamedPayer");

      expect(
        getTokenBalance(env.svm, env.charlieAta)
      ).to.equal(charlieBefore);

      expect(
        getTokenBalance(env.svm, env.aliceAta)
      ).to.equal(aliceBefore);

      expect(
        fetchRequest(
          env,
          env.alice.publicKey,
          REQUEST_ID
        ).status
      ).to.deep.equal({ open: {} });
    });

    // TC-05.06
    it("rejects paying the same request twice", async () => {
      assertSuccess(
        await payRequest(
          env,
          env.bob,
          env.alice.publicKey,
          REQUEST_ID
        )
      );

      const aliceBefore = getTokenBalance(
        env.svm,
        env.aliceAta
      );

      const bobBefore = getTokenBalance(
        env.svm,
        env.bobAta
      );

      // Prevent LiteSVM from rejecting the transaction
      // merely because its signature is identical.
      env.svm.expireBlockhash();

      const result = await payRequest(
        env,
        env.bob,
        env.alice.publicKey,
        REQUEST_ID
      );

      assertFailure(result, "RequestAlreadyPaid");

      expect(
        getTokenBalance(env.svm, env.aliceAta)
      ).to.equal(aliceBefore);

      expect(
        getTokenBalance(env.svm, env.bobAta)
      ).to.equal(bobBefore);
    });

    // TC-05.07
    it("rejects insufficient funds without changing request state", async () => {
      const requestId = 1n;

      const bobBefore = getTokenBalance(
        env.svm,
        env.bobAta
      );

      const aliceBefore = getTokenBalance(
        env.svm,
        env.aliceAta
      );

      assertSuccess(
        await createRequest(
          env,
          env.alice,
          env.bob.publicKey,
          requestId,
          bobBefore + USDC_UNIT
        )
      );

      const result = await payRequest(
        env,
        env.bob,
        env.alice.publicKey,
        requestId
      );

      assertFailure(result);

      expect(
        getTokenBalance(env.svm, env.bobAta)
      ).to.equal(bobBefore);

      expect(
        getTokenBalance(env.svm, env.aliceAta)
      ).to.equal(aliceBefore);

      expect(
        fetchRequest(
          env,
          env.alice.publicKey,
          requestId
        ).status
      ).to.deep.equal({ open: {} });
    });

    // TC-05.08
    it("rejects payment using an unsupported mint", async () => {
      const wrongMint = createMockMint(
        env.svm,
        env.deployer
      );

      const wrongPayerAta = createTokenAccount(
        env.svm,
        env.deployer,
        wrongMint,
        env.bob.publicKey
      );

      const wrongRequesterAta = createTokenAccount(
        env.svm,
        env.deployer,
        wrongMint,
        env.alice.publicKey
      );

      mintTokens(
        env.svm,
        env.deployer,
        wrongMint,
        wrongPayerAta,
        1_000n * USDC_UNIT
      );

      const payerBefore = getTokenBalance(
        env.svm,
        wrongPayerAta
      );

      const requesterBefore = getTokenBalance(
        env.svm,
        wrongRequesterAta
      );

      const result = await payRequest(
        env,
        env.bob,
        env.alice.publicKey,
        REQUEST_ID,
        wrongMint
      );

      assertFailure(result, "WrongMint");

      expect(
        getTokenBalance(env.svm, wrongPayerAta)
      ).to.equal(payerBefore);

      expect(
        getTokenBalance(env.svm, wrongRequesterAta)
      ).to.equal(requesterBefore);

      expect(
        fetchRequest(
          env,
          env.alice.publicKey,
          REQUEST_ID
        ).status
      ).to.deep.equal({ open: {} });
    });

    // TC-05.09
    it("creates a missing requester ATA during payment", async () => {
      const requester = env.outsider;

      const requesterAta =
        getAssociatedTokenAddressSync(
          env.mint,
          requester.publicKey
        );

      expect(
        env.svm.getAccount(
          address(requesterAta.toBase58())
        ).exists
      ).to.equal(false);

      assertSuccess(
        await createRequest(
          env,
          requester,
          env.bob.publicKey,
          0n,
          AMOUNT
        )
      );

      const payerBefore = getTokenBalance(
        env.svm,
        env.bobAta
      );

      assertSuccess(
        await payRequest(
          env,
          env.bob,
          requester.publicKey,
          0n
        )
      );

      expect(
        env.svm.getAccount(
          address(requesterAta.toBase58())
        ).exists
      ).to.equal(true);

      expect(
        getTokenBalance(env.svm, requesterAta)
      ).to.equal(AMOUNT);

      expect(
        getTokenBalance(env.svm, env.bobAta)
      ).to.equal(payerBefore - AMOUNT);
    });
  });

  // ==========================================
  // IX-06: CANCEL REQUEST
  // ==========================================

  describe("IX-06: Cancel Request", () => {

    beforeEach(async () => {
      await createDefaultRequest();
    });

    // TC-06.01
    it("allows the requester to cancel an open request", async () => {
      assertSuccess(
        await cancelRequest(
          env,
          env.alice,
          REQUEST_ID
        )
      );
    });

    // TC-06.02
    it("closes the request PDA and returns its rent", async () => {
      const [requestPda] = getRequestPda(
        env.alice.publicKey,
        REQUEST_ID
      );

      const requestAccount = env.svm.getAccount(
        address(requestPda.toBase58())
      );

      if (!requestAccount.exists) {
        throw new Error("Request account is missing");
      }

      const rentLamports = requestAccount.lamports;

      const balanceBefore = env.svm.getBalance(
        address(env.alice.publicKey.toBase58())
      );

      if (balanceBefore === null) {
        throw new Error("Requester wallet is missing");
      }

      assertSuccess(
        await cancelRequest(
          env,
          env.alice,
          REQUEST_ID
        )
      );

      const closedAccount = env.svm.getAccount(
        address(requestPda.toBase58())
      );

      expect(closedAccount.exists).to.equal(false);

      const balanceAfter = env.svm.getBalance(
        address(env.alice.publicKey.toBase58())
      );

      if (balanceAfter === null) {
        throw new Error("Requester wallet is missing");
      }

      // Alice receives the rent, minus transaction fees.
      expect(
        balanceAfter > balanceBefore
      ).to.equal(true);

      expect(
        balanceAfter - balanceBefore <= rentLamports
      ).to.equal(true);
    });

    // TC-06.03
    it("rejects cancellation by an unauthorized wallet", async () => {
      const result = await cancelRequest(
        env,
        env.charlie,
        REQUEST_ID,
        env.alice.publicKey
      );

      assertFailure(result);

      expect(
        fetchRequest(
          env,
          env.alice.publicKey,
          REQUEST_ID
        ).status
      ).to.deep.equal({ open: {} });
    });

    // TC-06.04
    it("rejects cancellation of a paid request", async () => {
      assertSuccess(
        await payRequest(
          env,
          env.bob,
          env.alice.publicKey,
          REQUEST_ID
        )
      );

      const result = await cancelRequest(
        env,
        env.alice,
        REQUEST_ID
      );

      assertFailure(result, "RequestAlreadyPaid");

      expect(
        fetchRequest(
          env,
          env.alice.publicKey,
          REQUEST_ID
        ).status
      ).to.deep.equal({ paid: {} });
    });

    // TC-06.05
    it("rejects payment of a cancelled request", async () => {
      assertSuccess(
        await cancelRequest(
          env,
          env.alice,
          REQUEST_ID
        )
      );

      const aliceBefore = getTokenBalance(
        env.svm,
        env.aliceAta
      );

      const bobBefore = getTokenBalance(
        env.svm,
        env.bobAta
      );

      const result = await payRequest(
        env,
        env.bob,
        env.alice.publicKey,
        REQUEST_ID
      );

      assertFailure(result);

      expect(
        getTokenBalance(env.svm, env.aliceAta)
      ).to.equal(aliceBefore);

      expect(
        getTokenBalance(env.svm, env.bobAta)
      ).to.equal(bobBefore);
    });

    // TC-06.06
    it("prevents reuse of a cancelled request ID", async () => {
      await createDefaultCancellation();

      // Ensure this is not rejected as a duplicate
      // transaction signature.
      env.svm.expireBlockhash();

      const result = await createRequest(
        env,
        env.alice,
        env.bob.publicKey,
        REQUEST_ID,
        AMOUNT
      );

      assertFailure(result, "InvalidRequestId");

      expect(
        fetchRequestCounter(
          env,
          env.alice.publicKey
        ).nextRequestId.toString()
      ).to.equal("1");

      const [requestPda] = getRequestPda(
        env.alice.publicKey,
        REQUEST_ID
      );

      expect(
        env.svm.getAccount(
          address(requestPda.toBase58())
        ).exists
      ).to.equal(false);
    });

    // TC-06.07
    it("allows the next sequential request after cancellation", async () => {
      await createDefaultCancellation();

      assertSuccess(
        await createRequest(
          env,
          env.alice,
          env.bob.publicKey,
          1n,
          AMOUNT
        )
      );

      const request = fetchRequest(
        env,
        env.alice.publicKey,
        1n
      );

      expect(request.status).to.deep.equal({
        open: {},
      });

      expect(
        fetchRequestCounter(
          env,
          env.alice.publicKey
        ).nextRequestId.toString()
      ).to.equal("2");
    });

    async function createDefaultCancellation() {
      assertSuccess(
        await cancelRequest(
          env,
          env.alice,
          REQUEST_ID
        )
      );
    }
  });
});