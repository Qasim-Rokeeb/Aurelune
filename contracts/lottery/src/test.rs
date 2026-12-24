#![cfg(test)]
//! Unit tests against a mock Blend pool that mimics bToken accounting
//! (supply: floor, withdraw: ceil, capped at the position).

extern crate std;

use super::*;
use crate::blend::{Positions, Reserve, ReserveConfig, ReserveData, Request, RATE_SCALAR};
use soroban_sdk::{
    contract, contractimpl, Bytes, BytesN, IntoVal, Val,
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    Address, Env, Map, Vec,
};

#[contracttype]
#[derive(Clone)]
enum MockKey {
    Token,
    BRate,
    Positions(Address),
    Enabled,
}

#[contract]
pub struct MockPool;

#[contractimpl]
impl MockPool {
    pub fn __constructor(env: Env, token: Address) {
        env.storage().instance().set(&MockKey::Token, &token);
        env.storage().instance().set(&MockKey::BRate, &RATE_SCALAR);
        env.storage().instance().set(&MockKey::Enabled, &true);
    }

    pub fn set_b_rate(env: Env, rate: i128) {
        env.storage().instance().set(&MockKey::BRate, &rate);
    }

    pub fn set_enabled(env: Env, enabled: bool) {
        env.storage().instance().set(&MockKey::Enabled, &enabled);
    }

    pub fn get_reserve(env: Env, asset: Address) -> Reserve {
        let b_rate: i128 = env.storage().instance().get(&MockKey::BRate).unwrap();
        let enabled: bool = env.storage().instance().get(&MockKey::Enabled).unwrap();
        Reserve {
            asset,
            config: ReserveConfig {
                index: 3,
                decimals: 7,
                c_factor: 0,
                l_factor: 0,
                util: 0,
                max_util: 0,
                r_base: 0,
                r_one: 0,
                r_two: 0,
                r_three: 0,
                reactivity: 0,
                supply_cap: i128::MAX,
                enabled,
            },
            data: ReserveData {
                d_rate: RATE_SCALAR,
                b_rate,
                ir_mod: 0,
                b_supply: 0,
                d_supply: 0,
                backstop_credit: 0,
                last_time: 0,
            },
            scalar: 10_000_000,
        }
    }

    pub fn get_positions(env: Env, address: Address) -> Positions {
        env.storage()
            .persistent()
            .get(&MockKey::Positions(address))
            .unwrap_or(Positions {
                liabilities: Map::new(&env),
                collateral: Map::new(&env),
                supply: Map::new(&env),
            })
    }

    pub fn submit(
        env: Env,
        from: Address,
        spender: Address,
        to: Address,
        requests: Vec<Request>,
    ) -> Positions {
        spender.require_auth();
        let token_addr: Address = env.storage().instance().get(&MockKey::Token).unwrap();
        let token = TokenClient::new(&env, &token_addr);
        let b_rate: i128 = env.storage().instance().get(&MockKey::BRate).unwrap();
        let this = env.current_contract_address();
        let mut positions = Self::get_positions(env.clone(), from.clone());
        let mut b_tokens = positions.supply.get(3).unwrap_or(0);

        for r in requests.iter() {
            match r.request_type {
                0 => {
                    token.transfer(&spender, &this, &r.amount);
                    b_tokens += r.amount * RATE_SCALAR / b_rate;
                }
                1 => {
                    let value = b_tokens * b_rate / RATE_SCALAR;
                    let (amount, burn) = if r.amount >= value {
                        (value, b_tokens)
                    } else {
                        // ceil
                        (r.amount, (r.amount * RATE_SCALAR + b_rate - 1) / b_rate)
                    };
                    b_tokens -= burn;
                    token.transfer(&this, &to, &amount);
                }
                _ => panic!("unsupported request"),
            }
        }
        positions.supply.set(3, b_tokens);
        env.storage()
            .persistent()
            .set(&MockKey::Positions(from), &positions);
        positions
    }
}

struct Setup<'a> {
    env: Env,
    admin: Address,
    keeper: Address,
    usdc: TokenClient<'a>,
    pool: MockPoolClient<'a>,
    lottery: NoLossLotteryClient<'a>,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000);

    let admin = Address::generate(&env);
    let keeper = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let usdc_addr = sac.address();
    let pool_addr = env.register(MockPool, (usdc_addr.clone(),));
    let lottery_addr = env.register(
        NoLossLottery,
        (admin.clone(), usdc_addr.clone(), pool_addr.clone(), 100_u64, keeper.clone()),
    );

    Setup {
        usdc: TokenClient::new(&env, &usdc_addr),
        pool: MockPoolClient::new(&env, &pool_addr),
        lottery: NoLossLotteryClient::new(&env, &lottery_addr),
        admin,
        keeper,
        env,
    }
}

fn fund(s: &Setup, amount: i128) -> Address {
    let user = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &s.usdc.address).mint(&user, &amount);
    user
}

