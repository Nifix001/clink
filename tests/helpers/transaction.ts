import {
  LiteSVM,
  FailedTransactionMetadata,
} from "litesvm";

import {
  Keypair,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";

import { toKitTransaction } from "./compat";

export function sendTransaction(
  svm: LiteSVM,
  payer: Keypair,
  instructions: TransactionInstruction[],
  additionalSigners: Keypair[] = []
) {
  // Prevent identical transactions from being
  // rejected as previously processed transactions.
  svm.expireBlockhash();

  const transaction = new Transaction();

  transaction.feePayer = payer.publicKey;

  transaction.recentBlockhash =
    svm.latestBlockhash();

  transaction.add(...instructions);

  transaction.sign(
    payer,
    ...additionalSigners
  );

  const kitTransaction =
    toKitTransaction(transaction);

  return svm.sendTransaction(kitTransaction);
}

export function assertSuccess(
  result: ReturnType<LiteSVM["sendTransaction"]>
) {
  if (result instanceof FailedTransactionMetadata) {
    throw new Error(
      `Transaction failed:\n${result.meta().logs().join("\n")}`
    );
  }

  return result;
}

export function assertFailure(
  result: ReturnType<LiteSVM["sendTransaction"]>,
  expectedError?: string
) {
  if (!(result instanceof FailedTransactionMetadata)) {
    throw new Error(
      "Expected transaction to fail, but it succeeded"
    );
  }

  const logs = result.meta().logs().join("\n");

  if (
    expectedError &&
    !logs.includes(expectedError)
  ) {
    throw new Error(
      `Expected error: ${expectedError}\n` +
      `Actual logs:\n${logs}`
    );
  }

  return result;
}