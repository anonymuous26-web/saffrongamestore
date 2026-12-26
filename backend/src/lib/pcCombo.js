function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/**
 * PC Games Combo Offer:
 * - Any 3 PC games: ₹499
 * - Any 5 PC games: ₹699
 * - Any 7 PC games: ₹899 + 1 FREE PC game (so 8 PC games = ₹899)
 *
 * Uses dynamic programming over sorted PC game unit prices so any combination
 * of PC games gets the lowest valid combo total and never exceeds regular price.
 */
export function calculatePcCombo(items = []) {
  const pcUnitPrices = [];

  for (const item of Array.isArray(items) ? items : []) {
    if (!item || item.bundleId) continue;
    const platform = String(item.platform || "PC").trim().toUpperCase();
    if (platform !== "PC") continue;

    const unitPrice = Number(item.unitPrice ?? item.price);
    const quantity = Number(item.quantity ?? 1);
    if (
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0 ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      continue;
    }

    for (let q = 0; q < quantity; q += 1) {
      pcUnitPrices.push(roundMoney(unitPrice));
    }
  }

  const pcCount = pcUnitPrices.length;
  if (pcCount === 0) {
    return {
      pcCount: 0,
      pcRegularTotal: 0,
      pcFinalTotal: 0,
      comboDiscount: 0,
      comboLabel: null,
      freeGamesUnlocked: 0,
      nudgeMessage: null,
    };
  }

  // Sort descending so combos always cover the highest-priced PC games
  pcUnitPrices.sort((a, b) => b - a);
  const prefix = [0];
  for (let i = 0; i < pcCount; i += 1) {
    prefix.push(roundMoney(prefix[i] + pcUnitPrices[i]));
  }

  const pcRegularTotal = prefix[pcCount];

  const dp = new Array(pcCount + 1).fill(Infinity);
  const choice = new Array(pcCount + 1).fill(null);
  dp[0] = 0;

  const TIERS = [
    { size: 8, price: 899, label: "7+1 Free Combo" },
    { size: 7, price: 899, label: "7-Game Combo (+1 Free)" },
    { size: 5, price: 699, label: "5-Game Combo" },
    { size: 3, price: 499, label: "3-Game Combo" },
  ];

  for (let i = 1; i <= pcCount; i += 1) {
    // Option 1: pay regular price for game i
    const reg = roundMoney(dp[i - 1] + pcUnitPrices[i - 1]);
    if (reg < dp[i]) {
      dp[i] = reg;
      choice[i] = { prev: i - 1, label: null };
    }

    // Option 2: apply combo tiers ending at i
    for (const tier of TIERS) {
      if (i >= tier.size) {
        const regularSlice = roundMoney(prefix[i] - prefix[i - tier.size]);
        const tierCost = Math.min(regularSlice, tier.price);
        const candidate = roundMoney(dp[i - tier.size] + tierCost);
        if (candidate < dp[i] && tierCost < regularSlice) {
          dp[i] = candidate;
          choice[i] = { prev: i - tier.size, label: tier.label };
        }
      }
    }
  }

  const pcFinalTotal = roundMoney(dp[pcCount]);
  const comboDiscount = Math.max(0, roundMoney(pcRegularTotal - pcFinalTotal));

  const labels = [];
  let cur = pcCount;
  while (cur > 0 && choice[cur]) {
    if (choice[cur].label) labels.push(choice[cur].label);
    cur = choice[cur].prev;
  }

  const comboLabel =
    labels.length > 0 ? `PC ${labels.reverse().join(" + ")}` : null;

  const rem = pcCount % 8;
  let nudgeMessage = null;
  if (pcCount === 2) {
    nudgeMessage = "Add 1 more PC game to unlock Any 3 PC Games for ₹499!";
  } else if (pcCount === 4) {
    nudgeMessage = "Add 1 more PC game to get Any 5 PC Games for ₹699 (save more!).";
  } else if (pcCount === 6) {
    nudgeMessage = "Add 1 more PC game to get Any 7 PC Games for ₹899 + 1 FREE game!";
  } else if (rem === 7) {
    nudgeMessage = "1 FREE PC game unlocked! Add 1 more PC game to your cart for ₹0.";
  }

  return {
    pcCount,
    pcRegularTotal,
    pcFinalTotal,
    comboDiscount,
    comboLabel,
    freeGamesUnlocked: Math.floor(pcCount / 8),
    nudgeMessage,
  };
}