/// Simulate Blend interest: raise the bRate and put the matching tokens into the pool.
fn accrue_yield(s: &Setup, new_b_rate: i128, extra_tokens: i128) {
    s.pool.set_b_rate(&new_b_rate);
    StellarAssetClient::new(&s.env, &s.usdc.address).mint(&s.pool.address, &extra_tokens);
}

const USDC: i128 = 10_000_000; // 1 USDC with 7 decimals

/// Commit to `[byte; 32]` as the draw secret and return it.
fn commit(s: &Setup, byte: u8) -> BytesN<32> {
    let secret = BytesN::from_array(&s.env, &[byte; 32]);
    let hash = s.env.crypto().sha256(&Bytes::from(secret.clone())).to_bytes();
    s.lottery.commit_draw(&hash);
    secret
}

#[test]
fn deposit_then_withdraw_returns_principal() {
    let s = setup();
    let user = fund(&s, 100 * USDC);

    s.lottery.deposit(&user, &(40 * USDC));
    assert_eq!(s.lottery.balance_of(&user), 40 * USDC);
    assert_eq!(s.lottery.total_principal(), 40 * USDC);
    assert_eq!(s.usdc.balance(&user), 60 * USDC);
    assert_eq!(s.usdc.balance(&s.pool.address), 40 * USDC);
    assert_eq!(s.lottery.depositors().len(), 1);

    s.lottery.withdraw(&user, &(40 * USDC));
    assert_eq!(s.lottery.balance_of(&user), 0);
    assert_eq!(s.lottery.total_principal(), 0);
    assert_eq!(s.usdc.balance(&user), 100 * USDC);
    assert_eq!(s.lottery.depositors().len(), 0);
}

#[test]
fn no_yield_means_no_prize() {
    let s = setup();
    let user = fund(&s, 100 * USDC);
    s.lottery.deposit(&user, &(100 * USDC));

    assert_eq!(s.lottery.prize_pot(), 0);
    assert_eq!(s.lottery.try_draw(&None), Err(Ok(Error::DrawNotReady)));
    s.env.ledger().set_timestamp(2_000);
    assert_eq!(s.lottery.try_draw(&None), Err(Ok(Error::NoPrize)));
}

#[test]
fn draw_pays_only_yield_and_principal_stays_withdrawable() {
    let s = setup();
    let alice = fund(&s, 100 * USDC);
    let bob = fund(&s, 300 * USDC);
    s.lottery.deposit(&alice, &(100 * USDC));
    s.lottery.deposit(&bob, &(300 * USDC));

    // 10% interest on 400 USDC = 40 USDC.
    accrue_yield(&s, 1_100_000_000_000, 40 * USDC);
    let pot = s.lottery.prize_pot();
    assert_eq!(pot, 40 * USDC - PRIZE_BUFFER);

    s.env.ledger().set_timestamp(1_000 + 100);
    let secret = commit(&s, 7);
    let winner = s.lottery.draw(&Some(secret));
    assert!(winner == alice || winner == bob);
    assert_eq!(s.lottery.round(), 1);
    let result = s.lottery.round_result(&1).unwrap();
    assert_eq!(result.winner, winner);
    assert_eq!(result.amount, pot);
    // Winner received the prize on top of whatever they hold in their wallet.
    let winner_wallet = s.usdc.balance(&winner);
    assert_eq!(winner_wallet, pot);

    // Principal is untouched and the pot is empty again.
    assert_eq!(s.lottery.total_principal(), 400 * USDC);
    assert_eq!(s.lottery.prize_pot(), 0);

    // Everyone can still withdraw their full principal.
    s.lottery.withdraw(&alice, &(100 * USDC));
    s.lottery.withdraw(&bob, &(300 * USDC));
    let alice_total = s.usdc.balance(&alice);
    let bob_total = s.usdc.balance(&bob);
    let prize_total = alice_total + bob_total - 400 * USDC;
    assert_eq!(prize_total, pot);
    assert_eq!(s.lottery.total_principal(), 0);
}

#[test]
fn sole_depositor_always_wins() {
    let s = setup();
    let user = fund(&s, 50 * USDC);
    s.lottery.deposit(&user, &(50 * USDC));
    accrue_yield(&s, 1_050_000_000_000, 25 * USDC / 10);
    s.env.ledger().set_timestamp(5_000);
    assert_eq!(s.lottery.draw(&None), user);
}

#[test]
fn draw_respects_interval_and_resets_it() {
    let s = setup();
    let user = fund(&s, 100 * USDC);
    s.lottery.deposit(&user, &(100 * USDC));
    accrue_yield(&s, 1_100_000_000_000, 10 * USDC);

    assert_eq!(s.lottery.next_draw_time(), 1_100);
    s.env.ledger().set_timestamp(1_099);
    assert_eq!(s.lottery.try_draw(&None), Err(Ok(Error::DrawNotReady)));
    s.env.ledger().set_timestamp(1_100);
    let secret = commit(&s, 1);
    s.lottery.draw(&Some(secret));
    assert_eq!(s.lottery.next_draw_time(), 1_200);

    accrue_yield(&s, 1_200_000_000_000, 10 * USDC);
    assert_eq!(s.lottery.try_draw(&None), Err(Ok(Error::DrawNotReady)));
}

