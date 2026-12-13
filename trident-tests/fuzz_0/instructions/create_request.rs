use crate::fuzz_accounts::FuzzAccounts;
use crate::types::*;
use borsh::{BorshDeserialize, BorshSerialize};
use trident_fuzz::fuzzing::*;

#[derive(TridentInstruction, Default)]
#[program_id("8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ")]
#[discriminator([219u8, 191u8, 93u8, 237u8, 18u8, 44u8, 42u8, 84u8])]
pub struct CreateRequestInstruction {
    pub accounts: CreateRequestInstructionAccounts,
    pub data: CreateRequestInstructionData,
}

/// Instruction Accounts
#[derive(Debug, Clone, TridentAccounts, Default)]
#[instruction_data(CreateRequestInstructionData)]
#[storage(FuzzAccounts)]
pub struct CreateRequestInstructionAccounts {
    #[account(mut, signer)]
    pub requester: TridentAccount,

    pub payer: TridentAccount,

    #[account(mut)]
    pub counter: TridentAccount,

    #[account(mut)]
    pub request: TridentAccount,

    #[account(address = "11111111111111111111111111111111")]
    pub system_program: TridentAccount,
}

/// Instruction Data
#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct CreateRequestInstructionData {
    pub request_id: u64,

    pub amount: u64,
}

/// Implementation of instruction setters for fuzzing
///
/// Provides methods to:
/// - Set instruction data during fuzzing
/// - Configure instruction accounts during fuzzing
/// - (Optional) Set remaining accounts during fuzzing
///
/// Docs: https://ackee.xyz/trident/docs/latest/start-fuzzing/writting-fuzz-test/
impl InstructionHooks for CreateRequestInstruction {
    type IxAccounts = FuzzAccounts;
}
