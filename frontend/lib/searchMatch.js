const ROMAN_TO_DIGIT = {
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

const DIGIT_TO_ROMAN = Object.fromEntries(
  Object.entries(ROMAN_TO_DIGIT).map(([r, d]) => [d, r])
);

const SHORT_NAME_ALIASES = {
  gta: "grand theft auto",
  rdr: "red dead redemption",
  cod: "call of duty",
  gow: "god of war",
  tlou: "the last of us",
  nfs: "need for speed",
  ac: "assassin creed",
  cp: "cyberpunk",
  fh: "forza horizon",
  re: "resident evil",
  mk: "mortal kombat",
  sf: "street fighter",
  cs: "counter strike",
  cs2: "counter strike 2",
  csgo: "counter strike global offensive",
  mw: "modern warfare",
  bo: "black ops",
  fc: "ea sports fc",
  fifa: "ea sports fc",
  er: "elden ring",
  bgmi: "battlegrounds mobile india",
  pubg: "playerunknown battlegrounds",
  gt: "gran turismo",
  ark: "ark survival",
  sekiro: "sekiro shadows die twice",
  got: "ghost of tsushima",
  hzd: "horizon zero dawn",
  hfw: "horizon forbidden west",
  sp: "spider man",
  sm: "spider man",
  dbz: "dragon ball z",
};

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function swapTrailingNumeral(token) {
  if (ROMAN_TO_DIGIT[token]) return ROMAN_TO_DIGIT[token];
  if (DIGIT_TO_ROMAN[token]) return DIGIT_TO_ROMAN[token];
  return null;
}

function buildTitleVariants(title) {
  const clean = normalizeText(title);
  if (!clean) return [];

  const words = clean.split(" ").filter(Boolean);
  const variants = new Set([clean]);

  // Swap any roman/digit tokens in the full title (e.g. "grand theft auto 5" <-> "grand theft auto v")
  const swappedWords = words.map((w) => swapTrailingNumeral(w) || w);
  variants.add(swappedWords.join(" "));

  if (words.length >= 2) {
    // Full initials: "Grand Theft Auto V" -> "gtav" & "gta5"
    const fullInitials = words
      .map((w) => (ROMAN_TO_DIGIT[w] ? w : w[0]))
      .join("");
    const fullInitialsDigit = words
      .map((w) => ROMAN_TO_DIGIT[w] || w[0])
      .join("");
    variants.add(fullInitials);
    variants.add(fullInitialsDigit);

    // Prefix initials + last word: "Grand Theft Auto V" -> "gta v" & "gta 5"
    const last = words[words.length - 1];
    const prefixInitials = words
      .slice(0, -1)
      .map((w) => w[0])
      .join("");
    variants.add(`${prefixInitials} ${last}`);
    variants.add(`${prefixInitials}${last}`);

    const swappedLast = swapTrailingNumeral(last);
    if (swappedLast) {
      variants.add(`${prefixInitials} ${swappedLast}`);
      variants.add(`${prefixInitials}${swappedLast}`);
    }

    // Also acronym of all words (e.g. "rdr", "cod", "gow")
    const allFirst = words.map((w) => w[0]).join("");
    variants.add(allFirst);

    // Strip stop words like "the", "of", "and", "for" for acronyms ("tlou" & "lou", "gow" & "gw")
    const significant = words.filter(
      (w) => !["the", "of", "and", "for", "in", "on", "to", "a"].includes(w)
    );
    if (significant.length >= 2) {
      variants.add(significant.map((w) => w[0]).join(""));
      const sigLast = significant[significant.length - 1];
      const sigPrefix = significant
        .slice(0, -1)
        .map((w) => w[0])
        .join("");
      variants.add(`${sigPrefix} ${sigLast}`);
      const sigSwapped = swapTrailingNumeral(sigLast);
      if (sigSwapped) {
        variants.add(`${sigPrefix} ${sigSwapped}`);
        variants.add(`${sigPrefix}${sigSwapped}`);
      }
    }
  }

  return [...variants];
}

function expandQueryTokens(rawQuery) {
  const clean = normalizeText(rawQuery);
  if (!clean) return [];
  const tokens = clean.split(" ").filter(Boolean);

  // Build expanded token groups (each token can match itself, numeral swap, or alias expansion)
  return tokens.map((tok) => {
    const group = [tok];
    const swapped = swapTrailingNumeral(tok);
    if (swapped) group.push(swapped);
    if (SHORT_NAME_ALIASES[tok]) {
      group.push(SHORT_NAME_ALIASES[tok]);
    }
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

/**
 * Returns true if a game matches the search query, supporting short names / acronyms
 * like "gta v", "gta 5", "gtav", "rdr2", "cod", "gow", etc.
 */
export function matchesGameSearch(game, rawQuery) {
  return scoreGameSearch(game, rawQuery) > 0;
}
