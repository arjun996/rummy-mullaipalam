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

function findCandidateMelds(cards, wildJoker) {
  const candidates = [];
  const seenSignatures = new Set();

  function addCandidate(meldCards, type) {
    const ids = meldCards.map(c => c.id).sort().join(',');
    const sig = type + ':' + ids;
    if (seenSignatures.has(sig)) return;
    seenSignatures.add(sig);

    let savedPoints = 0;
    for (const c of meldCards) {
      if (!isCardJoker(c, wildJoker)) {
        savedPoints += RANK_VALUES[c.rank] || 0;
      }
    }

    candidates.push({
      cards: meldCards,
      cardIds: new Set(meldCards.map(c => c.id)),
      type,
      savedPoints,
      length: meldCards.length
    });
  }

  // 1. Pure Sequences
  const nonJokers = cards.filter(c => !isCardJoker(c, wildJoker));
  const suitMap = {};
  for (const c of nonJokers) {
    if (!suitMap[c.suit]) suitMap[c.suit] = [];
    suitMap[c.suit].push(c);
  }

  for (const suit of Object.keys(suitMap)) {
    const suitCards = suitMap[suit];
    if (suitCards.length < 3) continue;

    const byRank = {};
    for (const c of suitCards) {
      if (!byRank[c.rank]) byRank[c.rank] = [];
      byRank[c.rank].push(c);
    }
    const uniqueRanks = Object.keys(byRank);
    if (uniqueRanks.length < 3) continue;

    // Low Ace
    const lowRanks = [...uniqueRanks].sort((a, b) => RANK_ORDER[a] - RANK_ORDER[b]);
    checkRuns(lowRanks, byRank, false);

    // High Ace
    if (byRank['A']) {
      const highRanks = [...uniqueRanks].sort((a, b) => {
        const va = a === 'A' ? 14 : RANK_ORDER[a];
        const vb = b === 'A' ? 14 : RANK_ORDER[b];
        return va - vb;
      });
      checkRuns(highRanks, byRank, true);
    }
  }

  function checkRuns(sortedRanks, byRank, isAceHigh) {
    for (let len = 3; len <= Math.min(5, sortedRanks.length); len++) {
      for (let i = 0; i <= sortedRanks.length - len; i++) {
        let isConsecutive = true;
        for (let j = 0; j < len - 1; j++) {
          const r1 = sortedRanks[i + j];
          const r2 = sortedRanks[i + j + 1];
          const v1 = (isAceHigh && r1 === 'A') ? 14 : RANK_ORDER[r1];
          const v2 = (isAceHigh && r2 === 'A') ? 14 : RANK_ORDER[r2];
          if (v2 !== v1 + 1) {
            isConsecutive = false;
            break;
          }
        }
        if (isConsecutive) {
          const runCards = [];
          for (let j = 0; j < len; j++) {
            runCards.push(byRank[sortedRanks[i + j]][0]);
          }
          if (isPureSequence(runCards, wildJoker)) {
            addCandidate(runCards, 'pure_seq');
          }
        }
      }
    }
  }

  // 2. Impure Sequences (Sequences with jokers)
  const jokers = cards.filter(c => isCardJoker(c, wildJoker));
  if (jokers.length > 0) {
    for (const suit of Object.keys(suitMap)) {
      const suitCards = suitMap[suit];
      const byRank = {};
      for (const c of suitCards) {
        if (!byRank[c.rank]) byRank[c.rank] = c;
      }
      const uniqueCards = Object.values(byRank);

      for (let len = 3; len <= 5; len++) {
        for (let numNats = 1; numNats < len; numNats++) {
          const numJokers = len - numNats;
          if (numJokers > jokers.length) continue;
          const combos = getCombinations(uniqueCards, numNats);
          for (const natCombo of combos) {
            const fullCombo = [...natCombo, ...jokers.slice(0, numJokers)];
            if (isImpureSequence(fullCombo, wildJoker) && !isPureSequence(fullCombo, wildJoker)) {
              addCandidate(fullCombo, 'impure_seq');
            }
          }
        }
      }
    }
  }

  // 3. Sets (Triplets / Quartets)
  const rankMap = {};
  for (const c of nonJokers) {
    if (!rankMap[c.rank]) rankMap[c.rank] = [];
    rankMap[c.rank].push(c);
  }

  for (const rank of Object.keys(rankMap)) {
    const list = rankMap[rank];
    const bySuit = {};
    for (const c of list) {
      if (!bySuit[c.suit]) bySuit[c.suit] = c;
    }
    const uniqueSuitCards = Object.values(bySuit);

    for (let setSize = 3; setSize <= 4; setSize++) {
      for (let numNats = Math.min(uniqueSuitCards.length, setSize); numNats >= 1; numNats--) {
        const numJokers = setSize - numNats;
        if (numJokers > jokers.length) continue;
        const combos = getCombinations(uniqueSuitCards, numNats);
        for (const natCombo of combos) {
          const fullSet = [...natCombo, ...jokers.slice(0, numJokers)];
          if (isValidSet(fullSet, wildJoker)) {
            addCandidate(fullSet, 'set');
          }
        }
      }
    }
  }

  return candidates;
}