#[test]
fn pause_blocks_deposits_and_draws_but_not_withdrawals() {
    let s = setup();
    let user = fund(&s, 100 * USDC);
    s.lottery.deposit(&user, &(50 * USDC));
    s.lottery.set_paused(&true);
    assert!(s.lottery.is_paused());

    assert_eq!(s.lottery.try_deposit(&user, &(10 * USDC)), Err(Ok(Error::Paused)));
    accrue_yield(&s, 1_100_000_000_000, 5 * USDC);
    s.env.ledger().set_timestamp(2_000);
    assert_eq!(s.lottery.try_draw(&None), Err(Ok(Error::Paused)));

    s.lottery.withdraw(&user, &(50 * USDC));
    assert_eq!(s.usdc.balance(&user), 100 * USDC);

    s.lottery.set_paused(&false);
    s.lottery.deposit(&user, &(10 * USDC));
}

#[test]
fn invalid_amounts_are_rejected() {
    let s = setup();
    let user = fund(&s, 100 * USDC);
    assert_eq!(s.lottery.try_deposit(&user, &0), Err(Ok(Error::InvalidAmount)));
    assert_eq!(s.lottery.try_deposit(&user, &-5), Err(Ok(Error::InvalidAmount)));
    s.lottery.deposit(&user, &(10 * USDC));
    assert_eq!(
        s.lottery.try_withdraw(&user, &(11 * USDC)),
        Err(Ok(Error::InsufficientBalance))
    );
    assert_eq!(s.lottery.try_withdraw(&user, &0), Err(Ok(Error::InvalidAmount)));
}

#[test]
fn partial_withdraw_keeps_user_in_the_draw() {
    let s = setup();
    let user = fund(&s, 100 * USDC);
    s.lottery.deposit(&user, &(100 * USDC));
    s.lottery.withdraw(&user, &(30 * USDC));
    assert_eq!(s.lottery.balance_of(&user), 70 * USDC);
    assert_eq!(s.lottery.depositors().len(), 1);
    s.lottery.deposit(&user, &(5 * USDC));
    assert_eq!(s.lottery.depositors().len(), 1);
}

#[test]
#[should_panic]
fn constructor_rejects_disabled_reserve() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let usdc = env.register_stellar_asset_contract_v2(admin.clone()).address();
    let pool = env.register(MockPool, (usdc.clone(),));
    MockPoolClient::new(&env, &pool).set_enabled(&false);
    let keeper = Address::generate(&env);
    env.register(NoLossLottery, (admin, usdc, pool, 100_u64, keeper));
}

#[test]
fn rounding_never_lets_the_pot_eat_principal() {
    let s = setup();
    let a = fund(&s, 1_001 * USDC);
    s.lottery.deposit(&a, &(1_000 * USDC + 7));
    // Awkward rate so bToken conversions round.
    accrue_yield(&s, 1_000_000_033_333, 1);
    s.env.ledger().set_timestamp(9_000);
    let pot = s.lottery.prize_pot();
    if pot > 0 {
        s.lottery.draw(&None);
    }
    // Principal must still be fully withdrawable.
    s.lottery.withdraw(&a, &(1_000 * USDC + 7));
    assert_eq!(s.lottery.total_principal(), 0);
}

#[test]
fn commit_draw_requires_keeper_auth() {
    let s = setup();
    commit(&s, 3);
    let auths = s.env.auths();
    assert_eq!(auths.last().unwrap().0, s.keeper);
}

fn funded_round(s: &Setup) -> (Address, Address) {
    let alice = fund(s, 100 * USDC);
    let bob = fund(s, 300 * USDC);
    s.lottery.deposit(&alice, &(100 * USDC));
    s.lottery.deposit(&bob, &(300 * USDC));
    accrue_yield(s, 1_100_000_000_000, 40 * USDC);
    (alice, bob)
}

#[test]
fn committed_reveal_settles_when_due_and_is_recorded() {
    let s = setup();
    funded_round(&s);
    let secret = commit(&s, 9);
    assert!(s.lottery.commitment().is_some());
    s.env.ledger().set_timestamp(1_100); // exactly due, well inside the grace window
    s.lottery.draw(&Some(secret));
    assert!(s.lottery.round_result(&1).unwrap().committed);
    // Commitment is single use.
    assert!(s.lottery.commitment().is_none());
}

