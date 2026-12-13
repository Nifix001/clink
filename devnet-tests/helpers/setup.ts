import * as anchor from "@coral-xyz/anchor";

import {
    Connection,
    Keypair,
    PublicKey,
    SystemProgram,
    Transaction,
    LAMPORTS_PER_SOL,
} from "@solana/web3.js";

import {
    createMint,
    getMint,
    getOrCreateAssociatedTokenAccount,
    mintTo,
    getAccount,
    TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

import { readFileSync } from "fs";
import { homedir } from "os";
import { randomBytes } from "crypto";

import { Clink } from "../../target/types/clink";
import IDL from "../../target/idl/clink.json";

import {
    getConfigPda,
} from "../../tests/helpers/pda";

export const PROGRAM_ID = new PublicKey(
    "8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ"
);

export const DEPLOYER = new PublicKey(
    "5FaER8yXfEujMT7Q7N7BZ8hDdMgh15Vow7LgQpAeiTTy"
);

export const DECIMALS = 6;

export const UNIT = 1_000_000n;

export const INITIAL_TOKEN_BALANCE = 1000n * UNIT;

export const ROUND_LENGTH = 30n * 24n * 60n * 60n;

export const DEVNET_URL =
    "https://api.devnet.solana.com";

export function loadDeployer(): Keypair {
    const walletPath = (
        process.env.ANCHOR_WALLET ||
        `${homedir()}/.config/solana/dev-wallet.json`
    ).trim();

    const secretKey = JSON.parse(
        readFileSync(walletPath, "utf8")
    );

    const deployer = Keypair.fromSecretKey(
        Uint8Array.from(secretKey)
    );

    if (!deployer.publicKey.equals(DEPLOYER)) {
        throw new Error(
            "Incorrect deployer wallet: " +
            deployer.publicKey.toBase58()
        );
    }

    return deployer;
}

export function uniqueHandle(prefix = "user"): string {
    return `${prefix}${randomBytes(5).toString("hex")}`;
}

export function uniqueCircleId(): bigint {
    return randomBytes(8).readBigUInt64LE();
}

export async function setupDevnetEnvironment() {
    const connection = new Connection(
        process.env.ANCHOR_PROVIDER_URL || DEVNET_URL,
        "confirmed"
    );

    const deployer = loadDeployer();

    const wallet = new anchor.Wallet(deployer);

    const provider = new anchor.AnchorProvider(
        connection,
        wallet,
        {
            commitment: "confirmed",
            preflightCommitment: "confirmed",
        }
    );

    anchor.setProvider(provider);

    const program = new anchor.Program<Clink>(
        IDL as Clink,
        provider
    );

    if (!program.programId.equals(PROGRAM_ID)) {
        throw new Error("Incorrect program ID");
    }

    const genesisHash = await connection.getGenesisHash();

    console.log("Genesis hash:", genesisHash);

    if (
        !genesisHash.startsWith(
            "EtWTRABZaYq6iMfeYKouRu166VU2xqa1"
        )
    ) {
        throw new Error(
            `Connection is not Solana devnet. Genesis hash: ${genesisHash}`
        );
    }

    const deployedProgram = await connection.getAccountInfo(
        PROGRAM_ID
    );

    if (!deployedProgram?.executable) {
        throw new Error(
            "Clink is not deployed on the selected network"
        );
    }

    const deployerBalance = await connection.getBalance(
        deployer.publicKey
    );

    console.log("\n--- Clink Devnet Environment ---");

    console.log("RPC:", connection.rpcEndpoint);

    console.log(
        "Program:",
        program.programId.toBase58()
    );

    console.log(
        "Deployer:",
        deployer.publicKey.toBase58()
    );

    console.log(
        "Deployer balance:",
        deployerBalance / LAMPORTS_PER_SOL,
        "SOL"
    );

    if (deployerBalance < 2 * LAMPORTS_PER_SOL) {
        throw new Error("Insufficient devnet SOL");
    }

    const [configPda] = getConfigPda();

    const existingConfig =
        await program.account.config.fetchNullable(
            configPda
        );

    let mint: PublicKey;

    let configInitialized = false;

    if (existingConfig) {
        mint = existingConfig.mint;

        console.log(
            "Reusing existing config:",
            configPda.toBase58()
        );
    } else {
        mint = await createMint(
            connection,
            deployer,
            deployer.publicKey,
            null,
            DECIMALS
        );

        console.log(
            "Created mock stablecoin mint:",
            mint.toBase58()
        );

        const signature = await program.methods
            .initializeConfig()
            .accountsStrict({
                deployer: deployer.publicKey,
                config: configPda,
                mint,
                systemProgram: SystemProgram.programId,
            })
            .rpc();

        configInitialized = true;

        console.log("Config initialized:", signature);
    }

    const mintInfo = await getMint(
        connection,
        mint,
        "confirmed",
        TOKEN_PROGRAM_ID
    );

    if (mintInfo.decimals !== DECIMALS) {
        throw new Error("Unexpected mint decimals");
    }

    if (
        !mintInfo.mintAuthority?.equals(
            deployer.publicKey
        )
    ) {
        throw new Error(
            "Deployer does not control the configured mint"
        );
    }

    const alice = Keypair.generate();
    const bob = Keypair.generate();
    const charlie = Keypair.generate();
    const outsider = Keypair.generate();

    const users = [
        alice,
        bob,
        charlie,
        outsider,
    ];

    // Fund all test wallets in one transaction.
    const fundingTransaction = new Transaction();

    for (const user of users) {
        fundingTransaction.add(
            SystemProgram.transfer({
                fromPubkey: deployer.publicKey,
                toPubkey: user.publicKey,
                lamports: 0.1 * LAMPORTS_PER_SOL,
            })
        );
    }

    const fundingSignature =
        await provider.sendAndConfirm(
            fundingTransaction
        );

    console.log(
        "Test wallets funded:",
        fundingSignature
    );

    async function prepareTokenAccount(
        owner: PublicKey
    ): Promise<PublicKey> {
        const account =
            await getOrCreateAssociatedTokenAccount(
                connection,
                deployer,
                mint,
                owner
            );

        await mintTo(
            connection,
            deployer,
            mint,
            account.address,
            deployer,
            INITIAL_TOKEN_BALANCE
        );

        return account.address;
    }

    const aliceAta = await prepareTokenAccount(
        alice.publicKey
    );

    const bobAta = await prepareTokenAccount(
        bob.publicKey
    );

    const charlieAta = await prepareTokenAccount(
        charlie.publicKey
    );

    const outsiderAta = await prepareTokenAccount(
        outsider.publicKey
    );

    console.log("Mint:", mint.toBase58());

    console.log("Config PDA:", configPda.toBase58());

    console.log("Alice:", alice.publicKey.toBase58());

    console.log("Bob:", bob.publicKey.toBase58());

    console.log(
        "Charlie:",
        charlie.publicKey.toBase58()
    );

    console.log(
        "Outsider:",
        outsider.publicKey.toBase58()
    );

    console.log("--------------------------------\n");

    return {
        connection,
        provider,
        program,
        deployer,
        configPda,
        configInitialized,
        mint,
        alice,
        bob,
        charlie,
        outsider,
        aliceAta,
        bobAta,
        charlieAta,
        outsiderAta,
    };
}

export type DevnetEnvironment = Awaited<
    ReturnType<typeof setupDevnetEnvironment>
>;

export async function getTokenBalance(
    env: DevnetEnvironment,
    tokenAccount: PublicKey
): Promise<bigint> {
    const account = await getAccount(
        env.connection,
        tokenAccount,
        "confirmed",
        TOKEN_PROGRAM_ID
    );

    return account.amount;
}