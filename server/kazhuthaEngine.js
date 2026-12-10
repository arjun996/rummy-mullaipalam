// Kazhutha Kali (കഴുത കളി / Donkey) Authentic Kerala Card Game Engine

export const KAZHUTHA_SUITS = ['S', 'H', 'C', 'D'];
export const KAZHUTHA_RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const KAZHUTHA_RANK_VALUE = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8,
  '9': 9, '10': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14
};

export function createKazhuthaDeck(deckCount = 1) {
  const count = Math.max(1, Math.min(2, Number(deckCount) || 1));
  const cards = [];
  let seq = 1;
  for (let d = 1; d <= count; d++) {
    for (const suit of KAZHUTHA_SUITS) {
      for (const rank of KAZHUTHA_RANKS) {
        cards.push({
          id: `kz_${d}_${suit}_${rank}_${seq++}`,
          suit,
          rank,
          value: KAZHUTHA_RANK_VALUE[rank]
        });
      }
    }
  }
  // Fisher-Yates shuffle
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function sortKazhuthaHand(hand) {
  const suitIdx = { S: 0, H: 1, C: 2, D: 3 };
  return [...hand].sort((a, b) => {
    if (suitIdx[a.suit] !== suitIdx[b.suit]) {
      return suitIdx[a.suit] - suitIdx[b.suit];
    }
    return (KAZHUTHA_RANK_VALUE[a.rank] || 0) - (KAZHUTHA_RANK_VALUE[b.rank] || 0);
  });
}

export function getPlayableKazhuthaCards(hand, leadSuit, isFirstTrickOfRound = false) {
  if (!hand || hand.length === 0) return [];

  // Very first play of the round MUST be Ace of Spades if player holds it
  if (isFirstTrickOfRound && !leadSuit) {
    const aceOfSpades = hand.find(c => c.suit === 'S' && c.rank === 'A');
    if (aceOfSpades) return [aceOfSpades];
  }

  // Leading a new trick: any card is playable
  if (!leadSuit) {
    return [...hand];
  }

  // Following suit: MUST play leadSuit if holding any
  const sameSuit = hand.filter(c => c.suit === leadSuit);
  if (sameSuit.length > 0) {
    return sameSuit;
  }

  // No cards of leadSuit -> VETTU (Cut)! Any card can be played!
  return [...hand];
}

// Find the entry in current trick with the highest card of leadSuit
export function findHighestLeadSuitPlay(trick, leadSuit) {
  let highest = null;
  for (const play of trick) {
    if (play.card.suit === leadSuit) {
      const val = KAZHUTHA_RANK_VALUE[play.card.rank] || 0;
      if (!highest || val > (KAZHUTHA_RANK_VALUE[highest.card.rank] || 0)) {
        highest = play;
      }
    }
  }
  return highest;
}

// Smart Easy / Medium / Pro Kazhutha Bot AI
export function chooseKazhuthaBotCard(hand, trick, leadSuit, isFirstTrickOfRound, remainingPlayersAfterMe = 1, difficulty = 'medium') {
  const playable = getPlayableKazhuthaCards(hand, leadSuit, isFirstTrickOfRound);
  if (playable.length === 0) return null;
  if (playable.length === 1) return playable[0];

  const sortedAsc = [...playable].sort((a, b) => (KAZHUTHA_RANK_VALUE[a.rank] || 0) - (KAZHUTHA_RANK_VALUE[b.rank] || 0));

  if (difficulty === 'easy') {
    return playable[Math.floor(Math.random() * playable.length)];
  }

  // 1. Leading a new trick
  if (!leadSuit) {
    if (difficulty === 'pro') {
      // Pro leads a mid/low card from a suit with fewer cards to create a void quickly for Vettu!
      const suitCounts = {};
      for (const c of hand) {
        suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
      }
      const candidates = [...playable].sort((a, b) => {
        const scDiff = (suitCounts[a.suit] || 0) - (suitCounts[b.suit] || 0);
        if (scDiff !== 0) return scDiff;
        return (KAZHUTHA_RANK_VALUE[a.rank] || 0) - (KAZHUTHA_RANK_VALUE[b.rank] || 0);
      });
      return candidates[0];
    }
    return sortedAsc[0];
  }

  // 2. Cutting off-suit (VETTU!) -> Dump HIGHEST dangerous card onto the victim!
  const isCutting = playable[0].suit !== leadSuit;
  if (isCutting) {
    return sortedAsc[sortedAsc.length - 1];
  }

  // 3. Following Lead Suit
  const highestSoFar = findHighestLeadSuitPlay(trick, leadSuit);
  const highVal = highestSoFar ? (KAZHUTHA_RANK_VALUE[highestSoFar.card.rank] || 0) : 0;

  // Cards strictly lower than current highest -> safe duck!
  const safeLower = sortedAsc.filter(c => (KAZHUTHA_RANK_VALUE[c.rank] || 0) < highVal);
  if (safeLower.length > 0) {
    // Shed the HIGHEST safe card below highVal (classic Pro Kazhutha strategy!)
    return safeLower[safeLower.length - 1];
  }

  // All our cards beat highVal:
  // If we are the LAST player in the trick (nobody left to Vettu us!), dump our HIGHEST card safely!
  if (remainingPlayersAfterMe === 0 && difficulty === 'pro') {
    return sortedAsc[sortedAsc.length - 1];
  }

  // Otherwise play our lowest card above highVal
  return sortedAsc[0];
}