#[test]
fn draw_does_not_need_admin_auth() {
    let s = setup();
    funded_round(&s);
    let secret = commit(&s, 4);
    s.env.ledger().set_timestamp(1_100);
    // Forget the commit's mocked auth, then draw: the call must record no admin auth.
    s.lottery.draw(&Some(secret));
    assert!(s.env.auths().is_empty());
}

#[test]
fn wrong_or_missing_commitment_is_rejected() {
    let s = setup();
    funded_round(&s);
    s.env.ledger().set_timestamp(1_100);
    let secret = BytesN::from_array(&s.env, &[5; 32]);
    // Nothing committed yet.
    assert_eq!(s.lottery.try_draw(&Some(secret.clone())), Err(Ok(Error::BadReveal)));
    commit(&s, 6);
    // Committed to [6;32] but revealing [5;32].
    assert_eq!(s.lottery.try_draw(&Some(secret)), Err(Ok(Error::BadReveal)));
    assert_eq!(s.lottery.round(), 0);
}

#[test]
fn fallback_needs_the_grace_period_then_anyone_can_settle() {
    let s = setup();
    funded_round(&s);
    commit(&s, 8); // admin commits but never reveals
    s.env.ledger().set_timestamp(1_100);
    assert_eq!(s.lottery.try_draw(&None), Err(Ok(Error::RevealPending)));
    s.env.ledger().set_timestamp(1_100 + 599);
    assert_eq!(s.lottery.try_draw(&None), Err(Ok(Error::RevealPending)));
    s.env.ledger().set_timestamp(1_100 + 600);
    s.lottery.draw(&None);
    assert!(!s.lottery.round_result(&1).unwrap().committed);
    // The unrevealed commitment is cleared so it cannot be used next round.
    assert!(s.lottery.commitment().is_none());
}

#[test]
fn fallback_grace_is_adjustable() {
    let s = setup();
    funded_round(&s);
    s.lottery.set_fallback_grace(&60);
    assert_eq!(s.lottery.fallback_grace(), 60);
    s.env.ledger().set_timestamp(1_159);
    assert_eq!(s.lottery.try_draw(&None), Err(Ok(Error::RevealPending)));
    s.env.ledger().set_timestamp(1_160);
    s.lottery.draw(&None);
}

#[test]
fn committed_draw_still_pays_only_the_pot() {
    let s = setup();
    let (alice, bob) = funded_round(&s);
    let pot = s.lottery.prize_pot();
    let secret = commit(&s, 2);
    s.env.ledger().set_timestamp(1_100);
    let winner = s.lottery.draw(&Some(secret));
    assert!(winner == alice || winner == bob);
    assert_eq!(s.usdc.balance(&winner), pot);
    assert_eq!(s.lottery.total_principal(), 400 * USDC);
    assert_eq!(s.lottery.prize_pot(), 0);
}

#[test]
fn deposit_cap_blocks_new_deposits_but_never_withdrawals() {
    let s = setup();
    let user = fund(&s, 100 * USDC);
    assert_eq!(s.lottery.deposit_cap(), i128::MAX);
    s.lottery.set_deposit_cap(&(60 * USDC));
    s.lottery.deposit(&user, &(50 * USDC));
    assert_eq!(
        s.lottery.try_deposit(&user, &(11 * USDC)),
        Err(Ok(Error::DepositCapReached))
    );
    s.lottery.deposit(&user, &(10 * USDC)); // exactly at the cap
    // Lowering the cap below current principal leaves everyone able to withdraw.
    s.lottery.set_deposit_cap(&(1 * USDC));
    s.lottery.withdraw(&user, &(60 * USDC));
    assert_eq!(s.usdc.balance(&user), 100 * USDC);
}

#[test]
fn admin_handover_is_two_step() {
    let s = setup();
    let new_admin = Address::generate(&s.env);
    assert_eq!(s.lottery.try_accept_admin(), Err(Ok(Error::NoPendingAdmin)));
    s.lottery.propose_admin(&new_admin);
    assert_eq!(s.lottery.admin(), s.admin); // not yet
    s.lottery.accept_admin();
    assert_eq!(s.env.auths().last().unwrap().0, new_admin);
    assert_eq!(s.lottery.admin(), new_admin);
    assert_eq!(s.lottery.try_accept_admin(), Err(Ok(Error::NoPendingAdmin)));
}

/// Resource measurement for `draw` as the depositor count grows. Not a pass/fail test, so it is
/// ignored by default. Run: cargo test measure_draw_resources -- --ignored --nocapture
// ---- Strict authorization tests -------------------------------------------------------------
// `setup()` mocks every auth, which hides auth mistakes. These tests clear that and grant only
// the exact authorizations a real wallet would sign.

fn only_auth<'a>(
    s: &'a Setup,
    who: &Address,
    fn_name: &'static str,
    args: Vec<Val>,
    sub: &'a [MockAuthInvoke<'a>],
) {
    s.env.mock_auths(&[MockAuth {
        address: who,
        invoke: &MockAuthInvoke {
            contract: &s.lottery.address,
            fn_name,
            args,
            sub_invokes: sub,
        },
    }]);
}

