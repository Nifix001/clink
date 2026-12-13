use crate::fuzz_accounts::FuzzAccounts;
use crate::types::*;
use borsh::{BorshDeserialize, BorshSerialize};
use trident_fuzz::fuzzing::*;

#[derive(TridentInstruction, Default)]
#[program_id("8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ")]
#[discriminator([210u8, 85u8, 35u8, 217u8, 204u8, 65u8, 38u8, 17u8])]
pub struct ClaimPotInstruction {
    pub accounts: ClaimPotInstructionAccounts,
    pub data: ClaimPotInstructionData,
}

/// Instruction Accounts
#[derive(Debug, Clone, TridentAccounts, Default)]
#[instruction_data(ClaimPotInstructionData)]
#[storage(FuzzAccounts)]
pub struct ClaimPotInstructionAccounts {
    #[account(mut, signer)]
    pub member: TridentAccount,

    #[account(mut)]
    pub circle: TridentAccount,

    pub mint: TridentAccount,

    #[account(mut)]
    pub circle_vault: TridentAccount,

    #[account(mut)]
    pub member_ata: TridentAccount,

    #[account(address = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")]
    pub token_program: TridentAccount,

    #[account(address = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")]
    pub associated_token_program: TridentAccount,

    #[account(address = "11111111111111111111111111111111")]
    pub system_program: TridentAccount,
}

/// Instruction Data
#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct ClaimPotInstructionData {}

/// Implementation of instruction setters for fuzzing
///
/// Provides methods to:
/// - Set instruction data during fuzzing
/// - Configure instruction accounts during fuzzing
/// - (Optional) Set remaining accounts during fuzzing
///
/// Docs: https://ackee.xyz/trident/docs/latest/start-fuzzing/writting-fuzz-test/
impl InstructionHooks for ClaimPotInstruction {
    type IxAccounts = FuzzAccounts;
}
