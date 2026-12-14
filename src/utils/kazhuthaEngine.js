// Client-side Kazhutha Kali (കഴുത കളി / Donkey) Authentic Kerala Card Game Engine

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

  if (isFirstTrickOfRound && !leadSuit) {
    const aceOfSpades = hand.find(c => c.suit === 'S' && c.rank === 'A');
    if (aceOfSpades) return [aceOfSpades];
  }

  if (!leadSuit) {
    return [...hand];
  }

  const sameSuit = hand.filter(c => c.suit === leadSuit);
  if (sameSuit.length > 0) {
    return sameSuit;
  }

  return [...hand];
}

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

// Strategic Kerala Kazhutha Kali Bot AI (Easy / Medium / Pro)
// Uses strictly public table info: knownVoids, cleared cards, opponent hand counts, trick order
export function chooseKazhuthaBotCard(
  hand,
  trick,
  leadSuit,
  isFirstTrickOfRound,
  remainingPlayersAfterMe = 1,
  difficulty = 'medium',
  context = {}
) {
  const playable = getPlayableKazhuthaCards(hand, leadSuit, isFirstTrickOfRound);
  if (playable.length === 0) return null;
  if (playable.length === 1) return playable[0];

  const sortedAsc = [...playable].sort(
    (a, b) => (KAZHUTHA_RANK_VALUE[a.rank] || 0) - (KAZHUTHA_RANK_VALUE[b.rank] || 0)
  );

  const deckCount = Math.max(1, Number(context?.deckCount || 1));
  const myId = context?.myId || null;
  const players = Array.isArray(context?.players) ? context.players : [];
  const knownVoids = context?.knownVoids || {};
  const discardedCards = Array.isArray(context?.discardedCards) ? context.discardedCards : [];
  const trickStarterIds = Array.isArray(context?.trickStarterIds) ? context.trickStarterIds : [];

  const mySuitCount = { S: 0, H: 0, C: 0, D: 0 };
  for (const c of hand) {
    if (mySuitCount[c.suit] !== undefined) mySuitCount[c.suit]++;
  }

  const seenSuitCount = { S: 0, H: 0, C: 0, D: 0 };
  for (const c of discardedCards) {
    if (seenSuitCount[c.suit] !== undefined) seenSuitCount[c.suit]++;
  }
  for (const play of (trick || [])) {
    if (play?.card && seenSuitCount[play.card.suit] !== undefined) {
      seenSuitCount[play.card.suit]++;
    }
  }

  const remainingOthersInSuit = { S: 0, H: 0, C: 0, D: 0 };
  for (const s of KAZHUTHA_SUITS) {
    remainingOthersInSuit[s] = Math.max(0, 13 * deckCount - mySuitCount[s] - seenSuitCount[s]);
  }

  const activeOpponents = players.filter(p => {
    if (p.id === myId || p.status !== 'active') return false;
    const cnt = typeof p.handCount === 'number' ? p.handCount : (p.hand?.length || 0);
    return cnt > 0;
  });

  const playedIds = new Set((trick || []).map(t => t.playerId));
  const remainingAfterOpps = activeOpponents.filter(
    p => !playedIds.has(p.id) && (trickStarterIds.length === 0 || trickStarterIds.includes(p.id))
  );

  const isPlayerVoid = (pid, suit) => {
    const v = knownVoids[pid];
    if (!v) return false;
    return Array.isArray(v) ? v.includes(suit) : (v instanceof Set ? v.has(suit) : false);
  };

  const countOppsKnownVoid = (suit) => activeOpponents.filter(p => isPlayerVoid(p.id, suit)).length;
  const anyRemainingAfterVoid = (suit) =>
    remainingOthersInSuit[suit] === 0 ||
    remainingAfterOpps.some(p => isPlayerVoid(p.id, suit));

  const minOppCards = activeOpponents.length > 0
    ? Math.min(...activeOpponents.map(p => (typeof p.handCount === 'number' ? p.handCount : (p.hand?.length || 13))))
    : 8;

  const is1v1 = activeOpponents.length === 1;

  // 1. LEADING A NEW TRICK
  if (!leadSuit) {
    if (difficulty === 'easy') {
      const safeLow = sortedAsc.filter(c => (KAZHUTHA_RANK_VALUE[c.rank] || 0) <= 9);
      const pool = safeLow.length > 0 ? safeLow : sortedAsc;
      return pool[Math.floor(Math.random() * Math.min(3, pool.length))];
    }

    let bestCard = sortedAsc[0];
    let bestScore = -Infinity;

    for (const c of playable) {
      const s = c.suit;
      const v = KAZHUTHA_RANK_VALUE[c.rank] || 5;
      const myCnt = mySuitCount[s] || 1;
      const othersHaveSuit = remainingOthersInSuit[s];
      const voidOppsCount = countOppsKnownVoid(s);
      const anyVoid = voidOppsCount > 0 || othersHaveSuit === 0;

      let score = 0;

      if (is1v1) {
        const opp = activeOpponents[0];
        const oppVoid = isPlayerVoid(opp.id, s) || othersHaveSuit === 0;
        if (oppVoid) {
          score -= 500;
        } else {
          score += Math.min(40, othersHaveSuit * 10);
          score += (15 - v) * 6;
          if (myCnt === 1 && v <= 7) score += 28;
          if (hand.length === 2 && v <= 8) score += 20;
        }
      } else {
        if (othersHaveSuit === 0) {
          score -= 400;
        } else {
          const isEarlySafeBurn =
            !anyVoid &&
            minOppCards >= 6 &&
            othersHaveSuit >= Math.max(4, activeOpponents.length * 2);

          if (v >= 11) {
            if (anyVoid) {
              score -= 220 + v * 6;
            } else if (isEarlySafeBurn) {
              score += (difficulty === 'pro' ? 58 : 42) + v * 2.5;
              if (myCnt === 1) score += 16;
            } else {
              score -= 40 + v * 5;
            }
          } else if (v <= 7) {
            score += 70 - v * 4;
            if (myCnt === 1) score += (difficulty === 'pro' ? 42 : 30);
            else if (myCnt === 2) score += 16;
            if (voidOppsCount > 0 && othersHaveSuit >= 2 && v <= 5) {
              score += (difficulty === 'pro' ? 35 : 20);
            }
          } else {
            if (anyVoid) {
              score -= 90 + v * 3;
            } else {
              score += 24 - v * 1.5;
              if (myCnt === 1) score += 14;
            }
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestCard = c;
      }
    }

    return bestCard;
  }

  // 2. CUTTING OFF-SUIT (VETTU!)
  const isCutting = playable[0].suit !== leadSuit;
  if (isCutting) {
    if (difficulty === 'easy') {
      const topChoices = sortedAsc.slice(-2);
      return topChoices[Math.floor(Math.random() * topChoices.length)];
    }

    let bestCut = sortedAsc[sortedAsc.length - 1];
    let bestScore = -Infinity;

    for (const c of playable) {
      const s = c.suit;
      const v = KAZHUTHA_RANK_VALUE[c.rank] || 5;
      const myCnt = mySuitCount[s] || 1;
      const voidOppsCount = countOppsKnownVoid(s);

      let score = v * 12;
      if (myCnt === 1 && v >= 8) {
        score += (difficulty === 'pro' ? 34 : 24);
      }
      if (remainingOthersInSuit[s] === 0 && v >= 6) {
        score += 30;
      } else if (voidOppsCount > 0 && v >= 8) {
        score += 18;
      }
      if (v <= 5) {
        score -= 25;
      }

      if (score > bestScore) {
        bestScore = score;
        bestCut = c;
      }
    }

    return bestCut;
  }

  // 3. FOLLOWING LEAD SUIT
  const highestSoFar = findHighestLeadSuitPlay(trick, leadSuit);
  const highVal = highestSoFar ? (KAZHUTHA_RANK_VALUE[highestSoFar.card.rank] || 0) : 0;

  // 3A: Safe duck -> shed HIGHEST card strictly below highVal!
  const safeLower = sortedAsc.filter(c => (KAZHUTHA_RANK_VALUE[c.rank] || 0) < highVal);
  if (safeLower.length > 0) {
    if (difficulty === 'easy' && safeLower.length > 1 && Math.random() < 0.25) {
      return safeLower[0];
    }
    return safeLower[safeLower.length - 1];
  }

  // 3B: All our cards beat highVal -> if LAST player in trick, dump HIGHEST card safely!
  if (remainingPlayersAfterMe === 0) {
    if (difficulty === 'easy' && sortedAsc.length > 1 && Math.random() < 0.35) {
      return sortedAsc[0];
    }
    return sortedAsc[sortedAsc.length - 1];
  }

  const highVettuDanger =
    anyRemainingAfterVoid(leadSuit) ||
    remainingOthersInSuit[leadSuit] < remainingPlayersAfterMe ||
    minOppCards <= 4;

  if (highVettuDanger) {
    return sortedAsc[0];
  }

  const highestMine = sortedAsc[sortedAsc.length - 1];
  const highestMineVal = KAZHUTHA_RANK_VALUE[highestMine.rank] || 0;
  if (
    difficulty === 'pro' &&
    highestMineVal >= 13 &&
    remainingOthersInSuit[leadSuit] >= remainingPlayersAfterMe * 2 &&
    minOppCards >= 6
  ) {
    return highestMine;
  }

  return sortedAsc[0];
}
