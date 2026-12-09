use anchor_lang::prelude::*;

#[error_code]
pub enum ClinkError {
    // Configuration errors

    #[msg("Only the authorized deployer can initialize Clink")]
    NotDeployer,

    #[msg("The supplied token mint is not supported by Clink")]
    WrongMint,

    // Handle errors

    #[msg("Handle must contain 3 to 16 lowercase letters, digits or underscores")]
    InvalidHandle,

    // Payment errors

    #[msg("Amount must be greater than zero")]
    ZeroAmount,

    #[msg("You cannot send a payment to yourself")]
    SelfPayment,

    // Payment request errors

    #[msg("You cannot create a payment request for yourself")]
    SelfRequest,

    #[msg("Invalid request ID. Use the next available request ID")]
    InvalidRequestId,

    #[msg("This request has already been paid")]
    RequestAlreadyPaid,

    #[msg("Only the designated payer can pay this request")]
    NotNamedPayer,

    #[msg("Only the requester can perform this action")]
    NotRequester,

    // Savings circle errors

    #[msg("A savings circle must contain between 2 and 10 members")]
    InvalidMemberCount,

    #[msg("Duplicate members are not allowed")]
    DuplicateMember,

    #[msg("Round duration must be between 30 and 365 days")]
    InvalidRoundLength,

    #[msg("You are not a member of this savings circle")]
    NotAMember,

    #[msg("You have already contributed to this round")]
    AlreadyPaid,

    #[msg("The current round has ended")]
    RoundEnded,

    #[msg("The current round has not ended")]
    RoundNotEnded,

    #[msg("It is not your turn to claim the pot")]
    NotYourTurn,

    #[msg("Not all members have contributed")]
    RoundIncomplete,

    #[msg("All members have contributed. Refunds are not allowed")]
    RoundComplete,

    #[msg("You have no contribution to reclaim")]
    NotPaid,

    #[msg("This savings circle has already been completed")]
    CircleCompleted,

    #[msg("Arithmetic overflow occurred")]
    Overflow,

    #[msg("The vault does not contain sufficient accounted funds")]
    InvalidVaultBalance,
}