#![allow(unused_imports)]
#![allow(dead_code)]

use borsh::BorshDeserialize;
use solana_sdk::{
    account::ReadableAccount,
    pubkey::Pubkey,
    system_program,
};

use fuzz_accounts::*;
use instructions::*;
use trident_fuzz::fuzzing::*;
use types::*;

mod fuzz_accounts;
mod instructions;
mod transactions;
mod types;

pub use transactions::*;

const PROGRAM_ID: Pubkey = solana_sdk::pubkey!(
    "8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ"
);

#[derive(FuzzTestMethods)]
struct FuzzTest {
    trident: Trident,
    fuzz_accounts: FuzzAccounts,
}

#[flow_executor]
impl FuzzTest {
    fn new() -> Self {
        Self {
            trident: Trident::default(),
            fuzz_accounts: FuzzAccounts::default(),
        }
    }

    #[init]
    fn start(&mut self) {
        self.fuzz_accounts = FuzzAccounts::default();

    let program_account = self.trident
        .get_client()
        .get_account(&PROGRAM_ID);

    assert!(
        program_account.executable(),
        "Clink program was not loaded into Trident SVM"
    );
    }

    // REQ-47: Handle uniqueness
    #[flow]
    fn fuzz_handle_uniqueness(&mut self) {
        let alice = self.trident.gen_pubkey();
        let bob = self.trident.gen_pubkey();

        assert_ne!(alice, bob);

        self.trident.airdrop(&alice, 10_000_000_000);
        self.trident.airdrop(&bob, 10_000_000_000);

        let suffix = self.trident.gen_range(
            0..1_000_000_000u64
        );

        let handle = format!("user{}", suffix);

        let (handle_pda, _) = Pubkey::find_program_address(
            &[b"handle", handle.as_bytes()],
            &PROGRAM_ID,
        );

        let (alice_profile, _) = Pubkey::find_program_address(
            &[b"profile", alice.as_ref()],
            &PROGRAM_ID,
        );

        let (bob_profile, _) = Pubkey::find_program_address(
            &[b"profile", bob.as_ref()],
            &PROGRAM_ID,
        );

        // Skip handles already registered in this iteration.
        let existing = self.trident
            .get_client()
            .get_account(&handle_pda);

        if existing.owner() == &PROGRAM_ID {
            return;
        }

        // Alice registers the handle.
        let mut tx = RegisterHandleTransaction::default();

        tx.instruction.data.handle = handle.clone();

        tx.instruction.accounts.user
            .set_account_meta(alice, true, true);

        tx.instruction.accounts.profile
            .set_account_meta(alice_profile, false, true);

        tx.instruction.accounts.handle_account
            .set_account_meta(handle_pda, false, true);

        tx.instruction.accounts.system_program
            .set_account_meta(
                system_program::ID,
                false,
                false,
            );

        self.trident.execute_transaction(
            &mut tx,
            Some("register_valid_handle"),
        );

        // Verify that the registration actually succeeded.
        let registered = self.trident
            .get_client()
            .get_account(&handle_pda);

        assert_eq!(
            registered.owner(),
            &PROGRAM_ID,
            "Handle registration failed"
        );

        assert!(registered.data().len() > 8);

        let mut data = &registered.data()[8..];

        let registered_handle = Handle::deserialize(
            &mut data
        ).expect("Unable to deserialize handle");

        assert_eq!(
            registered_handle.owner.get_pubkey(),
            alice,
            "Incorrect handle owner"
        );

        // Bob attempts to register the same handle.
        let mut duplicate = RegisterHandleTransaction::default();

        duplicate.instruction.data.handle = handle.clone();

        duplicate.instruction.accounts.user
            .set_account_meta(bob, true, true);

        duplicate.instruction.accounts.profile
            .set_account_meta(bob_profile, false, true);

        duplicate.instruction.accounts.handle_account
            .set_account_meta(handle_pda, false, true);

        duplicate.instruction.accounts.system_program
            .set_account_meta(
                system_program::ID,
                false,
                false,
            );

        self.trident.execute_transaction(
            &mut duplicate,
            Some("register_duplicate_handle"),
        );

        // The original handle must remain unchanged.
        let after = self.trident
            .get_client()
            .get_account(&handle_pda);

        assert_eq!(after.owner(), &PROGRAM_ID);

        assert_eq!(
            registered.data(),
            after.data(),
            "REQ-47 violated: handle account changed"
        );

        // Failed registration must not create Bob's profile.
        let bob_account = self.trident
            .get_client()
            .get_account(&bob_profile);

        assert_ne!(
            bob_account.owner(),
            &PROGRAM_ID,
            "Duplicate registration created a profile"
        );

        // Verify Alice's profile.
        let profile_account = self.trident
            .get_client()
            .get_account(&alice_profile);

        assert_eq!(
            profile_account.owner(),
            &PROGRAM_ID
        );

        let mut profile_data = &profile_account.data()[8..];

        let profile = Profile::deserialize(
            &mut profile_data
        ).expect("Unable to deserialize profile");

        assert_eq!(
            profile.owner.get_pubkey(),
            alice
        );

        assert_eq!(
            profile.handle_len as usize,
            handle.len()
        );

        assert_eq!(
            &profile.handle[..handle.len()],
            handle.as_bytes()
        );
    }

    // REQ-04: Handle format validation
    #[flow]
    fn fuzz_handle_validation(&mut self) {
        let user = self.trident.gen_pubkey();

        self.trident.airdrop(&user, 10_000_000_000);

        let suffix = self.trident.gen_range(0..1_000_000u64);
        let choice = self.trident.gen_range(0..6u8);

        let handle = match choice {
            0 => String::from("ab"),
            1 => format!("USER{}", suffix),
            2 => format!("user-{}", suffix),
            3 => format!("user {}", suffix),
            4 => format!("user@{}", suffix),
            _ => String::from("abcdefghijklmnopq"),
        };

        let (profile_pda, _) = Pubkey::find_program_address(
            &[b"profile", user.as_ref()],
            &PROGRAM_ID,
        );

        let (handle_pda, _) = Pubkey::find_program_address(
            &[b"handle", handle.as_bytes()],
            &PROGRAM_ID,
        );

        let mut tx = RegisterHandleTransaction::default();

        tx.instruction.data.handle = handle;

        tx.instruction.accounts.user
            .set_account_meta(user, true, true);

        tx.instruction.accounts.profile
            .set_account_meta(profile_pda, false, true);

        tx.instruction.accounts.handle_account
            .set_account_meta(handle_pda, false, true);

        tx.instruction.accounts.system_program
            .set_account_meta(
                system_program::ID,
                false,
                false,
            );

        self.trident.execute_transaction(
            &mut tx,
            Some("register_invalid_handle"),
        );

        let profile = self.trident
            .get_client()
            .get_account(&profile_pda);

        let handle_account = self.trident
            .get_client()
            .get_account(&handle_pda);

        assert_ne!(
            profile.owner(),
            &PROGRAM_ID,
            "Invalid handle created a profile"
        );

        assert_ne!(
            handle_account.owner(),
            &PROGRAM_ID,
            "Invalid handle was registered"
        );
    }

    #[end]
    fn end(&mut self) {}
}

fn main() {
    FuzzTest::fuzz(1, 5);
}