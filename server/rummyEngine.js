// Card definitions and Rummy rules engine

export const SUITS = [
  { id: 'S', symbol: '♠', name: 'Spades', color: 'black' },
  { id: 'H', symbol: '♥', name: 'Hearts', color: 'red' },
  { id: 'D', symbol: '♦', name: 'Diamonds', color: 'red' },
  { id: 'C', symbol: '♣', name: 'Clubs', color: 'black' },
];

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const RANK_VALUES = {
  'A': 10, '2': 2, '3': 3, '4': 4, '5': 5,
  '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
  'J': 10, 'Q': 10, 'K': 10
};

export const RANK_ORDER = {
  'A': 1, '2': 2, '3': 3, '4': 4, '5': 5,
  '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
  'J': 11, 'Q': 12, 'K': 13
};

// Create a full shoe with customizable deck count (default 2 decks = 104 standard cards + 2 printed jokers = 106 cards)
export function createShoe(deckCount = 2) {
  const count = Math.max(1, Math.min(4, Number(deckCount) || 2));
  const cards = [];
  let cardId = 1;

  for (let deck = 1; deck <= count; deck++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({
          id: `c_${deck}_${suit.id}_${rank}_${cardId++}`,
          suit: suit.id,
          rank: rank,
          isPrintedJoker: false,
        });
      }
    }
    // 1 printed joker per deck
    cards.push({
      id: `pj_${deck}_${cardId++}`,
      suit: 'PJ',
      rank: 'PJ',
      isPrintedJoker: true,
    });
  }

  // Shuffle Fisher-Yates
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }

  return cards;
}

// Deal a fair 13-card hand from the shuffled shoe while preventing excessive duplicate cards
// (Never deals 3 of the same card, and caps duplicate suit+rank pairs to at most maxDuplicatePairs)
export function dealBalancedHand(shoe, count = 13, maxDuplicatePairs = 1) {
  const hand = [];
  const seenCounts = {};
  let duplicatePairs = 0;

  for (let i = 0; i < count && shoe.length > 0; i++) {
    let chosenIdx = shoe.length - 1;
    const topCard = shoe[chosenIdx];
    const topKey = topCard.isPrintedJoker ? null : `${topCard.suit}_${topCard.rank}`;
    const topCount = topKey !== null ? (seenCounts[topKey] || 0) : 0;

    if (topCount >= 2 || (topCount >= 1 && duplicatePairs >= maxDuplicatePairs)) {
      for (let k = shoe.length - 2; k >= 0; k--) {
        const cand = shoe[k];
        const cKey = cand.isPrintedJoker ? null : `${cand.suit}_${cand.rank}`;
        const cCount = cKey !== null ? (seenCounts[cKey] || 0) : 0;
        if (cCount === 0) {
          chosenIdx = k;
          break;
        }
      }
    }

    const [picked] = shoe.splice(chosenIdx, 1);
    hand.push(picked);
    if (!picked.isPrintedJoker) {
      const key = `${picked.suit}_${picked.rank}`;
      if ((seenCounts[key] || 0) >= 1) {
        duplicatePairs += 1;
      }
      seenCounts[key] = (seenCounts[key] || 0) + 1;
    }
  }

  return hand;
}

// When Draw Deck is exhausted, reshuffle Discard Pile (except top card) to form new Draw Deck
export function reshuffleDiscardPileIntoDeck(discardPile) {
  if (!discardPile || discardPile.length <= 1) {
    return { newDeck: [], newDiscardPile: discardPile || [], topDiscard: discardPile?.[0] || null };
  }
  const topDiscard = discardPile[discardPile.length - 1];
  const cardsToShuffle = discardPile.slice(0, discardPile.length - 1);

  for (let i = cardsToShuffle.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cardsToShuffle[i], cardsToShuffle[j]] = [cardsToShuffle[j], cardsToShuffle[i]];
  }

  return {
    newDeck: cardsToShuffle,
    newDiscardPile: [topDiscard],
    topDiscard
  };
}

// Check if a given card is considered a joker in this round
export function isCardJoker(card, wildJoker) {
  if (!card) return false;
  if (card.isPrintedJoker || card.rank === 'PJ') return true;
  if (!wildJoker) return false;
  
  // If wild joker drawn was a printed joker, Ace of all suits becomes wild joker
  if (wildJoker.isPrintedJoker || wildJoker.rank === 'PJ') {
    return card.rank === 'A';
  }
  
  return card.rank === wildJoker.rank;
}

