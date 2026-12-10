import { LiteSVM } from "litesvm";

import {
  Keypair,
  PublicKey,
  SystemProgram,
} from "@solana/web3.js";

import { getAccount } from "./compat";

import {
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createInitializeMint2Instruction,
  createAssociatedTokenAccountInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
  AccountLayout,
} from "@solana/spl-token";

import { USDC_DECIMALS } from "./constants";

import {
  sendTransaction,
  assertSuccess,
} from "./transaction";

export function createMockMint(
  svm: LiteSVM,
  payer: Keypair,
  decimals: number = USDC_DECIMALS
): PublicKey {
  const mint = Keypair.generate();

  const rent =
    svm.minimumBalanceForRentExemption(
      BigInt(MINT_SIZE)
    );

  const createMintAccountIx =
    SystemProgram.createAccount({
      fromPubkey: payer.publicKey,
      newAccountPubkey: mint.publicKey,
      space: MINT_SIZE,
      lamports: Number(rent),
      programId: TOKEN_PROGRAM_ID,
    });

  const initializeMintIx =
    createInitializeMint2Instruction(
      mint.publicKey,
      decimals,
      payer.publicKey,
      null,
      TOKEN_PROGRAM_ID
    );

  const result = sendTransaction(
    svm,
    payer,
    [
      createMintAccountIx,
      initializeMintIx,
    ],
    [mint]
  );

  assertSuccess(result);

  return mint.publicKey;
}

export function createTokenAccount(
  svm: LiteSVM,
  payer: Keypair,
  mint: PublicKey,
  owner: PublicKey
): PublicKey {
  const ata = getAssociatedTokenAddressSync(
    mint,
    owner,
    true,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID
  );

  if (getAccount(svm, ata)) {
    return ata;
  }

  const instruction =
    createAssociatedTokenAccountInstruction(
      payer.publicKey,
      ata,
      owner,
      mint,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );

  assertSuccess(
    sendTransaction(
      svm,
      payer,
      [instruction]
    )
  );

  return ata;
}

export function mintTokens(
  svm: LiteSVM,
  authority: Keypair,
  mint: PublicKey,
  destination: PublicKey,
  amount: bigint
) {
  const instruction = createMintToInstruction(
    mint,
    destination,
    authority.publicKey,
    amount,
    [],
    TOKEN_PROGRAM_ID
  );

  assertSuccess(
    sendTransaction(
      svm,
      authority,
      [instruction]
    )
  );
}

export function getTokenBalance(
  svm: LiteSVM,
  tokenAccount: PublicKey
): bigint {
  const account = getAccount(
    svm,
    tokenAccount
  );

  if (!account) {
    throw new Error(
      `Token account does not exist: ${tokenAccount}`
    );
  }

  const decoded = AccountLayout.decode(
    account.data
  );

  return decoded.amount;
}