// Auto-group cards intelligently minimizing points and placing sets into distinct boxes
export function autoGroupCards(cards, wildJoker) {
  if (!cards || cards.length === 0) return [[], [], [], [], []];

  const candidates = findCandidateMelds(cards, wildJoker);

  // Sort candidates: pure sequence first, then impure sequence, then set, then by highest saved points
  const typePriority = { 'pure_seq': 3, 'impure_seq': 2, 'set': 1 };
  candidates.sort((a, b) => {
    if (typePriority[a.type] !== typePriority[b.type]) {
      return typePriority[b.type] - typePriority[a.type];
    }
    return b.savedPoints - a.savedPoints;
  });

  let bestScore = null;
  let bestSelection = [];

  function isBetter(newScore, newSel, oldScore, oldSel) {
    if (!oldScore) return true;
    if (newScore.points < oldScore.points) return true;
    if (newScore.points > oldScore.points) return false;
    if (newScore.hasPure && !oldScore.hasPure) return true;
    if (!newScore.hasPure && oldScore.hasPure) return false;
    if (newScore.hasSecond && !oldScore.hasSecond) return true;
    if (!newScore.hasSecond && oldScore.hasSecond) return false;
    const newCardCount = newSel.reduce((sum, s) => sum + s.cards.length, 0);
    const oldCardCount = oldSel.reduce((sum, s) => sum + s.cards.length, 0);
    return newCardCount > oldCardCount;
  }

  function search(idx, currentSelection, usedCardIds) {
    const remainingCards = cards.filter(c => !usedCardIds.has(c.id));
    const groupsToEval = [...currentSelection.map(s => s.cards), remainingCards];
    const evalRes = calculateHandScore(groupsToEval, wildJoker);

    if (isBetter(evalRes, currentSelection, bestScore, bestSelection)) {
      bestScore = evalRes;
      bestSelection = [...currentSelection];
    }

    if (currentSelection.length >= 4) return;

    for (let i = idx; i < candidates.length; i++) {
      const cand = candidates[i];
      let overlap = false;
      for (const id of cand.cardIds) {
        if (usedCardIds.has(id)) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;

      for (const id of cand.cardIds) usedCardIds.add(id);
      currentSelection.push(cand);

      search(i + 1, currentSelection, usedCardIds);

      currentSelection.pop();
      for (const id of cand.cardIds) usedCardIds.delete(id);
    }
  }

  search(0, [], new Set());

  // Extract chosen melds and order: Pure sequences first, Impure sequences next, Sets next
  const usedIds = new Set();
  const pures = bestSelection.filter(m => m.type === 'pure_seq');
  const impures = bestSelection.filter(m => m.type === 'impure_seq');
  const sets = bestSelection.filter(m => m.type === 'set');
  const orderedMelds = [...pures, ...impures, ...sets];

  for (const m of orderedMelds) {
    for (const c of m.cards) usedIds.add(c.id);
  }

  // Leftover cards that did not form any set
  const leftovers = cards.filter(c => !usedIds.has(c.id));

  // Sort leftover cards neatly by suit and rank
  leftovers.sort((a, b) => {
    const aj = isCardJoker(a, wildJoker);
    const bj = isCardJoker(b, wildJoker);
    if (aj && !bj) return 1;
    if (!aj && bj) return -1;
    if (a.suit !== b.suit) return a.suit.localeCompare(b.suit);
    return (RANK_ORDER[a.rank] || 0) - (RANK_ORDER[b.rank] || 0);
  });

  const finalGroups = [[], [], [], [], []];

  if (orderedMelds.length === 0) {
    // No sets formed yet: group cleanly by suit left-to-right so cards are easy to scan in 1 row
    const suitBuckets = { 'S': [], 'H': [], 'C': [], 'D': [], 'PJ': [] };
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

  // Sort cards inside sequences in ascending rank order
  function sortMeldCards(meld) {
    if (meld.type === 'set') {
      return [...meld.cards].sort((a, b) => {
        const aj = isCardJoker(a, wildJoker);
        const bj = isCardJoker(b, wildJoker);
        if (aj && !bj) return 1;
        if (!aj && bj) return -1;
        return a.suit.localeCompare(b.suit);
      });
    }

    // Sequence sorting (Ace low vs Ace high)
    const isAce = meld.cards.some(c => c.rank === 'A');
    const hasKing = meld.cards.some(c => c.rank === 'K');
    const aceIsHigh = isAce && hasKing;

    return [...meld.cards].sort((a, b) => {
      const aj = isCardJoker(a, wildJoker);
      const bj = isCardJoker(b, wildJoker);
      if (aj && !bj) return 1;
      if (!aj && bj) return -1;
      if (aj && bj) return 0;
      const va = (aceIsHigh && a.rank === 'A') ? 14 : (RANK_ORDER[a.rank] || 0);
      const vb = (aceIsHigh && b.rank === 'A') ? 14 : (RANK_ORDER[b.rank] || 0);
      return va - vb;
    });
  }

  // Place valid melds left-to-right (1st Life, 2nd Life, Sets), then leftover cards on the right
  const resultGroups = [];
  for (let i = 0; i < orderedMelds.length; i++) {
    resultGroups.push(sortMeldCards(orderedMelds[i]));
  }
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