// Check if a group of cards forms a Pure Sequence (First Life)
// Pure sequence must be >= 3 cards of same suit, strictly consecutive, NO jokers used as wildcard
export function isPureSequence(group, wildJoker) {
  if (!group || group.length < 3) return false;

  // Cannot contain printed joker
  if (group.some(c => c.isPrintedJoker || c.rank === 'PJ')) return false;

  // All cards must be of the exact same suit
  const suit = group[0].suit;
  if (!group.every(c => c.suit === suit)) return false;

  // Extract ranks and check for duplicate ranks in same sequence (e.g., cannot have two 5 of Spades)
  const ranks = group.map(c => c.rank);
  const uniqueRanks = new Set(ranks);
  if (uniqueRanks.size !== ranks.length) return false;

  // Check low-Ace order (A=1) or high-Ace order (A=14)
  // Low-Ace mapping
  const lowOrder = ranks.map(r => RANK_ORDER[r]).sort((a, b) => a - b);
  let isLowConsecutive = true;
  for (let i = 0; i < lowOrder.length - 1; i++) {
    if (lowOrder[i + 1] !== lowOrder[i] + 1) {
      isLowConsecutive = false;
      break;
    }
  }
  if (isLowConsecutive) return true;

  // High-Ace mapping (A, K, Q, J) where A is treated as 14
  const highOrder = ranks.map(r => (r === 'A' ? 14 : RANK_ORDER[r])).sort((a, b) => a - b);
  let isHighConsecutive = true;
  for (let i = 0; i < highOrder.length - 1; i++) {
    if (highOrder[i + 1] !== highOrder[i] + 1) {
      isHighConsecutive = false;
      break;
    }
  }
  return isHighConsecutive;
}

// Check if a group of cards forms an Impure Sequence (Second Life) with or without jokers
export function isImpureSequence(group, wildJoker) {
  if (!group || group.length < 3) return false;

  // Separate jokers and natural cards
  const jokers = [];
  const naturals = [];

  for (const card of group) {
    if (isCardJoker(card, wildJoker)) {
      jokers.push(card);
    } else {
      naturals.push(card);
    }
  }

  // If no jokers, check if it's already a pure sequence
  if (jokers.length === 0) {
    return isPureSequence(group, wildJoker);
  }

  // If only 1 natural card and >= 2 jokers, or 0 natural cards (not a valid sequence by rummy rules)
  if (naturals.length < 1) return false;

  // All naturals must be same suit
  const suit = naturals[0].suit;
  if (!naturals.every(c => c.suit === suit)) return false;

  // Check duplicate ranks among naturals
  const natRanks = naturals.map(c => c.rank);
  if (new Set(natRanks).size !== natRanks.length) return false;

  // Try fitting jokers with Low-Ace
  const lowVals = natRanks.map(r => RANK_ORDER[r]).sort((a, b) => a - b);
  if (canFormSequenceWithJokers(lowVals, jokers.length, 1, 13)) {
    return true;
  }

  // Try fitting jokers with High-Ace (A=14)
  const highVals = natRanks.map(r => (r === 'A' ? 14 : RANK_ORDER[r])).sort((a, b) => a - b);
  if (canFormSequenceWithJokers(highVals, jokers.length, 2, 14)) {
    return true;
  }

  return false;
}

function canFormSequenceWithJokers(sortedVals, jokerCount, minVal, maxVal) {
  let neededJokers = 0;
  for (let i = 0; i < sortedVals.length - 1; i++) {
    const gap = sortedVals[i + 1] - sortedVals[i] - 1;
    if (gap < 0) return false; // duplicate
    neededJokers += gap;
  }

  if (neededJokers > jokerCount) return false;

  const remainingJokers = jokerCount - neededJokers;
  const currentSpan = sortedVals[sortedVals.length - 1] - sortedVals[0] + 1 + remainingJokers;
  
  // Total cards in sequence = sortedVals.length + jokerCount
  // Ensure span fits within bounds [minVal, maxVal]
  return currentSpan <= (maxVal - minVal + 1);
}

// Check if a group forms a Set (same rank, different suits, jokers allowed)
export function isValidSet(group, wildJoker) {
  if (!group || group.length < 3 || group.length > 4) return false;

  const jokers = [];
  const naturals = [];

  for (const card of group) {
    if (isCardJoker(card, wildJoker)) {
      jokers.push(card);
    } else {
      naturals.push(card);
    }
  }

  // Must have at least 1 natural card
  if (naturals.length === 0) return false;

  // All naturals must have the exact same rank
  const targetRank = naturals[0].rank;
  if (!naturals.every(c => c.rank === targetRank)) return false;

  // All naturals must have distinct suits (no duplicate suits in a set)
  const suits = naturals.map(c => c.suit);
  if (new Set(suits).size !== suits.length) return false;

  return true;
}

// Evaluate a single group (returns 'pure_seq' | 'impure_seq' | 'set' | 'invalid')
export function evaluateGroup(group, wildJoker) {
  if (!group || group.length === 0) return 'empty';
  if (isPureSequence(group, wildJoker)) return 'pure_seq';
  if (isImpureSequence(group, wildJoker)) return 'impure_seq';
  if (isValidSet(group, wildJoker)) return 'set';
  return 'invalid';
}

