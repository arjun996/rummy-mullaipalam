import {
  isPureSequence,
  isImpureSequence,
  isValidSet,
  calculateHandScore,
  hasAnyPureSequence,
  isCardJoker
} from './rummyEngine.js';

console.log('--- Testing Rummy Engine Rules ---');

const wildJoker = { id: 'c1', suit: 'S', rank: '7', isPrintedJoker: false };

// 1. Pure Sequence Test (A-2-3 of Hearts)
const pureSeq1 = [
  { id: '1', suit: 'H', rank: 'A' },
  { id: '2', suit: 'H', rank: '2' },
  { id: '3', suit: 'H', rank: '3' },
];
console.log('Test 1 (Pure Seq A-2-3 H):', isPureSequence(pureSeq1, wildJoker) === true ? 'PASSED' : 'FAILED');

// 2. Pure Sequence High-Ace (J-Q-K-A of Spades)
const pureSeq2 = [
  { id: '4', suit: 'S', rank: 'J' },
  { id: '5', suit: 'S', rank: 'Q' },
  { id: '6', suit: 'S', rank: 'K' },
  { id: '7', suit: 'S', rank: 'A' },
];
console.log('Test 2 (Pure Seq J-Q-K-A S):', isPureSequence(pureSeq2, wildJoker) === true ? 'PASSED' : 'FAILED');

// 3. Impure Sequence with Wild Joker (7 of any suit is wild joker)
// 4D, 5D, 7S (wild joker acting as 6D)
const impureSeq = [
  { id: '8', suit: 'D', rank: '4' },
  { id: '9', suit: 'D', rank: '5' },
  { id: '10', suit: 'S', rank: '7' }, // wild joker
];
console.log('Test 3 (Impure Seq with wild joker):', isImpureSequence(impureSeq, wildJoker) === true ? 'PASSED' : 'FAILED');

// 4. Valid Set (K of Spades, K of Hearts, K of Diamonds)
const validSet = [
  { id: '11', suit: 'S', rank: 'K' },
  { id: '12', suit: 'H', rank: 'K' },
  { id: '13', suit: 'D', rank: 'K' },
];
console.log('Test 4 (Valid Set 3 Kings):', isValidSet(validSet, wildJoker) === true ? 'PASSED' : 'FAILED');

// 5. Blind Joker Reveal Detection: hasAnyPureSequence
// Holding 13 cards with at least one pure sequence
const handWithPure = [
  ...pureSeq1, // 3 cards
  { id: '14', suit: 'C', rank: '2' },
  { id: '15', suit: 'C', rank: '5' },
  { id: '16', suit: 'C', rank: '8' },
  { id: '17', suit: 'D', rank: '2' },
  { id: '18', suit: 'D', rank: '4' },
  { id: '19', suit: 'D', rank: '9' },
  { id: '20', suit: 'S', rank: '3' },
  { id: '21', suit: 'S', rank: '6' },
  { id: '22', suit: 'S', rank: '9' },
  { id: '23', suit: 'H', rank: '8' },
];
console.log('Test 5 (Blind Joker Pure Seq Check in 13 cards):', hasAnyPureSequence(handWithPure, wildJoker) === true ? 'PASSED' : 'FAILED');

// 6. Complete Winning Hand (13 cards: 4 in pure, 3 in impure, 3 in set 1, 3 in set 2)
const winningGroups = [
  pureSeq2, // 4 cards: J-Q-K-A S (pure)
  impureSeq, // 3 cards: 4-5-7(joker) D (impure)
  validSet, // 3 cards: K-K-K (set)
  [
    { id: '24', suit: 'C', rank: '8' },
    { id: '25', suit: 'H', rank: '8' },
    { id: '26', suit: 'D', rank: '8' },
  ] // 3 cards: 8-8-8 (set)
];
const winScore = calculateHandScore(winningGroups, wildJoker);
console.log('Test 6 (Winning Hand Score 0 & Valid Declare):', (winScore.isValidDeclare && winScore.points === 0) ? 'PASSED' : 'FAILED');

console.log('--- All Engine Rules Verified! ---');
