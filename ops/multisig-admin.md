# Multisig admin handover (testnet runbook)

Rehearsed 2026-12-24 on a throwaway contract (`no-loss-lottery-rehearsal`, `CBEEO5SAYVTB6DCUME6CQBLOMGNDWTUQA6TIRK5O2KK5SL65GNXX25PS`).
The rehearsal contract is unpaused and empty; its CLI alias was removed (use the contract ID). The `msig-*` keys are NOT leftovers: they control the live v4 admin.
Testnet keys only. Never reuse any of these keys anywhere real.

Identities (Stellar CLI keystore): `msig-account` (the admin account), `msig-key1`, `msig-key2`, `msig-key3` (the signers).

## 1. Make the account 2-of-3

```bash
export STELLAR_NETWORK=testnet
for k in msig-key1 msig-key2 msig-key3; do
  stellar tx new set-options --source msig-account --signer $(stellar keys address $k) --signer-weight 1
done
# Last, in one transaction: master key to 0, every threshold to 2.
stellar tx new set-options --source msig-account --master-weight 0 --low-threshold 2 --med-threshold 2 --high-threshold 2
```

Check: `curl -s https://horizon-testnet.stellar.org/accounts/$(stellar keys address msig-account)` shows thresholds 2/2/2,
three signers of weight 1 and the master key at weight 0.

## 2. Hand over the contract admin (two steps)

```bash
M=$(stellar keys address msig-account)
# a) the CURRENT admin proposes
stellar contract invoke --id <contract> --source lottery-admin -- propose_admin --new_admin $M
# b) the multisig accepts: build, simulate, sign with two keys, send
stellar contract invoke --id <contract> --source-account $M --build-only -- accept_admin \
  | stellar tx simulate --source-account msig-account \
  | stellar tx sign --sign-with-key msig-key1 \
  | stellar tx sign --sign-with-key msig-key2 \
  | stellar tx send
```

Do not skip `stellar tx simulate`: without it the transaction has no Soroban resource data and the network
answers `TxMalformed`, which looks like a signature problem but is not.

## 3. Every later admin call uses the same pipeline

Replace `accept_admin` with the call (for example `set_paused --paused true`).

## Results of the rehearsal

| Check | Result |
|---|---|
| `accept_admin` signed by one key | rejected, `TxBadAuth` (admin unchanged) |
| `accept_admin` signed by key1 + key2 | success, `admin()` returns the multisig account |
| old admin (`lottery-admin`) calls `set_paused` (real submit) | rejected, the CLI cannot sign for the multisig account |
| `set_paused true` signed by key2 + key3 (a different pair) | success, `is_paused()` is true |

Note: simulating an admin call with the wrong key can look successful because simulation records the required
auth; only a real submit proves a caller is rejected.

## Not covered

Hardware wallets, recovering from a lost key (2 of 3 keys still work; replace the lost signer with `set-options`
signed by two keys), and recovery if two keys are lost at once.

## Live v4

Handed over 2026-12-24: `admin()` on `no-loss-lottery-v4` is `GBDGSAORGIEWZFE37STQAKCOQGVVSSG6LHY2XQHTM4C4HJJAYJEWMJYE` (`msig-account`). Verified on the live contract: the old admin is rejected on a real submit; key1+key3 can act; key2 alone gets `TxBadAuth`; the keeper (a separate role) kept drawing (round 74 after the handover). To hand the role back, run `propose_admin` from the multisig and `accept_admin` from the target.