// Check if player has at least one Pure Sequence anywhere in hand
// Used for Blind Joker unlock rule!
export function hasAnyPureSequence(handCards, wildJoker) {
  if (!handCards || handCards.length < 3) return false;

  // Group cards by suit
  const suitGroups = {};
  for (const card of handCards) {
    if (card.isPrintedJoker || card.rank === 'PJ') continue;
    if (!suitGroups[card.suit]) suitGroups[card.suit] = [];
    suitGroups[card.suit].push(card);
  }

  for (const suit in suitGroups) {
    const cards = suitGroups[suit];
    if (cards.length < 3) continue;

    // Check all combinations of 3, 4, 5, 6 cards
    // Simplest: sort by rank and check consecutive subsets
    const ranks = Array.from(new Set(cards.map(c => c.rank)));
    if (ranks.length < 3) continue;

    // Low-Ace check
    const lowVals = ranks.map(r => RANK_ORDER[r]).sort((a, b) => a - b);
    let consecutiveCount = 1;
    for (let i = 0; i < lowVals.length - 1; i++) {
      if (lowVals[i + 1] === lowVals[i] + 1) {
        consecutiveCount++;
        if (consecutiveCount >= 3) return true;
      } else {
        consecutiveCount = 1;
      }
    }

    // High-Ace check (A=14)
    const highVals = ranks.map(r => (r === 'A' ? 14 : RANK_ORDER[r])).sort((a, b) => a - b);
    consecutiveCount = 1;
    for (let i = 0; i < highVals.length - 1; i++) {
      if (highVals[i + 1] === highVals[i] + 1) {
        consecutiveCount++;
        if (consecutiveCount >= 3) return true;
      } else {
        consecutiveCount = 1;
      }
    }
  }

  return false;
}

// Calculate score for a hand given groups
// Standard 13-card Indian Rummy rules
export function calculateHandScore(groups, wildJoker) {
  let pureSeqCount = 0;
  let secondSeqCount = 0;
  const groupEvals = groups.map(g => {
    const type = evaluateGroup(g, wildJoker);
    if (type === 'pure_seq') pureSeqCount++;
    else if (type === 'impure_seq') secondSeqCount++;
    return { group: g, type };
  });

  const totalSequences = pureSeqCount + secondSeqCount;
  const hasPure = pureSeqCount >= 1;
  const hasSecond = (pureSeqCount >= 2) || (pureSeqCount >= 1 && secondSeqCount >= 1);

  // If valid declaration (at least 1 pure + at least 1 other sequence + all non-empty groups are valid)
  const nonEmptyEvals = groupEvals.filter(ge => ge.group.length > 0);
  const allGroupsValid = nonEmptyEvals.length >= 2 && nonEmptyEvals.every(ge => ge.type !== 'invalid' && ge.type !== 'empty');
  const allCardsGrouped = groups.flat().length === 13;

  if (hasPure && hasSecond && allGroupsValid && allCardsGrouped) {
    return {
      isValidDeclare: true,
      points: 0,
      groupEvals,
      pureSeqCount,
      secondSeqCount,
      hasPure: true,
      hasSecond: true,
      reason: 'Valid Declaration! Jaichu!'
    };
  }

  // Otherwise calculate unformed points
  let score = 0;

  for (const ge of groupEvals) {
    if (!hasPure) {
      // No pure sequence: EVERY card counts points (except jokers count 0)
      for (const card of ge.group) {
        if (!isCardJoker(card, wildJoker)) {
          score += RANK_VALUES[card.rank] || 0;
        }
      }
    } else if (!hasSecond) {
      // Has pure sequence: Pure sequences count 0, but since second sequence is missing,
      // all other cards (even valid sets/impure sequences) count points!
      if (ge.type !== 'pure_seq') {
        for (const card of ge.group) {
          if (!isCardJoker(card, wildJoker)) {
            score += RANK_VALUES[card.rank] || 0;
          }
        }
      }
    } else {
      // Has pure and second sequence!
      // Valid sequences and valid sets count 0; only invalid groups count points!
      if (ge.type === 'invalid') {
        for (const card of ge.group) {
          if (!isCardJoker(card, wildJoker)) {
            score += RANK_VALUES[card.rank] || 0;
          }
        }
      }
    }
  }

  return {
    isValidDeclare: false,
    points: Math.min(80, score),
    groupEvals,
    pureSeqCount,
    secondSeqCount,
    hasPure,
    hasSecond
  };
}

function getCombinations(arr, k) {
  if (k === 0) return [[]];
  if (arr.length < k) return [];
  if (arr.length === k) return [arr];
  const [first, ...rest] = arr;
  const withFirst = getCombinations(rest, k - 1).map(c => [first, ...c]);
  const withoutFirst = getCombinations(rest, k);
  return [...withFirst, ...withoutFirst];
}

