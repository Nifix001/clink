use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::ClinkError,
    state::{
        Request,
        RequestCounter,
        RequestStatus,
    },
};

#[derive(Accounts)]
#[instruction(request_id: u64)]
pub struct CreateRequest<'info> {
    #[account(mut)]
    pub requester: Signer<'info>,

    /// CHECK: Only the designated payer's public key
    /// is needed during request creation.
    pub payer: UncheckedAccount<'info>,

    #[account(
        init_if_needed,
        payer = requester,
        seeds = [
            REQUEST_COUNTER_SEED,
            requester.key().as_ref()
        ],
        bump,
        space = 8 + RequestCounter::INIT_SPACE
    )]
    pub counter: Account<'info, RequestCounter>,

    #[account(
        init,
        payer = requester,
        seeds = [
            REQUEST_SEED,
            requester.key().as_ref(),
            &request_id.to_le_bytes()
        ],
        bump,
        space = 8 + Request::INIT_SPACE
    )]
    pub request: Account<'info, Request>,

    pub system_program: Program<'info, System>,
}

impl<'info> CreateRequest<'info> {
    pub fn create_request(
        &mut self,
        request_id: u64,
        amount: u64,
        bumps: &CreateRequestBumps,
    ) -> Result<()> {
        require!(
            amount > 0,
            ClinkError::ZeroAmount
        );

        let requester = self.requester.key();
        let payer = self.payer.key();

        require_keys_neq!(
            requester,
            payer,
            ClinkError::SelfRequest
        );

        require!(
            request_id == self.counter.next_request_id,
            ClinkError::InvalidRequestId
        );

        let next_request_id = request_id
            .checked_add(1)
            .ok_or(ClinkError::Overflow)?;

        self.counter.set_inner(RequestCounter {
            requester,
            next_request_id,
            bump: bumps.counter,
        });

        self.request.set_inner(Request {
            requester,
            payer,
            request_id,
            amount,
            status: RequestStatus::Open,
            bump: bumps.request,
        });

        msg!("Payment request created");
        msg!("Request ID: {}", request_id);
        msg!("Amount: {}", amount);
        msg!("Payer: {}", payer);

        Ok(())
    }
}