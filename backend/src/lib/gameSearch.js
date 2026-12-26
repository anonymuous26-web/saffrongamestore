const SHORT_NAME_ALIASES = {
  gta: "grand theft auto",
  gtav: "grand theft auto v",
  gta5: "grand theft auto v",
  gta4: "grand theft auto iv",
  rdr: "red dead redemption",
  rdr2: "red dead redemption 2",
  rdr1: "red dead redemption",
  cod: "call of duty",
  mw: "modern warfare",
  mw2: "modern warfare ii",
  mw3: "modern warfare iii",
  bo: "black ops",
  bo6: "black ops 6",
  gow: "god of war",
  gowr: "god of war ragnarok",
  tlou: "the last of us",
  tlou2: "the last of us part ii",
  re: "resident evil",
  re2: "resident evil 2",
  re3: "resident evil 3",
  re4: "resident evil 4",
  re7: "resident evil 7",
  re8: "resident evil village",
  ac: "assassin's creed",
  bg3: "baldur's gate 3",
  cp2077: "cyberpunk 2077",
  cp77: "cyberpunk 2077",
  fh5: "forza horizon 5",
  fh6: "forza horizon 6",
  fc24: "ea sports fc 24",
  fc25: "ea sports fc 25",
  fc26: "ea sports fc 26",
  cs2: "counter strike 2",
  pubg: "playerunknowns battlegrounds",
  bmw: "black myth wukong",
  w3: "witcher 3",
  tw3: "the witcher 3",
  er: "elden ring",
  ds3: "dark souls iii",
  dmc5: "devil may cry 5",
  ff7: "final fantasy vii",
  p5r: "persona 5 royal",
  p3r: "persona 3 reload",
  p4g: "persona 4 golden",
  ets2: "euro truck simulator 2",
  pvz: "plants vs zombies",
  aoe2: "age of empires ii",
  ck3: "crusader kings iii",
  civ6: "civilization vi",
  mhw: "monster hunter world",
  kcd2: "kingdom come deliverance ii",
  dbz: "dragon ball",
};

const ROMAN_TO_ARABIC = {
  i: "1",
  ii: "2",
  iii: "3",
  iv: "4",
  v: "5",
  vi: "6",
  vii: "7",
  viii: "8",
  ix: "9",
  x: "10",
};

const ARABIC_TO_ROMAN = Object.fromEntries(
  Object.entries(ROMAN_TO_ARABIC).map(([r, a]) => [a, r])
);

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function buildTitleVariants(title) {
  const normalized = normalizeText(title);
  if (!normalized) return [];
  const words = normalized.split(/\s+/).filter(Boolean);
  const variants = new Set([normalized]);

  const arabicTitle = words.map((w) => ROMAN_TO_ARABIC[w] || w).join(" ");
  const romanTitle = words.map((w) => ARABIC_TO_ROMAN[w] || w).join(" ");
  variants.add(arabicTitle);
  variants.add(romanTitle);

  if (words.length >= 2) {
    const initials = words.map((w) => w[0]).join("");
    const initialsArabic = words.map((w) => ROMAN_TO_ARABIC[w] || w[0]).join("");
    variants.add(initials);
    variants.add(initialsArabic);

    const last = words[words.length - 1];
    const lastArabic = ROMAN_TO_ARABIC[last] || last;
    const prefixInitials = words
      .slice(0, -1)
      .map((w) => w[0])
      .join("");
    variants.add(`${prefixInitials} ${last}`);
    variants.add(`${prefixInitials} ${lastArabic}`);
    variants.add(`${prefixInitials}${last}`);
    variants.add(`${prefixInitials}${lastArabic}`);
  }

  return Array.from(variants);
}

function expandQueryTokens(rawQuery) {
  const clean = normalizeText(rawQuery);
  if (!clean) return [];
  const tokens = clean.split(/\s+/).filter(Boolean);

  return tokens.map((tok) => {
    const group = [tok];
    if (ROMAN_TO_ARABIC[tok]) group.push(ROMAN_TO_ARABIC[tok]);
    if (ARABIC_TO_ROMAN[tok]) group.push(ARABIC_TO_ROMAN[tok]);
    if (SHORT_NAME_ALIASES[tok]) group.push(SHORT_NAME_ALIASES[tok]);
    return group;
  });
}

/**
 * Returns a relevance score (> 0 when matching, 0 when not matching).
 * Higher score means closer title/alias match so exact/title matches rank first.
 */
export function scoreGameSearch(game, rawQuery) {
  const cleanQuery = normalizeText(rawQuery);
  if (!cleanQuery) return 1;

  const titleVariants = buildTitleVariants(game?.title || game?.name || "");
  const primaryTitle = titleVariants[0] || "";
  const compactQuery = cleanQuery.replace(/\s+/g, "");

  if (primaryTitle === cleanQuery || titleVariants.some((v) => v === cleanQuery)) {
    return 100;
  }
  if (
    compactQuery.length >= 2 &&
    titleVariants.some((v) => v.replace(/\s+/g, "") === compactQuery)
  ) {
    return 95;
  }
  if (titleVariants.some((v) => v.startsWith(cleanQuery))) {
    return 85;
  }
  if (
    SHORT_NAME_ALIASES[cleanQuery] &&
    primaryTitle.includes(SHORT_NAME_ALIASES[cleanQuery])
  ) {
    return 80;
  }
  if (titleVariants.some((v) => v.includes(cleanQuery))) {
    return 70;
  }
  if (
    compactQuery.length >= 2 &&
    titleVariants.some((v) => v.replace(/\s+/g, "").includes(compactQuery))
  ) {
    return 65;
  }

  const metaText = normalizeText(
    [
      game?.title,
      game?.name,
      game?.platform,
      game?.edition,
      game?.publisher,
      game?.category,
      game?.description,
    ]
      .filter(Boolean)
      .join(" ")
  );

  const searchablePool = [...titleVariants, metaText];

  if (searchablePool.some((entry) => entry.includes(cleanQuery))) {
    return 45;
  }

  const tokenGroups = expandQueryTokens(rawQuery);
  if (tokenGroups.length === 0) return 1;

  const allTokensMatchTitle = tokenGroups.every((group) =>
    group.some((alt) => titleVariants.some((v) => v.includes(alt)))
  );
  if (allTokensMatchTitle) return 60;

  const allTokensMatchPool = tokenGroups.every((group) =>
    group.some((alt) => searchablePool.some((entry) => entry.includes(alt)))
  );
  return allTokensMatchPool ? 30 : 0;
}

export function matchesGameSearch(game, rawQuery) {
  return scoreGameSearch(game, rawQuery) > 0;
}
