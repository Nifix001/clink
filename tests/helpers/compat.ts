import {
  address,
  lamports,
  getTransactionDecoder,
} from "@solana/kit";

import {
  PublicKey,
  Transaction,
} from "@solana/web3.js";

import { LiteSVM } from "litesvm";

/**
 * Converts a Web3.js PublicKey into a Solana Kit Address.
 */
export function toAddress(publicKey: PublicKey) {
  return address(publicKey.toBase58());
}

/**
 * Converts bigint into Solana Kit Lamports.
 */
export function toLamports(amount: bigint) {
  return lamports(amount);
}

/**
 * Converts a signed Web3.js transaction
 * into a Solana Kit transaction.
 */
export function toKitTransaction(
  transaction: Transaction
) {
  const serialized = transaction.serialize();

  return getTransactionDecoder().decode(
    new Uint8Array(serialized)
  );
}

/**
 * Retrieves an account using a Web3.js PublicKey.
 *
 * Returns null when the account does not exist.
 */
export function getAccount(
  svm: LiteSVM,
  publicKey: PublicKey
) {
  const account = svm.getAccount(
    toAddress(publicKey)
  );

  if (!account.exists) {
    return null;
  }

  return {
    data: Buffer.from(account.data),
    executable: account.executable,
    owner: new PublicKey(account.programAddress),
    lamports: account.lamports,
  };
}