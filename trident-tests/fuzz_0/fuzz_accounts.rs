use trident_fuzz::fuzzing::*;

/// FuzzAccounts contains all available accounts
///
/// You can create your own accounts by adding new fields to the struct.
///
/// Docs: https://ackee.xyz/trident/docs/latest/trident-api-macro/trident-types/fuzz-accounts/
#[derive(Default)]
pub struct FuzzAccounts {
    pub system_program: AccountsStorage,

    pub deployer: AccountsStorage,

    pub circle_vault: AccountsStorage,

    pub user: AccountsStorage,

    pub payer_ata: AccountsStorage,

    pub request: AccountsStorage,

    pub member_ata: AccountsStorage,

    pub token_program: AccountsStorage,

    pub config: AccountsStorage,

    pub sender_ata: AccountsStorage,

    pub handle_account: AccountsStorage,

    pub member: AccountsStorage,

    pub circle: AccountsStorage,

    pub associated_token_program: AccountsStorage,

    pub payer: AccountsStorage,

    pub sender: AccountsStorage,

    pub mint: AccountsStorage,

    pub recipient: AccountsStorage,

    pub profile: AccountsStorage,

    pub recipient_ata: AccountsStorage,

    pub organiser: AccountsStorage,

    pub requester: AccountsStorage,

    pub counter: AccountsStorage,

    pub requester_ata: AccountsStorage,
}
