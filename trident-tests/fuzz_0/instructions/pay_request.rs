use crate::fuzz_accounts::FuzzAccounts;
use crate::types::*;
use borsh::{BorshDeserialize, BorshSerialize};
use trident_fuzz::fuzzing::*;

#[derive(TridentInstruction, Default)]
#[program_id("8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ")]
#[discriminator([182u8, 174u8, 240u8, 192u8, 60u8, 83u8, 75u8, 174u8])]
pub struct PayRequestInstruction {
    pub accounts: PayRequestInstructionAccounts,
    pub data: PayRequestInstructionData,
}

/// Instruction Accounts
#[derive(Debug, Clone, TridentAccounts, Default)]
#[instruction_data(PayRequestInstructionData)]
#[storage(FuzzAccounts)]
pub struct PayRequestInstructionAccounts {
    #[account(mut, signer)]
    pub payer: TridentAccount,

    pub requester: TridentAccount,

    #[account(mut)]
    pub request: TridentAccount,

    pub config: TridentAccount,

    pub mint: TridentAccount,

    #[account(mut)]
    pub payer_ata: TridentAccount,

    #[account(mut)]
    pub requester_ata: TridentAccount,

    #[account(address = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")]
    pub token_program: TridentAccount,

    #[account(address = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")]
    pub associated_token_program: TridentAccount,

    #[account(address = "11111111111111111111111111111111")]
    pub system_program: TridentAccount,
}

/// Instruction Data
#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct PayRequestInstructionData {}

/// Implementation of instruction setters for fuzzing
///
/// Provides methods to:
/// - Set instruction data during fuzzing
/// - Configure instruction accounts during fuzzing
/// - (Optional) Set remaining accounts during fuzzing
///
/// Docs: https://ackee.xyz/trident/docs/latest/start-fuzzing/writting-fuzz-test/
impl InstructionHooks for PayRequestInstruction {
    type IxAccounts = FuzzAccounts;
}
