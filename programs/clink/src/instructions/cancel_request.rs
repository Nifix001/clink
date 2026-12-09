use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::ClinkError,
    state::{Request, RequestStatus},
};

#[derive(Accounts)]
pub struct CancelRequest<'info> {
    #[account(mut)]
    pub requester: Signer<'info>,

    #[account(
        mut,
        close = requester,
        seeds = [
            REQUEST_SEED,
            requester.key().as_ref(),
            &request.request_id.to_le_bytes()
        ],
        bump = request.bump,
        has_one = requester @ ClinkError::NotRequester
    )]
    pub request: Account<'info, Request>,
}

impl<'info> CancelRequest<'info> {
    pub fn cancel_request(&mut self) -> Result<()> {
        require!(
            self.request.status == RequestStatus::Open,
            ClinkError::RequestAlreadyPaid
        );

        msg!(
            "Request {} cancelled successfully",
            self.request.request_id
        );

        Ok(())
    }
}