#[test]
fn deposit_needs_the_users_signature() {
    let s = setup();
    let user = fund(&s, 10 * USDC);
    s.env.mock_auths(&[]);
    assert!(s.lottery.try_deposit(&user, &USDC).is_err());
}

#[test]
fn deposit_works_with_exactly_the_two_signatures_a_wallet_produces() {
    let s = setup();
    let user = fund(&s, 10 * USDC);
    let transfer = MockAuthInvoke {
        contract: &s.usdc.address,
        fn_name: "transfer",
        args: (user.clone(), s.lottery.address.clone(), USDC).into_val(&s.env),
        sub_invokes: &[],
    };
    // The pool's own pull of the tokens is covered by the contract's pre-authorization, so no
    // user signature for it is needed. If `authorize_as_current_contract` were missing this fails.
    only_auth(&s, &user, "deposit", (user.clone(), USDC).into_val(&s.env), &[transfer]);
    s.lottery.deposit(&user, &USDC);
    assert_eq!(s.lottery.balance_of(&user), USDC);
}

#[test]
fn deposit_fails_if_the_token_transfer_is_not_signed() {
    let s = setup();
    let user = fund(&s, 10 * USDC);
    only_auth(&s, &user, "deposit", (user.clone(), USDC).into_val(&s.env), &[]);
    assert!(s.lottery.try_deposit(&user, &USDC).is_err());
    assert_eq!(s.lottery.balance_of(&user), 0);
}

#[test]
fn nobody_can_withdraw_someone_elses_deposit() {
    let s = setup();
    let victim = fund(&s, 10 * USDC);
    s.lottery.deposit(&victim, &(10 * USDC));
    let attacker = Address::generate(&s.env);
    only_auth(&s, &attacker, "withdraw", (victim.clone(), 10 * USDC).into_val(&s.env), &[]);
    assert!(s.lottery.try_withdraw(&victim, &(10 * USDC)).is_err());
    assert_eq!(s.lottery.balance_of(&victim), 10 * USDC);
}

#[test]
fn admin_functions_reject_everyone_else() {
    let s = setup();
    let attacker = Address::generate(&s.env);
    let e = &s.env;

    only_auth(&s, &attacker, "commit_draw", (BytesN::from_array(e, &[1; 32]),).into_val(e), &[]);
    assert!(s.lottery.try_commit_draw(&BytesN::from_array(e, &[1; 32])).is_err());

    only_auth(&s, &attacker, "set_paused", (true,).into_val(e), &[]);
    assert!(s.lottery.try_set_paused(&true).is_err());

    only_auth(&s, &attacker, "set_deposit_cap", (1_i128,).into_val(e), &[]);
    assert!(s.lottery.try_set_deposit_cap(&1).is_err());

    only_auth(&s, &attacker, "set_fallback_grace", (1_u64,).into_val(e), &[]);
    assert!(s.lottery.try_set_fallback_grace(&1).is_err());

    only_auth(&s, &attacker, "set_draw_interval", (1_u64,).into_val(e), &[]);
    assert!(s.lottery.try_set_draw_interval(&1).is_err());

    only_auth(&s, &attacker, "propose_admin", (attacker.clone(),).into_val(e), &[]);
    assert!(s.lottery.try_propose_admin(&attacker).is_err());

    only_auth(&s, &attacker, "set_keeper", (attacker.clone(),).into_val(e), &[]);
    assert!(s.lottery.try_set_keeper(&attacker).is_err());
    assert_eq!(s.lottery.keeper(), s.keeper);

    assert_eq!(s.lottery.admin(), s.admin);
    assert!(!s.lottery.is_paused());
}

#[test]
fn only_the_proposed_admin_can_accept() {
    let s = setup();
    let next = Address::generate(&s.env);
    s.lottery.propose_admin(&next);
    let attacker = Address::generate(&s.env);
    only_auth(&s, &attacker, "accept_admin", ().into_val(&s.env), &[]);
    assert!(s.lottery.try_accept_admin().is_err());
    assert_eq!(s.lottery.admin(), s.admin);
}

#[test]
fn draw_extends_balance_lifetimes_so_they_cannot_be_archived() {
    use crate::{DataKey, DAY_IN_LEDGERS, TTL_BUMP, TTL_THRESHOLD};
    use soroban_sdk::testutils::storage::Persistent as _;
    let s = setup();
    let (alice, bob) = funded_round(&s);
    let ttl = |who: &Address| {
        s.env.as_contract(&s.lottery.address, || {
            s.env.storage().persistent().get_ttl(&DataKey::Balance(who.clone()))
        })
    };
    assert_eq!(ttl(&alice), TTL_BUMP);

    // 40 days pass: below the 30 day threshold now.
    let seq = s.env.ledger().sequence();
    s.env.ledger().set_sequence_number(seq + 40 * DAY_IN_LEDGERS);
    s.env.ledger().set_timestamp(1_000 + 40 * 86_400);
    assert!(ttl(&alice) < TTL_THRESHOLD);

    s.lottery.draw(&None);
    // Even the depositor who did not win is refreshed.
    assert_eq!(ttl(&alice), TTL_BUMP);
    assert_eq!(ttl(&bob), TTL_BUMP);
}

