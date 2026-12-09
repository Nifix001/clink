use anchor_lang::prelude::*;

use anchor_spl::{
    associated_token::AssociatedToken,
    token::{
        self,
        Mint,
        Token,
        TokenAccount,
        TransferChecked,
    },
};

use crate::{
    constants::*,
    error::ClinkError,
    state::{
        Config,
        Request,
        RequestStatus,
    },
};

#[derive(Accounts)]
pub struct PayRequest<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    /// CHECK: Validated through the request account.
    pub requester: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [
            REQUEST_SEED,
            requester.key().as_ref(),
            &request.request_id.to_le_bytes()
        ],
        bump = request.bump,
        has_one = requester @ ClinkError::NotRequester,
        has_one = payer @ ClinkError::NotNamedPayer
    )]
    pub request: Account<'info, Request>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = mint @ ClinkError::WrongMint
    )]
    pub config: Account<'info, Config>,

    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = payer,
        associated_token::token_program = token_program
    )]
    pub payer_ata: Account<'info, TokenAccount>,

    #[account(
        init_if_needed,
        payer = payer,
        associated_token::mint = mint,
        associated_token::authority = requester,
        associated_token::token_program = token_program
    )]
    pub requester_ata: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,

    pub associated_token_program:
        Program<'info, AssociatedToken>,

    pub system_program: Program<'info, System>,
}

impl<'info> PayRequest<'info> {
    pub fn pay_request(&mut self) -> Result<()> {
        require!(
            self.request.status == RequestStatus::Open,
            ClinkError::RequestAlreadyPaid
        );

        let amount = self.request.amount;

        let cpi_accounts = TransferChecked {
            from: self.payer_ata.to_account_info(),
            mint: self.mint.to_account_info(),
            to: self.requester_ata.to_account_info(),
            authority: self.payer.to_account_info(),
        };

        let cpi_ctx = CpiContext::new(
            self.token_program.to_account_info(),
            cpi_accounts,
        );

        token::transfer_checked(
            cpi_ctx,
            amount,
            self.mint.decimals,
        )?;

        self.request.status = RequestStatus::Paid;

        msg!("Payment request settled");
        msg!("Request ID: {}", self.request.request_id);
        msg!("Amount: {}", amount);

        Ok(())
    }
}