function findCandidateMeldTemplates(cards, wildJoker) {
  const poolByKey = {};
  const counts = {};
  const wildKeysSet = new Set();
  let totalNaturalPoints = 0;

  for (const c of cards) {
    const isPJ = Boolean(c.isPrintedJoker || c.rank === 'PJ');
    const isWild = isCardJoker(c, wildJoker);
    const key = isPJ ? 'PJ' : `${c.suit}_${c.rank}`;
    if (!poolByKey[key]) poolByKey[key] = [];
    poolByKey[key].push(c);
    counts[key] = (counts[key] || 0) + 1;
    if (isWild) {
      wildKeysSet.add(key);
    } else {
      totalNaturalPoints += RANK_VALUES[c.rank] || 0;
    }
  }

  const wildKeys = Array.from(wildKeysSet);
  const totalWildCount = wildKeys.reduce((sum, k) => sum + (counts[k] || 0), 0);

  const candidates = [];
  const seenSig = new Set();

  function addTemplate(reqKeys, jokersNeeded, type) {
    const sortedReq = [...reqKeys].sort();
    const sig = `${type}:${sortedReq.join(',')}+J${jokersNeeded}`;
    if (seenSig.has(sig)) return;
    seenSig.add(sig);

    let savedPoints = 0;
    for (const k of sortedReq) {
      if (!wildKeysSet.has(k)) {
        const rank = k.split('_')[1];
        savedPoints += RANK_VALUES[rank] || 0;
      }
    }

    candidates.push({
      reqKeys: sortedReq,
      jokersNeeded,
      type,
      savedPoints,
      length: sortedReq.length + jokersNeeded
    });
  }

  const suitAllRanks = { S: new Set(), H: new Set(), D: new Set(), C: new Set() };
  const suitNonWildRanks = { S: new Set(), H: new Set(), D: new Set(), C: new Set() };
  const rankNonWildSuits = {};

  for (const key of Object.keys(counts)) {
    if (key === 'PJ') continue;
    const [suit, rank] = key.split('_');
    if (suitAllRanks[suit]) suitAllRanks[suit].add(rank);
    if (!wildKeysSet.has(key)) {
      if (suitNonWildRanks[suit]) suitNonWildRanks[suit].add(rank);
      if (!rankNonWildSuits[rank]) rankNonWildSuits[rank] = new Set();
      rankNonWildSuits[rank].add(suit);
    }
  }

  // 1. PURE SEQUENCES (len 3..6, supports A-2-3 AND Q-K-A, allows wild-rank card in its natural slot!)
  const checkPureRuns = (suit, sortedRanks, isAceHigh) => {
    for (let len = 3; len <= Math.min(6, sortedRanks.length); len++) {
      for (let i = 0; i <= sortedRanks.length - len; i++) {
        let consecutive = true;
        for (let j = 0; j < len - 1; j++) {
          const r1 = sortedRanks[i + j];
          const r2 = sortedRanks[i + j + 1];
          const v1 = isAceHigh && r1 === 'A' ? 14 : RANK_ORDER[r1];
          const v2 = isAceHigh && r2 === 'A' ? 14 : RANK_ORDER[r2];
          if (v2 !== v1 + 1) {
            consecutive = false;
            break;
          }
        }
        if (consecutive) {
          const reqKeys = [];
          for (let j = 0; j < len; j++) {
            reqKeys.push(`${suit}_${sortedRanks[i + j]}`);
          }
          addTemplate(reqKeys, 0, 'pure_seq');
        }
      }
    }
  };

  for (const suit of ['S', 'H', 'D', 'C']) {
    const ranks = Array.from(suitAllRanks[suit]);
    if (ranks.length < 3) continue;
    const lowRanks = [...ranks].sort((a, b) => RANK_ORDER[a] - RANK_ORDER[b]);
    checkPureRuns(suit, lowRanks, false);
    if (suitAllRanks[suit].has('A')) {
      const highRanks = [...ranks].sort((a, b) => (a === 'A' ? 14 : RANK_ORDER[a]) - (b === 'A' ? 14 : RANK_ORDER[b]));
      checkPureRuns(suit, highRanks, true);
    }
  }

  // 2. IMPURE SEQUENCES (1..4 non-wild cards of same suit + 1..totalWildCount jokers, total len 3..5)
  if (totalWildCount > 0) {
    for (const suit of ['S', 'H', 'D', 'C']) {
      const natRanks = Array.from(suitNonWildRanks[suit]);
      if (natRanks.length === 0) continue;

      for (let len = 3; len <= 5; len++) {
        const minNats = Math.max(1, len - totalWildCount);
        const maxNats = Math.min(natRanks.length, len - 1);
        for (let numNats = minNats; numNats <= maxNats; numNats++) {
          const jokersNeeded = len - numNats;
          const combos = getCombinations(natRanks, numNats);
          for (const rankCombo of combos) {
            const lowVals = rankCombo.map(r => RANK_ORDER[r]).sort((a, b) => a - b);
            let valid = canFormSequenceWithJokers(lowVals, jokersNeeded, 1, 13);
            if (!valid && rankCombo.includes('A')) {
              const highVals = rankCombo.map(r => (r === 'A' ? 14 : RANK_ORDER[r])).sort((a, b) => a - b);
              valid = canFormSequenceWithJokers(highVals, jokersNeeded, 2, 14);
            }
            if (valid) {
              addTemplate(rankCombo.map(r => `${suit}_${r}`), jokersNeeded, 'impure_seq');
            }
          }
        }
      }
    }
  }

  // 3. SETS (3 or 4 cards of same rank, distinct suits, 0..totalWildCount jokers)
  for (const rank of Object.keys(rankNonWildSuits)) {
    const suits = Array.from(rankNonWildSuits[rank]);
    for (let setSize = 3; setSize <= 4; setSize++) {
      const minNats = Math.max(1, setSize - totalWildCount);
      const maxNats = Math.min(suits.length, setSize);
      for (let numNats = maxNats; numNats >= minNats; numNats--) {
        const jokersNeeded = setSize - numNats;
        const suitCombos = getCombinations(suits, numNats);
        for (const sc of suitCombos) {
          addTemplate(sc.map(s => `${s}_${rank}`), jokersNeeded, 'set');
        }
      }
    }
  }

  return { candidates, poolByKey, counts, wildKeys, totalNaturalPoints };
}