// ---- v4: time-weighted odds, minimum deposit, bounded settings, keeper role ------------------

#[test]
fn time_weighted_odds_follow_balance_times_time_held() {
    let s = setup();
    let early = fund(&s, 100 * USDC);
    let late = fund(&s, 100 * USDC);
    s.lottery.deposit(&early, &(100 * USDC)); // at t=1000, window starts at 1000
    s.env.ledger().set_timestamp(1_050);
    s.lottery.deposit(&late, &(100 * USDC)); // half way through a 100 s window
    s.env.ledger().set_timestamp(1_100);
    // early held 100 s, late held 50 s, same balance: weights 2:1.
    assert_eq!(s.lottery.win_chance_bps(&early), 6_666);
    assert_eq!(s.lottery.win_chance_bps(&late), 3_333);
}

#[test]
fn a_deposit_in_the_draw_ledger_has_zero_weight() {
    // The attack this blocks: wait for the public draw time, deposit a huge amount, win, withdraw.
    let s = setup();
    let honest = fund(&s, 100 * USDC);
    s.lottery.deposit(&honest, &(100 * USDC));
    accrue_yield(&s, 1_100_000_000_000, 40 * USDC);
    s.env.ledger().set_timestamp(1_100); // draw is due now
    let whale = fund(&s, 1_000_000 * USDC);
    s.lottery.deposit(&whale, &(1_000_000 * USDC));
    assert_eq!(s.lottery.win_chance_bps(&whale), 0);
    assert_eq!(s.lottery.win_chance_bps(&honest), 10_000);
    // The whale has zero weight, so the honest depositor wins whatever the randomness is.
    let secret = commit(&s, 5);
    assert_eq!(s.lottery.draw(&Some(secret)), honest);
}

#[test]
fn a_late_whale_gets_only_its_time_share() {
    let s = setup();
    let honest = fund(&s, 100 * USDC);
    s.lottery.deposit(&honest, &(100 * USDC));
    s.env.ledger().set_timestamp(1_090); // 90 of 100 seconds gone
    let whale = fund(&s, 100 * USDC);
    s.lottery.deposit(&whale, &(100 * USDC));
    s.env.ledger().set_timestamp(1_100);
    // Same balance, but the whale held 10 s against 100 s.
    assert_eq!(s.lottery.win_chance_bps(&honest), 9_090);
    assert_eq!(s.lottery.win_chance_bps(&whale), 909);
}

#[test]
fn the_window_resets_after_each_draw() {
    let s = setup();
    let a = fund(&s, 100 * USDC);
    let b = fund(&s, 100 * USDC);
    s.lottery.deposit(&a, &(100 * USDC));
    s.env.ledger().set_timestamp(1_050);
    s.lottery.deposit(&b, &(100 * USDC));
    accrue_yield(&s, 1_100_000_000_000, 40 * USDC);
    s.env.ledger().set_timestamp(1_100);
    let secret = commit(&s, 6);
    s.lottery.draw(&Some(secret));
    // New window: both have held their balance for the whole window, so the odds are equal now,
    // even though `a` deposited earlier overall.
    s.env.ledger().set_timestamp(1_150);
    assert_eq!(s.lottery.win_chance_bps(&a), 5_000);
    assert_eq!(s.lottery.win_chance_bps(&b), 5_000);
}

#[test]
fn withdrawing_stops_a_balance_from_earning_weight() {
    let s = setup();
    let a = fund(&s, 200 * USDC);
    let b = fund(&s, 100 * USDC);
    s.lottery.deposit(&a, &(200 * USDC));
    s.lottery.deposit(&b, &(100 * USDC));
    s.env.ledger().set_timestamp(1_050);
    s.lottery.withdraw(&a, &(100 * USDC)); // a: 200 for 50 s, then 100 for 50 s = 15_000
    s.env.ledger().set_timestamp(1_100); // b: 100 for 100 s = 10_000
    assert_eq!(s.lottery.win_chance_bps(&a), 6_000);
    assert_eq!(s.lottery.win_chance_bps(&b), 4_000);
}

#[test]
fn a_draw_with_no_time_weight_waits_instead_of_failing_forever() {
    let s = setup();
    let a = fund(&s, 100 * USDC);
    s.env.ledger().set_timestamp(1_100);
    s.lottery.deposit(&a, &(100 * USDC)); // deposited in the very second the draw is due
    accrue_yield(&s, 1_100_000_000_000, 40 * USDC);
    assert_eq!(s.lottery.try_draw(&None), Err(Ok(Error::RevealPending)));
    s.env.ledger().set_timestamp(1_700);
    s.lottery.draw(&None); // later, the deposit has weight and the draw works
}

