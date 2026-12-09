use anchor_lang::prelude::*;
use anchor_spl::token::Mint;

use crate::{
    constants::*,
    error::ClinkError,
    state::Config,
};

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(
        mut,
        address = DEPLOYER @ ClinkError::NotDeployer
    )]
    pub deployer: Signer<'info>,

    #[account(
        init,
        payer = deployer,
        seeds = [CONFIG_SEED],
        bump,
        space = 8 + Config::INIT_SPACE
    )]
    pub config: Account<'info, Config>,

    pub mint: Account<'info, Mint>,

    pub system_program: Program<'info, System>,
}

impl<'info> InitializeConfig<'info> {
    pub fn initialize_config(
        &mut self,
        bumps: &InitializeConfigBumps,
    ) -> Result<()> {
        self.config.set_inner(Config {
            mint: self.mint.key(),
            bump: bumps.config,
        });

        msg!("Clink initialized successfully");
        msg!("Accepted mint: {}", self.mint.key());

        Ok(())
    }
}