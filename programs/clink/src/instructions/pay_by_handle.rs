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
    state::{Config, Handle},
};

#[derive(Accounts)]
#[instruction(handle: String)]
pub struct PayByHandle<'info> {
    #[account(mut)]
    pub sender: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = mint @ ClinkError::WrongMint
    )]
    pub config: Account<'info, Config>,

    #[account(
        seeds = [
            HANDLE_SEED,
            handle.as_bytes()
        ],
        bump = handle_account.bump
    )]
    pub handle_account: Account<'info, Handle>,

    /// CHECK: Validated against the registered handle owner.
    #[account(address = handle_account.owner)]
    pub recipient: UncheckedAccount<'info>,

    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = sender,
        associated_token::token_program = token_program
    )]
    pub sender_ata: Account<'info, TokenAccount>,

    #[account(
        init_if_needed,
        payer = sender,
        associated_token::mint = mint,
        associated_token::authority = recipient,
        associated_token::token_program = token_program
    )]
    pub recipient_ata: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,

    pub associated_token_program:
        Program<'info, AssociatedToken>,

    pub system_program: Program<'info, System>,
}

impl<'info> PayByHandle<'info> {
    pub fn pay_by_handle(
        &mut self,
        handle: String,
        amount: u64,
    ) -> Result<()> {
        require!(
            amount > 0,
            ClinkError::ZeroAmount
        );

        require_keys_neq!(
            self.sender.key(),
            self.recipient.key(),
            ClinkError::SelfPayment
        );

        let cpi_accounts = TransferChecked {
            from: self.sender_ata.to_account_info(),
            mint: self.mint.to_account_info(),
            to: self.recipient_ata.to_account_info(),
            authority: self.sender.to_account_info(),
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

        msg!("Payment successful");
        msg!("Recipient handle: {}", handle);
        msg!("Recipient: {}", self.recipient.key());
        msg!("Amount: {}", amount);

        Ok(())
    }
}