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
  if (!group || group.length === 0) return 'invalid';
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

  // If valid declaration (at least 1 pure + at least 1 other sequence + all other groups are valid)
  const allGroupsValid = groupEvals.every(ge => ge.type !== 'invalid');
  const allCardsGrouped = groups.flat().length === 13;

  if (hasPure && hasSecond && allGroupsValid && allCardsGrouped) {
    return {
      isValidDeclare: true,
      points: 0,
      groupEvals,
      pureSeqCount,
      secondSeqCount,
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

// Auto-group cards intelligently for player convenience
export function autoGroupCards(cards, wildJoker) {
  if (!cards || cards.length === 0) return [[], [], [], []];

  // Sort cards by suit and rank
  const sorted = [...cards].sort((a, b) => {
    if (a.isPrintedJoker) return 1;
    if (b.isPrintedJoker) return -1;
    if (a.suit !== b.suit) return a.suit.localeCompare(b.suit);
    return RANK_ORDER[a.rank] - RANK_ORDER[b.rank];
  });

  // Distribute into 4 slots: slot 1 (up to 4 cards), slot 2 (up to 3 cards), slot 3 (up to 3 cards), slot 4 (up to 3 cards)
  const g1 = [];
  const g2 = [];
  const g3 = [];
  const g4 = [];

  // Group by suits first
  const suitMap = {};
  for (const c of sorted) {
    const key = c.isPrintedJoker ? 'PJ' : c.suit;
    if (!suitMap[key]) suitMap[key] = [];
    suitMap[key].push(c);
  }

  const suitKeys = Object.keys(suitMap);
  const groups = [[], [], [], [], []];

  let currentGroupIdx = 0;
  for (const key of suitKeys) {
    const list = suitMap[key];
    for (const card of list) {
      // Find a group with room
      if (groups[currentGroupIdx].length >= 4 && currentGroupIdx < 4) {
        currentGroupIdx++;
      }
      groups[currentGroupIdx].push(card);
    }
    if (currentGroupIdx < 4) currentGroupIdx++;
  }

  return groups;
}