#[test]
fn minimum_deposit_and_no_dust_left_behind() {
    let s = setup();
    let u = fund(&s, 100 * USDC);
    assert_eq!(s.lottery.try_deposit(&u, &(USDC - 1)), Err(Ok(Error::BelowMinimum)));
    assert_eq!(s.lottery.try_deposit(&u, &0), Err(Ok(Error::InvalidAmount)));
    s.lottery.deposit(&u, &USDC); // exactly the minimum is fine
    s.lottery.deposit(&u, &(9 * USDC));
    // Leaving 0.5 USDC is not allowed; leaving 1 USDC or everything is.
    assert_eq!(s.lottery.try_withdraw(&u, &(9 * USDC + USDC / 2)), Err(Ok(Error::DustLeft)));
    s.lottery.withdraw(&u, &(9 * USDC));
    assert_eq!(s.lottery.balance_of(&u), USDC);
    s.lottery.withdraw(&u, &USDC);
    assert_eq!(s.lottery.depositors().len(), 0);
}

#[test]
fn admin_settings_are_bounded() {
    let s = setup();
    assert_eq!(s.lottery.try_set_draw_interval(&0), Err(Ok(Error::InvalidSetting)));
    assert_eq!(s.lottery.try_set_draw_interval(&59), Err(Ok(Error::InvalidSetting)));
    assert_eq!(s.lottery.try_set_draw_interval(&(30 * 86_400 + 1)), Err(Ok(Error::InvalidSetting)));
    s.lottery.set_draw_interval(&60);
    s.lottery.set_draw_interval(&(30 * 86_400));
    assert_eq!(s.lottery.try_set_fallback_grace(&59), Err(Ok(Error::InvalidSetting)));
    assert_eq!(s.lottery.try_set_fallback_grace(&u64::MAX), Err(Ok(Error::InvalidSetting)));
    assert_eq!(s.lottery.try_set_fallback_grace(&86_401), Err(Ok(Error::InvalidSetting)));
    s.lottery.set_fallback_grace(&86_400);
    assert_eq!(s.lottery.fallback_grace(), 86_400);
}

#[test]
#[should_panic]
fn constructor_rejects_an_out_of_range_interval() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let usdc = env.register_stellar_asset_contract_v2(admin.clone()).address();
    let pool = env.register(MockPool, (usdc.clone(),));
    let keeper = Address::generate(&env);
    env.register(NoLossLottery, (admin, usdc, pool, 1_u64, keeper));
}

#[test]
fn only_the_keeper_can_commit_and_the_admin_can_replace_it() {
    let s = setup();
    let commitment = BytesN::from_array(&s.env, &[7; 32]);
    // The admin has no commit power of its own.
    only_auth(&s, &s.admin, "commit_draw", (commitment.clone(),).into_val(&s.env), &[]);
    assert!(s.lottery.try_commit_draw(&commitment).is_err());
    // The keeper does.
    only_auth(&s, &s.keeper, "commit_draw", (commitment.clone(),).into_val(&s.env), &[]);
    s.lottery.commit_draw(&commitment);
    assert_eq!(s.lottery.commitment(), Some(commitment.clone()));
    // Admin replaces the keeper; the old keeper loses the power.
    let next = Address::generate(&s.env);
    only_auth(&s, &s.admin, "set_keeper", (next.clone(),).into_val(&s.env), &[]);
    s.lottery.set_keeper(&next);
    assert_eq!(s.lottery.keeper(), next);
    only_auth(&s, &s.keeper, "commit_draw", (commitment.clone(),).into_val(&s.env), &[]);
    assert!(s.lottery.try_commit_draw(&commitment).is_err());
}

/// Worst case for the winner search: the last depositor holds almost all the stake, so the loop
/// walks the whole list. The mock Blend pool is far cheaper than the real one, so read the
/// per-depositor growth from this table, not the absolute totals.
#[test]
#[ignore]
fn measure_draw_resources() {
    std::println!("depositors | instructions | mem_bytes | read_entries(disk/mem) | write_entries | read_bytes | write_bytes");
    for n in [1_u32, 50, 100, 200, 300] {
        let s = setup();
        s.env.cost_estimate().budget().reset_unlimited();
        for _ in 0..n.saturating_sub(1) {
            let u = fund(&s, USDC);
            s.lottery.deposit(&u, &USDC);
        }
        let whale = fund(&s, 1_000_000 * USDC);
        s.lottery.deposit(&whale, &(1_000_000 * USDC));
        accrue_yield(&s, 1_100_000_000_000, 40 * USDC);
        s.env.ledger().set_timestamp(1_000 + 100 + 700);
        s.lottery.draw(&None);
        let r = s.env.cost_estimate().resources();
        std::println!(
            "{:>10} | {:>12} | {:>9} | {:>10}/{:<10} | {:>13} | {:>10} | {:>11}",
            n, r.instructions, r.mem_bytes, r.disk_read_entries, r.memory_read_entries,
            r.write_entries, r.disk_read_bytes, r.write_bytes
        );
    }
}