// Auto-group cards using exact branch-and-bound optimization:
// Strictly minimizes deadwood points, maximizes valid melds, supports multi-joker, duplicate-deck cards & wild cards in Pure Sequences!
export function autoGroupCards(cards, wildJoker) {
  if (!cards || cards.length === 0) return [];

  const { candidates, poolByKey, counts, wildKeys, totalNaturalPoints } = findCandidateMeldTemplates(cards, wildJoker);

  const typePriority = { pure_seq: 3, impure_seq: 2, set: 1 };
  candidates.sort((a, b) => {
    if (typePriority[a.type] !== typePriority[b.type]) {
      return typePriority[b.type] - typePriority[a.type];
    }
    if (b.savedPoints !== a.savedPoints) return b.savedPoints - a.savedPoints;
    if (a.jokersNeeded !== b.jokersNeeded) return a.jokersNeeded - b.jokersNeeded;
    return b.length - a.length;
  });

  const totalCards = cards.length;
  const maxMelds = Math.floor(totalCards / 3);

  let bestMetrics = null;
  let bestSelection = [];
  let nodesVisited = 0;
  const MAX_NODES = 65000;

  function isBetterMetrics(a, b) {
    if (!b) return true;
    if (a.isValidDeclare !== b.isValidDeclare) return a.isValidDeclare;
    if (a.actualPoints !== b.actualPoints) return a.actualPoints < b.actualPoints;
    if (a.actualUncapped !== b.actualUncapped) return a.actualUncapped < b.actualUncapped;
    if (a.hasPure !== b.hasPure) return a.hasPure;
    if (a.hasSecond !== b.hasSecond) return a.hasSecond;
    if (a.potentialUnmelded !== b.potentialUnmelded) return a.potentialUnmelded < b.potentialUnmelded;
    if (a.meldedCardCount !== b.meldedCardCount) return a.meldedCardCount > b.meldedCardCount;
    return a.meldCount < b.meldCount;
  }

  function countRemainingWilds() {
    let sum = 0;
    for (let i = 0; i < wildKeys.length; i++) {
      sum += counts[wildKeys[i]] || 0;
    }
    return sum;
  }

  function search(startIdx, currentSelection, pureCount, impureCount, purePts, impurePts, setPts, meldedCardCount, jokersReserved) {
    nodesVisited++;
    if (nodesVisited > MAX_NODES) return;

    const hasPure = pureCount >= 1;
    const hasSecond = pureCount >= 2 || (pureCount >= 1 && impureCount >= 1);
    const totalSaved = purePts + impurePts + setPts;
    const actualUncapped = !hasPure
      ? totalNaturalPoints
      : !hasSecond
      ? totalNaturalPoints - purePts
      : totalNaturalPoints - totalSaved;
    const actualPoints = Math.min(80, actualUncapped);
    const isValidDeclare = hasPure && hasSecond && totalCards === 13 && meldedCardCount === 13;

    const metrics = {
      isValidDeclare,
      actualPoints,
      actualUncapped,
      hasPure,
      hasSecond,
      potentialUnmelded: totalNaturalPoints - totalSaved,
      meldedCardCount,
      meldCount: currentSelection.length
    };

    if (isBetterMetrics(metrics, bestMetrics)) {
      bestMetrics = metrics;
      bestSelection = [...currentSelection];
    }

    if (bestMetrics && bestMetrics.isValidDeclare) return;
    if (currentSelection.length >= maxMelds || totalCards - meldedCardCount < 3) return;

    for (let i = startIdx; i < candidates.length; i++) {
      if (nodesVisited > MAX_NODES) return;
      if (bestMetrics && bestMetrics.isValidDeclare) return;

      const cand = candidates[i];
      if (meldedCardCount + cand.length > totalCards) continue;

      let canUse = true;
      for (let j = 0; j < cand.reqKeys.length; j++) {
        if ((counts[cand.reqKeys[j]] || 0) <= 0) {
          canUse = false;
          break;
        }
      }
      if (!canUse) continue;

      for (let j = 0; j < cand.reqKeys.length; j++) {
        counts[cand.reqKeys[j]] -= 1;
      }

      const nextJokersReserved = jokersReserved + cand.jokersNeeded;
      if (countRemainingWilds() >= nextJokersReserved) {
        currentSelection.push(cand);
        const nextPure = pureCount + (cand.type === 'pure_seq' ? 1 : 0);
        const nextImpure = impureCount + (cand.type === 'impure_seq' ? 1 : 0);
        const nextPurePts = purePts + (cand.type === 'pure_seq' ? cand.savedPoints : 0);
        const nextImpurePts = impurePts + (cand.type === 'impure_seq' ? cand.savedPoints : 0);
        const nextSetPts = setPts + (cand.type === 'set' ? cand.savedPoints : 0);

        const canRepeatSame = cand.reqKeys.every(k => (counts[k] || 0) > 0);
        search(
          canRepeatSame ? i : i + 1,
          currentSelection,
          nextPure,
          nextImpure,
          nextPurePts,
          nextImpurePts,
          nextSetPts,
          meldedCardCount + cand.length,
          nextJokersReserved
        );

        currentSelection.pop();
      }

      for (let j = 0; j < cand.reqKeys.length; j++) {
        counts[cand.reqKeys[j]] += 1;
      }
    }
  }

  search(0, [], 0, 0, 0, 0, 0, 0, 0);

  if (bestSelection.length === 0) {
    const suitBuckets = { S: [], H: [], C: [], D: [], PJ: [] };
    for (const c of cards) {
      const s = c.isPrintedJoker ? 'PJ' : (c.suit || 'S');
      if (!suitBuckets[s]) suitBuckets[s] = [];
      suitBuckets[s].push(c);
    }
    const suitGroups = [];
    for (const s of ['S', 'H', 'C', 'D', 'PJ']) {
      if (suitBuckets[s] && suitBuckets[s].length > 0) {
        suitBuckets[s].sort((a, b) => (RANK_ORDER[a.rank] || 0) - (RANK_ORDER[b.rank] || 0));
        suitGroups.push(suitBuckets[s]);
      }
    }
    return suitGroups.length > 0 ? suitGroups : [cards];
  }

  const workingPools = {};
  for (const k of Object.keys(poolByKey)) {
    workingPools[k] = [...poolByKey[k]];
  }

  const orderedTemplates = [
    ...bestSelection.filter(m => m.type === 'pure_seq'),
    ...bestSelection.filter(m => m.type === 'impure_seq'),
    ...bestSelection.filter(m => m.type === 'set')
  ];

  const materializedMelds = orderedTemplates.map(tpl => {
    const picked = [];
    for (const k of tpl.reqKeys) {
      const c = workingPools[k]?.pop();
      if (c) picked.push(c);
    }
    return { type: tpl.type, jokersNeeded: tpl.jokersNeeded, cards: picked };
  });

  const remainingWildCards = [];
  if (workingPools['PJ']) {
    while (workingPools['PJ'].length > 0) remainingWildCards.push(workingPools['PJ'].pop());
  }
  for (const wk of wildKeys) {
    if (wk === 'PJ') continue;
    while (workingPools[wk] && workingPools[wk].length > 0) {
      remainingWildCards.push(workingPools[wk].pop());
    }
  }

  for (const meld of materializedMelds) {
    for (let j = 0; j < meld.jokersNeeded; j++) {
      const jk = remainingWildCards.shift();
      if (jk) meld.cards.push(jk);
    }
  }

  const leftovers = [...remainingWildCards];
  for (const k of Object.keys(workingPools)) {
    while (workingPools[k].length > 0) {
      leftovers.push(workingPools[k].pop());
    }
  }

  leftovers.sort((a, b) => {
    const aj = isCardJoker(a, wildJoker);
    const bj = isCardJoker(b, wildJoker);
    if (aj && !bj) return 1;
    if (!aj && bj) return -1;
    if (a.suit !== b.suit) return (a.suit || '').localeCompare(b.suit || '');
    return (RANK_ORDER[a.rank] || 0) - (RANK_ORDER[b.rank] || 0);
  });

  function sortMeldCards(meld) {
    if (meld.type === 'set') {
      return [...meld.cards].sort((a, b) => {
        const aj = isCardJoker(a, wildJoker);
        const bj = isCardJoker(b, wildJoker);
        if (aj && !bj) return 1;
        if (!aj && bj) return -1;
        return (a.suit || '').localeCompare(b.suit || '');
      });
    }

    if (meld.type === 'pure_seq') {
      const hasAce = meld.cards.some(c => c.rank === 'A');
      const hasKing = meld.cards.some(c => c.rank === 'K');
      const aceIsHigh = hasAce && hasKing;
      return [...meld.cards].sort((a, b) => {
        const va = aceIsHigh && a.rank === 'A' ? 14 : (RANK_ORDER[a.rank] || 0);
        const vb = aceIsHigh && b.rank === 'A' ? 14 : (RANK_ORDER[b.rank] || 0);
        return va - vb;
      });
    }

    const nats = meld.cards.filter(c => !isCardJoker(c, wildJoker));
    const jks = meld.cards.filter(c => isCardJoker(c, wildJoker));
    const hasAce = nats.some(c => c.rank === 'A');
    const lowVals = nats.map(c => RANK_ORDER[c.rank]).sort((a, b) => a - b);
    const useHighAce = hasAce && !canFormSequenceWithJokers(lowVals, jks.length, 1, 13);

    nats.sort((a, b) => {
      const va = useHighAce && a.rank === 'A' ? 14 : (RANK_ORDER[a.rank] || 0);
      const vb = useHighAce && b.rank === 'A' ? 14 : (RANK_ORDER[b.rank] || 0);
      return va - vb;
    });

    const arranged = [];
    let jkIdx = 0;
    for (let i = 0; i < nats.length; i++) {
      arranged.push(nats[i]);
      if (i < nats.length - 1) {
        const v1 = useHighAce && nats[i].rank === 'A' ? 14 : (RANK_ORDER[nats[i].rank] || 0);
        const v2 = useHighAce && nats[i + 1].rank === 'A' ? 14 : (RANK_ORDER[nats[i + 1].rank] || 0);
        const gap = v2 - v1 - 1;
        for (let g = 0; g < gap && jkIdx < jks.length; g++) {
          arranged.push(jks[jkIdx++]);
        }
      }
    }
    while (jkIdx < jks.length) {
      arranged.push(jks[jkIdx++]);
    }
    return arranged;
  }

  const resultGroups = materializedMelds.map(sortMeldCards);
  if (leftovers.length > 0) {
    resultGroups.push(leftovers);
  }
  return resultGroups;
}

