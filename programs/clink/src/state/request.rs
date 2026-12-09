use anchor_lang::prelude::*;

#[derive(
    AnchorSerialize,
    AnchorDeserialize,
    Clone,
    Copy,
    PartialEq,
    Eq,
    InitSpace
)]
pub enum RequestStatus {
    Open,
    Paid,
}

#[account]
#[derive(InitSpace)]
pub struct Request {
    pub requester: Pubkey,
    pub payer: Pubkey,
    pub request_id: u64,
    pub amount: u64,
    pub status: RequestStatus,
    pub bump: u8,
}
