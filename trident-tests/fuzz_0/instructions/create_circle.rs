use crate::fuzz_accounts::FuzzAccounts;
use crate::types::*;
use borsh::{BorshDeserialize, BorshSerialize};
use trident_fuzz::fuzzing::*;

#[derive(TridentInstruction, Default)]
#[program_id("8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ")]
#[discriminator([186u8, 99u8, 49u8, 131u8, 31u8, 51u8, 13u8, 198u8])]
pub struct CreateCircleInstruction {
    pub accounts: CreateCircleInstructionAccounts,
    pub data: CreateCircleInstructionData,
}

/// Instruction Accounts
#[derive(Debug, Clone, TridentAccounts, Default)]
#[instruction_data(CreateCircleInstructionData)]
#[storage(FuzzAccounts)]
pub struct CreateCircleInstructionAccounts {
    #[account(mut, signer)]
    pub organiser: TridentAccount,

    pub config: TridentAccount,

    pub mint: TridentAccount,

    #[account(mut)]
    pub circle: TridentAccount,

    #[account(mut)]
    pub circle_vault: TridentAccount,

    #[account(address = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")]
    pub token_program: TridentAccount,

    #[account(address = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")]
    pub associated_token_program: TridentAccount,

    #[account(address = "11111111111111111111111111111111")]
    pub system_program: TridentAccount,
}

/// Instruction Data
#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct CreateCircleInstructionData {
    pub circle_id: u64,

    pub contribution: u64,

    pub round_length: i64,

    pub members: Vec<TridentPubkey>,
}

/// Implementation of instruction setters for fuzzing
///
/// Provides methods to:
/// - Set instruction data during fuzzing
/// - Configure instruction accounts during fuzzing
/// - (Optional) Set remaining accounts during fuzzing
///
/// Docs: https://ackee.xyz/trident/docs/latest/start-fuzzing/writting-fuzz-test/
impl InstructionHooks for CreateCircleInstruction {
    type IxAccounts = FuzzAccounts;
}
