// Desain C — core $800 + satelit $105, sinyal up2 + filter tren 10-bar.
// Ditulis fresh dari spesifikasi riset (riset-btc-race-4h-2026-12-01.md §12).
//
//   - Core $800 (800.000.000 quote units) dibeli di batch pertama yang bisa
//     trade, lalu di-hold sampai akhir (flattened oleh replay).
//   - Satelit $105 (105.000.000 quote units) masuk saat 2 close naik
//     berturut-turut DAN return 10-bar > +0,05%
//     (integer: close[i]*10000 > close[i-10]*10005); keluar (jual seluruh
//     slice satelit) saat sinyal mati. Qty jual = qty aktual hasil fill,
//     disimpan dari fills — tidak pernah dihitung ulang $105/close.
//   - max_slippage_bps: 100. Semua integer (bigint) seperti SDK.
//   - Tidak beli satelit bila cash < $105. Long only, tanpa clock/env/network.
//
// Jebakan yang dihindari: satelit $100 tepat (partial sell di bawah $100
// ditolak -> satelit nyangkut, trade count ambruk); core $900 (cash < $105
// setelah beli core); ukuran % cash (notional tetap $800/$105).

import { runBars, type BarsState, type Batch, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const CORE_NOTIONAL = 800_000_000n; // $800
const SAT_NOTIONAL = 105_000_000n; // $105
const MAX_SLIPPAGE_BPS = 100;

const closes: bigint[] = [];
let coreState: 'todo' | 'pending' | 'done' = 'todo';
let satQty = 0n;
let orderNo = 0;

function nextId(prefix: string): string {
  orderNo += 1;
  return `${prefix}${orderNo}`;
}

/** Lipat fills dari batch ini ke state kita (fills = hasil order batch sebelumnya). */
function applyFills(batch: Batch): void {
  for (const fill of batch.fills) {
    if (fill.symbol !== SYMBOL || fill.status !== 'filled') {
      if (fill.symbol === SYMBOL && fill.status === 'rejected' && fill.client_id === 'core') {
        // Core buy ditolak (mis. slippage): coba lagi di batch berikut.
        coreState = 'todo';
      }
      continue;
    }
    if (fill.client_id === 'core') {
      coreState = 'done';
    } else if (fill.client_id.startsWith('sat')) {
      const qty = BigInt(fill.qty);
      if (fill.side === 'buy') satQty += qty;
      else satQty -= qty;
    }
  }
}

await runBars({
  onBatch(state: BarsState, batch: Batch) {
    applyFills(batch);
    if (state.warmingUp) return [];
    const close = state.close(SYMBOL);
    if (close === null) return [];
    closes.push(close);
    const n = closes.length - 1;

    // 1. Core: beli $800 di batch pertama yang bisa trade, sekali saja.
    if (coreState === 'todo') {
      if (state.cash < CORE_NOTIONAL) return [];
      coreState = 'pending';
      const order: BuyInput = { side: 'buy', symbol: SYMBOL, notional_quote_units: CORE_NOTIONAL, max_slippage_bps: MAX_SLIPPAGE_BPS, client_id: 'core' };
      return [order];
    }
    if (coreState === 'pending') return [];

    // 2. Satelit: butuh 11 closes (i, i-1, i-2, i-10).
    if (n < 10) return [];
    const up2 = closes[n]! > closes[n - 1]! && closes[n - 1]! > closes[n - 2]!;
    const trend = closes[n]! * 10000n > closes[n - 10]! * 10005n;
    const signalOn = up2 && trend;

    if (signalOn) {
      if (satQty === 0n && state.cash >= SAT_NOTIONAL) {
        const order: BuyInput = { side: 'buy', symbol: SYMBOL, notional_quote_units: SAT_NOTIONAL, max_slippage_bps: MAX_SLIPPAGE_BPS, client_id: nextId('sat') };
        return [order];
      }
      return [];
    }

    // Sinyal mati: jual seluruh slice satelit (qty aktual hasil fill) — tapi
    // hanya bila nilainya di close terakhir masih >= min notional. Jual di
    // bawah $100 ditolak (below_min_notional) sementara satelit tetap nyangkut;
    // menahan sampai nilainya pulih menghindari rejected fill itu.
    if (satQty > 0n) {
      const minNotional = BigInt(state.hello.fees.min_notional_quote_units);
      if (state.value(SYMBOL, satQty) >= minNotional) {
        const order: SellInput = { side: 'sell', symbol: SYMBOL, qty: satQty, max_slippage_bps: MAX_SLIPPAGE_BPS, client_id: nextId('satx') };
        return [order];
      }
    }
    return [];
  },
});
