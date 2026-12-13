use crate::fuzz_accounts::FuzzAccounts;
use crate::types::*;
use borsh::{BorshDeserialize, BorshSerialize};
use trident_fuzz::fuzzing::*;

#[derive(TridentInstruction, Default)]
#[program_id("8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ")]
#[discriminator([65u8, 196u8, 177u8, 247u8, 83u8, 151u8, 33u8, 130u8])]
pub struct CancelRequestInstruction {
    pub accounts: CancelRequestInstructionAccounts,
    pub data: CancelRequestInstructionData,
}

/// Instruction Accounts
#[derive(Debug, Clone, TridentAccounts, Default)]
#[instruction_data(CancelRequestInstructionData)]
#[storage(FuzzAccounts)]
pub struct CancelRequestInstructionAccounts {
    #[account(mut, signer)]
    pub requester: TridentAccount,

    #[account(mut)]
    pub request: TridentAccount,
}

/// Instruction Data
#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct CancelRequestInstructionData {}

/// Implementation of instruction setters for fuzzing
///
/// Provides methods to:
/// - Set instruction data during fuzzing
/// - Configure instruction accounts during fuzzing
/// - (Optional) Set remaining accounts during fuzzing
///
/// Docs: https://ackee.xyz/trident/docs/latest/start-fuzzing/writting-fuzz-test/
impl InstructionHooks for CancelRequestInstruction {
    type IxAccounts = FuzzAccounts;
}
