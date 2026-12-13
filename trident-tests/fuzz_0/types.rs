use borsh::{BorshDeserialize, BorshSerialize};
use trident_fuzz::fuzzing::*;

/// File containing all custom types which can be used
/// in transactions and instructions or invariant checks.
///
/// You can define your own custom types here.

#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct Circle {
    pub organiser: TridentPubkey,

    pub circle_id: u64,

    pub mint: TridentPubkey,

    pub contribution: u64,

    pub members: [TridentPubkey; 10],

    pub member_count: u8,

    pub paid: [bool; 10],

    pub round: u8,

    pub round_length: i64,

    pub round_ends_at: i64,

    pub status: CircleStatus,

    pub bump: u8,
}

#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub enum CircleStatus {
    #[default]
    Active,

    Completed,
}

#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct Config {
    pub mint: TridentPubkey,

    pub bump: u8,
}

#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct Handle {
    pub owner: TridentPubkey,

    pub bump: u8,
}

#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct Profile {
    pub owner: TridentPubkey,

    pub handle: [u8; 16],

    pub handle_len: u8,

    pub bump: u8,
}

#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct Request {
    pub requester: TridentPubkey,

    pub payer: TridentPubkey,

    pub request_id: u64,

    pub amount: u64,

    pub status: RequestStatus,

    pub bump: u8,
}

#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct RequestCounter {
    pub requester: TridentPubkey,

    pub next_request_id: u64,

    pub bump: u8,
}

#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub enum RequestStatus {
    #[default]
    Open,

    Paid,
}
