# btc-race-4h-20261201-1000

[![Bounty](https://make.fun/badge/btc-race-4h-20261201-1000.svg)](https://make.fun/c/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![Rank](https://make.fun/badge/btc-race-4h-20261201-1000/sintajojoo/btc-race-4h-20261201-1000/rank.svg)](https://make.fun/c/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![Reward](https://make.fun/badge/btc-race-4h-20261201-1000/sintajojoo/btc-race-4h-20261201-1000/reward.svg)](https://make.fun/c/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)

A BTC trading bot for the 4-hour cbBTC race, written from scratch in
plain Node 22 stdlib. It trades one-minute bars of Coinbase Wrapped BTC
against USDC, starting from 1,000 USDC of paper money.

Design C — core hold + trend-filtered satellite (fitted on the frozen
240-bar dev window, verified with the official grade-local scorer —
not on the live race):

- **CORE:** buy $800 of BTC on the first tradable batch, then hold to
  the end of the window.
- **SATELLITE:** buy a $105 slice when the close rises 2 bars in a row
  AND the 10-bar return is above +0.05% (integer: close x 10000 >
  close-10 x 10005). Sell the whole satellite slice (the actual
  filled qty, tracked from fills) when the signal turns off — held
  while its value is below the minimum notional, so no sell is ever
  rejected for below_min_notional.
- max_slippage_bps 100. Long only.

All arithmetic is integer (bigint), no clock, no network, no env, no
randomness — the same bars always produce the same orders.

Dev window (official grade-local, run twice, byte-for-byte identical):
**net PnL +$6.28** on 207 trades, max drawdown 3.12%, 0 rejected
orders, all guardrails met.

`main.ts` is the bot; `vendor/makefun-bars.ts` is the kit SDK, copied
byte-identical from the competition kit. Run it:

```sh
node main.ts
```
