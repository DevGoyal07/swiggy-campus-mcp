/** A restaurant only publishes a cost for two, so a table's bill is always an estimate. */
export function estimateTable(costForTwoPaise: number, people: number, percentOff = 0) {
  const menuPaise = Math.round((costForTwoPaise * people) / 2);
  const discountPaise = Math.round((menuPaise * percentOff) / 100);
  return { menuPaise, discountPaise, totalPaise: menuPaise - discountPaise };
}

/**
 * Splits a bill by whole-number weights. The shares always add up to exactly the
 * total: leftover paise go to the people whose shares were rounded down the most.
 */
export function splitBill(totalPaise: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!Number.isSafeInteger(totalPaise) || totalPaise < 0 || sum <= 0 || weights.some((w) => !Number.isInteger(w) || w < 0)) {
    throw new RangeError("A split needs a bill in whole paise and at least one share.");
  }
  const shares = weights.map((w) => Math.floor((totalPaise * w) / sum));
  const left = totalPaise - shares.reduce((a, b) => a + b, 0);
  const byRemainder = weights.map((w, i) => ({ i, rest: (totalPaise * w) % sum })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of byRemainder.slice(0, left)) shares[i]! += 1;
  return shares;
}
