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

  // Build public suit-tracking statistics (zero hidden-card peeking!)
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

  // =========================================================================
  // 1. LEADING A NEW TRICK (!leadSuit)
  // =========================================================================
  if (!leadSuit) {
    // Easy mode: still sensible (avoids leading Aces/Kings when opponents are low), just less ruthless
    if (difficulty === 'easy') {
      const safeLow = sortedAsc.filter(c => (KAZHUTHA_RANK_VALUE[c.rank] || 0) <= 9);
      const pool = safeLow.length > 0 ? safeLow : sortedAsc;
      return pool[Math.floor(Math.random() * Math.min(3, pool.length))];
    }

    // Score every playable card logically to maximize escape chance & avoid eating Vettus!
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
        // 1v1 ENDGAME: NEVER lead a suit our last opponent is void in! (They'd Vettu us immediately!)
        const opp = activeOpponents[0];
        const oppVoid = isPlayerVoid(opp.id, s) || othersHaveSuit === 0;
        if (oppVoid) {
          score -= 500;
        } else {
          // Prefer suits opponent definitely holds plenty of
          score += Math.min(40, othersHaveSuit * 10);
          // Lead LOW cards so opponent is forced to beat us and take the dangerous lead!
          score += (15 - v) * 6;
          // If leading a low singleton (<=7), emptying that suit gives us a Vettu weapon next turn!
          if (myCnt === 1 && v <= 7) score += 28;
          // If we only have 2 cards left and opponent has >= 2, shedding the lower safe card sets up a 1-card escape!
          if (hand.length === 2 && v <= 8) score += 20;
        }
      } else {
        // MULTI-PLAYER STRATEGY
        if (othersHaveSuit === 0) {
          // NOBODY holds this suit -> instant self-suicide Vettu! Never lead it!
          score -= 400;
        } else {
          const isEarlySafeBurn =
            !anyVoid &&
            minOppCards >= 6 &&
            othersHaveSuit >= Math.max(4, activeOpponents.length * 2);

          if (v >= 11) {
            // High card (J, Q, K, A)
            if (anyVoid) {
              // Someone is ALREADY void -> leading a high card is a death trap!
              score -= 220 + v * 6;
            } else if (isEarlySafeBurn) {
              // Early game when everyone still holds this suit: smartly burn A/K/Q safely before voids form!
              score += (difficulty === 'pro' ? 58 : 42) + v * 2.5;
              if (myCnt === 1) score += 16; // Burning a singleton A/K safely ALSO creates a void!
            } else {
              // Mid/late game: avoid exposing high cards on lead!
              score -= 40 + v * 5;
            }
          } else if (v <= 7) {
            // Safe low card (2..7)
            score += 70 - v * 4;
            // Short suit low lead -> builds a void cleanly for future Vettu attacks!
            if (myCnt === 1) score += (difficulty === 'pro' ? 42 : 30);
            else if (myCnt === 2) score += 16;
            // Smart trap: leading a tiny 2..5 into a suit where 1 opponent is void forces another opponent
            // with higher cards to eat the Vettu while WE stay safely underneath!
            if (voidOppsCount > 0 && othersHaveSuit >= 2 && v <= 5) {
              score += (difficulty === 'pro' ? 35 : 20);
            }
          } else {
            // Medium card (8, 9, 10)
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

  // =========================================================================
  // 2. CUTTING OFF-SUIT (VETTU!) -> We are 100% safe! Dump worst high card!
  // =========================================================================
  const isCutting = playable[0].suit !== leadSuit;
  if (isCutting) {
    if (difficulty === 'easy') {
      // Easy still dumps one of its top 2 highest cards (never dumps a 2 over an Ace!)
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

      // Primary priority: ALWAYS dump highest dangerous ranks (A, K, Q, J, 10) onto the victim!
      let score = v * 12;

      // Huge tactical bonus: dumping a high singleton (e.g. lone K/Q/J/10) ALSO creates a brand-new void!
      if (myCnt === 1 && v >= 8) {
        score += (difficulty === 'pro' ? 34 : 24);
      }

      // Bonus for unloading cards of a "dead/trap" suit where opponents are already void!
      if (remainingOthersInSuit[s] === 0 && v >= 6) {
        score += 30;
      } else if (voidOppsCount > 0 && v >= 8) {
        score += 18;
      }

      // Strongly avoid throwing away precious low escape cards (2..5) when higher cards exist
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

  // =========================================================================
  // 3. FOLLOWING LEAD SUIT
  // =========================================================================
  const highestSoFar = findHighestLeadSuitPlay(trick, leadSuit);
  const highVal = highestSoFar ? (KAZHUTHA_RANK_VALUE[highestSoFar.card.rank] || 0) : 0;

  // Subcase 3A: We hold cards strictly LOWER than highVal -> SAFE DUCK!
  // Shed the HIGHEST safe card just below highVal (classic logical Kazhutha play!)
  const safeLower = sortedAsc.filter(c => (KAZHUTHA_RANK_VALUE[c.rank] || 0) < highVal);
  if (safeLower.length > 0) {
    if (difficulty === 'easy' && safeLower.length > 1 && Math.random() < 0.25) {
      return safeLower[0];
    }
    return safeLower[safeLower.length - 1];
  }

  // Subcase 3B: ALL our cards of leadSuit are HIGHER than highVal!
  // If we are the LAST player in the trick -> NOBODY can Vettu us! Dump our HIGHEST card safely!
  if (remainingPlayersAfterMe === 0) {
    if (difficulty === 'easy' && sortedAsc.length > 1 && Math.random() < 0.35) {
      return sortedAsc[0];
    }
    return sortedAsc[sortedAsc.length - 1];
  }

  // Players are still left to play after us:
  const highVettuDanger =
    anyRemainingAfterVoid(leadSuit) ||
    remainingOthersInSuit[leadSuit] < remainingPlayersAfterMe ||
    minOppCards <= 4;

  if (highVettuDanger) {
    // High chance a player after us will Vettu! Play our LOWEST card above highVal
    // so another player between us and the cutter might overtake it and absorb the Vettu instead!
    return sortedAsc[0];
  }

  // Safe early/mid trick where everyone after us almost certainly holds leadSuit:
  // Pro/Medium can safely burn an Ace/King now while nobody is void yet!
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

  // Otherwise play lowest card above highVal (minimizing risk of taking lead if someone beats it)
  return sortedAsc[0];
}