// =========================================================================
// RANDOM MALAYALAM BOT NAMES & SMART EASY / MEDIUM / PRO RUMMY BOT AI
// =========================================================================
export const MALAYALAM_BOT_NAMES = [
  'അനന്ദ പത്മനാഭൻ',
  'അച്ചു',
  'കുഞ്ഞുട്ടൻ',
  'ശ്രീക്കുട്ടൻ',
  'സുജിത്',
  'അപ്പ',
  'അപ്പു',
  'കുട്ടൻ',
  'അബ്ബാസ്',
  'തൈക്കുണ്ട്',
  'പൊറസ്',
  'പിട്ട്ലൻ'
];

export function pickRandomBotNames(count = 3, excludeNames = []) {
  const excluded = new Set(excludeNames.map(n => String(n || '').trim()));
  let pool = MALAYALAM_BOT_NAMES.filter(name => !excluded.has(name));
  if (pool.length < count) {
    pool = [...MALAYALAM_BOT_NAMES];
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function computeNearMeldBonus(groups, wildJoker) {
  let bonus = 0;
  const evalRes = calculateHandScore(groups, wildJoker);
  const leftovers = [];
  for (const ge of evalRes.groupEvals) {
    if (ge.type === 'invalid') {
      leftovers.push(...ge.group);
    }
  }
  const nonJokers = leftovers.filter(c => !isCardJoker(c, wildJoker));
  for (let i = 0; i < nonJokers.length; i++) {
    for (let j = i + 1; j < nonJokers.length; j++) {
      const a = nonJokers[i];
      const b = nonJokers[j];
      if (a.suit === b.suit) {
        const ra = RANK_ORDER[a.rank] || 0;
        const rb = RANK_ORDER[b.rank] || 0;
        const diff = Math.abs(ra - rb);
        const highDiff = (a.rank === 'A' || b.rank === 'A')
          ? Math.abs((a.rank === 'A' ? 14 : ra) - (b.rank === 'A' ? 14 : rb))
          : diff;
        const bestDiff = Math.min(diff, highDiff);
        if (bestDiff === 1) bonus += 16;
        else if (bestDiff === 2) bonus += 8;
      } else if (a.rank === b.rank) {
        bonus += 10;
      }
    }
  }
  return bonus;
}

function scoreBotHand13(hand13, wildJoker, difficulty = 'medium') {
  const groups = autoGroupCards(hand13, wildJoker);
  const evalRes = calculateHandScore(groups, wildJoker);
  if (evalRes.isValidDeclare) {
    return { cost: -100000, groups, evalRes };
  }

  let cost = evalRes.points * 12;
  if (evalRes.hasPure) cost -= 260;
  if (evalRes.hasSecond) cost -= 160;
  const validMeldCards = evalRes.groupEvals
    .filter(ge => ge.type !== 'invalid' && ge.type !== 'empty')
    .reduce((sum, ge) => sum + ge.group.length, 0);
  cost -= validMeldCards * 14;

  if (difficulty === 'pro') {
    cost -= computeNearMeldBonus(groups, wildJoker);
  }

  return { cost, groups, evalRes };
}

export function chooseBotDrawSource(hand13, topDiscard, wildJoker, difficulty = 'medium') {
  if (!topDiscard) return 'deck';

  const isTopJoker = isCardJoker(topDiscard, wildJoker);
  if (difficulty === 'easy') {
    if (isTopJoker && Math.random() < 0.6) return 'discard';
    return Math.random() < 0.12 ? 'discard' : 'deck';
  }

  if (isTopJoker) return 'discard';

  const current = scoreBotHand13(hand13, wildJoker, difficulty);
  const hand14 = [...hand13, topDiscard];

  let bestWithTop = null;
  for (let i = 0; i < hand13.length; i++) {
    const candidate13 = hand14.filter((_, idx) => idx !== i);
    const scored = scoreBotHand13(candidate13, wildJoker, difficulty);
    if (!bestWithTop || scored.cost < bestWithTop.cost) {
      bestWithTop = scored;
    }
  }

  if (!bestWithTop) return 'deck';
  if (bestWithTop.evalRes.isValidDeclare) return 'discard';

  const improvement = current.cost - bestWithTop.cost;
  if (difficulty === 'pro') {
    if (!current.evalRes.hasPure && bestWithTop.evalRes.hasPure) return 'discard';
    if (!current.evalRes.hasSecond && bestWithTop.evalRes.hasSecond) return 'discard';
    return improvement >= 28 ? 'discard' : 'deck';
  }

  return improvement >= 65 ? 'discard' : 'deck';
}

export function chooseBotActionAfterDraw(hand14, wildJoker, difficulty = 'medium') {
  if (!hand14 || hand14.length === 0) {
    return { shouldDeclare: false, discardCard: null, bestGroups: [] };
  }

  for (let i = 0; i < hand14.length; i++) {
    const remaining13 = hand14.filter((_, idx) => idx !== i);
    const groups13 = autoGroupCards(remaining13, wildJoker);
    const eval13 = calculateHandScore(groups13, wildJoker);
    if (eval13.isValidDeclare) {
      return {
        shouldDeclare: true,
        discardCard: hand14[i],
        bestGroups: groups13
      };
    }
  }

  if (difficulty === 'easy') {
    const grouped14 = autoGroupCards(hand14, wildJoker);
    const eval14 = calculateHandScore(grouped14, wildJoker);
    const leftovers = eval14.groupEvals
      .filter(ge => ge.type === 'invalid')
      .flatMap(ge => ge.group)
      .filter(c => !isCardJoker(c, wildJoker));

    const pool = leftovers.length > 0
      ? leftovers
      : hand14.filter(c => !isCardJoker(c, wildJoker));

    const finalPool = pool.length > 0 ? pool : hand14;
    let discardCard;
    if (Math.random() < 0.55) {
      discardCard = [...finalPool].sort((a, b) => (RANK_VALUES[b.rank] || 0) - (RANK_VALUES[a.rank] || 0))[0];
    } else {
      discardCard = finalPool[Math.floor(Math.random() * finalPool.length)];
    }
    const rem13 = hand14.filter(c => c.id !== discardCard.id);
    return {
      shouldDeclare: false,
      discardCard,
      bestGroups: autoGroupCards(rem13, wildJoker)
    };
  }

  let bestChoice = null;
  for (let i = 0; i < hand14.length; i++) {
    const cand = hand14[i];
    const isJ = isCardJoker(cand, wildJoker);
    const remaining13 = hand14.filter((_, idx) => idx !== i);
    const scored = scoreBotHand13(remaining13, wildJoker, difficulty);

    const adjustedCost = scored.cost + (isJ ? 5000 : 0) - (RANK_VALUES[cand.rank] || 0) * 0.5;
    if (!bestChoice || adjustedCost < bestChoice.adjustedCost) {
      bestChoice = {
        adjustedCost,
        discardCard: cand,
        bestGroups: scored.groups
      };
    }
  }

  return {
    shouldDeclare: false,
    discardCard: bestChoice?.discardCard || hand14[0],
    bestGroups: bestChoice?.bestGroups || autoGroupCards(hand14.slice(1), wildJoker)
  };
}