// ---- T5: the pool loses money or runs short of cash ----

/// Pool bad debt: the bRate drops and the matching tokens are gone (burned).
fn lose_in_pool(s: &Setup, new_b_rate: i128, lost_tokens: i128) {
    s.pool.set_b_rate(&new_b_rate);
    s.usdc.burn(&s.pool.address, &lost_tokens);
}

#[test]
fn bad_debt_leaves_no_prize_and_draw_cannot_touch_principal() {
    let s = setup();
    let a = fund(&s, 100 * USDC);
    let b = fund(&s, 100 * USDC);
    s.lottery.deposit(&a, &(100 * USDC));
    s.lottery.deposit(&b, &(100 * USDC));
    // The pool loses 10%: positions are worth 180 against 200 of principal.
    lose_in_pool(&s, 900_000_000_000, 20 * USDC);
    s.env.ledger().set_timestamp(9_000);

    assert_eq!(s.lottery.prize_pot(), 0);
    assert_eq!(s.lottery.try_draw(&None), Err(Ok(Error::NoPrize)));
    assert_eq!(s.lottery.total_principal(), 200 * USDC);
    assert_eq!(s.usdc.balance(&s.pool.address), 180 * USDC);
}

#[test]
fn bad_debt_is_first_come_first_served_and_nobody_is_stuck() {
    let s = setup();
    let a = fund(&s, 100 * USDC);
    let b = fund(&s, 100 * USDC);
    s.lottery.deposit(&a, &(100 * USDC));
    s.lottery.deposit(&b, &(100 * USDC));
    lose_in_pool(&s, 900_000_000_000, 20 * USDC);

    // The first to leave is paid in full (Blend pays the requested amount while the position covers it).
    s.lottery.withdraw(&a, &(100 * USDC));
    assert_eq!(s.usdc.balance(&a), 100 * USDC);
    // The last to leave takes the whole loss: the position is now worth 80, not 100.
    s.lottery.withdraw(&b, &(100 * USDC));
    let got = s.usdc.balance(&b);
    assert!((80 * USDC - 2..=80 * USDC).contains(&got), "got {got}"); // within rounding
    // Our books are clean even though b was short: nothing is left stuck in either contract.
    assert_eq!(s.lottery.balance_of(&b), 0);
    assert_eq!(s.lottery.total_principal(), 0);
    assert!(s.usdc.balance(&s.pool.address) <= 2); // only rounding dust stays behind
}

#[test]
fn a_pool_without_cash_reverts_the_withdraw_and_keeps_the_books() {
    let s = setup();
    let a = fund(&s, 100 * USDC);
    s.lottery.deposit(&a, &(100 * USDC));
    // High utilisation: the position is still worth 100, but the pool only holds 30 in cash.
    s.usdc.burn(&s.pool.address, &(70 * USDC));

    assert!(s.lottery.try_withdraw(&a, &(100 * USDC)).is_err());
    assert_eq!(s.lottery.balance_of(&a), 100 * USDC);
    assert_eq!(s.lottery.total_principal(), 100 * USDC);
    assert_eq!(s.lottery.depositors().len(), 1);
    assert_eq!(s.usdc.balance(&a), 0);

    // A small withdraw the pool can cover still works, and the rest works once cash returns.
    s.lottery.withdraw(&a, &(20 * USDC));
    assert_eq!(s.usdc.balance(&a), 20 * USDC);
    StellarAssetClient::new(&s.env, &s.usdc.address).mint(&s.pool.address, &(70 * USDC));
    s.lottery.withdraw(&a, &(80 * USDC));
    assert_eq!(s.usdc.balance(&a), 100 * USDC);
    assert_eq!(s.lottery.total_principal(), 0);
}

#[test]
fn yield_after_a_loss_only_counts_above_principal() {
    let s = setup();
    let a = fund(&s, 100 * USDC);
    s.lottery.deposit(&a, &(100 * USDC));
    lose_in_pool(&s, 900_000_000_000, 10 * USDC); // worth 90
    assert_eq!(s.lottery.prize_pot(), 0);
    // Recovery to 105 (bRate 1.05): the pot is only the 5 above principal, minus the buffer.
    s.pool.set_b_rate(&1_050_000_000_000);
    StellarAssetClient::new(&s.env, &s.usdc.address).mint(&s.pool.address, &(15 * USDC));
    let pot = s.lottery.prize_pot();
    assert!(pot > 0 && pot <= 5 * USDC);
}
