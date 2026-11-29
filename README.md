# ♠ ♥ Rummy - Mullai Palam (റമ്മി - മുല്ലപ്പാലം) ♦ ♣

A modern, high-performance, mobile-first 13-card Indian Rummy web application tailored for iOS & Android browsers. Play online over the internet, locally over Wi-Fi / Mobile Hotspot without internet, or completely offline against AI Bots.

---

## 🌟 Key Features

1. **Mobile-Compact Modern UI**
   - Sleek casino green felt table design.
   - Designed ergonomically for mobile thumb controls (portrait and landscape).
   - Audio synthesized with Web Audio API (deal, slide, snap, chime, victory fanfare) + mobile haptics.
   - Clean Malayalam & English labels.

2. **Multiplayer & Offline Modes**
   - **Online Multiplayer**: Host creates a private room, gets a 6-character room code, other players join, click Ready, and host starts.
   - **Local Hotspot / Wi-Fi**: Players connected to the same Wi-Fi or mobile hotspot can scan the generated QR code from their mobile camera to join without internet!
   - **Offline Solo vs Bots**: Play anytime without internet or server directly in your browser against smart AI bots.

3. **Room Host Custom Settings**
   - **Joker Mode**:
     - **Open Joker**: Wild joker card is visible to everyone from the start.
     - **Blind Joker (രഹസ്യ ജോക്കർ)**: The wild joker is hidden from players until a player forms their pure sequence and has discarded down to 13 cards.
   - **Drop Points**:
     - First Drop: 10, 20 (default), or 25 points.
     - Middle Drop: 30, 40 (default), or 50 points.
     - Wrong Show Penalty: 80 points.
   - **Match Format**:
     - **Pool 101 / 201**: Players accumulate penalty points across rounds. Players with points >= limit are eliminated until the last surviving player wins!
     - **Single Deal**: Best of 1 round.
   - **Player Capacity**: 2 to 6 players.

4. **Blind Joker Reveal Rule (പ്രത്യേക നിയമം)**
   - When Blind Joker mode is active, the wild card shows `? Blind Joker`.
   - When a player draws (now holding 14 cards) and completes their Pure Sequence (main rummy set without joker), they must discard a card.
   - Once holding 13 cards with a valid pure sequence, the secret wild joker is revealed to that player!
   - Hand cards matching the Joker rank (and printed jokers) activate a golden glowing aura (`joker-glow`) and badge so the player can immediately see their jokers!

5. **4-Slot Hand Organization (4 സെറ്റ് സ്ലോട്ടുകൾ)**
   - The user interface divides hand cards into 4 distinct slots:
     - **Slot 1**: 4 cards (Set 1)
     - **Slot 2**: 3 cards (Set 2)
     - **Slot 3**: 3 cards (Set 3)
     - **Slot 4**: 3 cards (Set 4)
   - Real-time slot evaluation tags: `Pure Seq` (Green), `2nd Seq` (Blue), `Set` (Purple), `Incomplete`.
   - Real-time Hand Score counter: Live updates as cards are arranged.
   - Auto-Sort / Auto-Group button for instant organization.

6. **Ephemeral Match Storage (ഡാറ്റ ക്ലീൻ-അപ്പ്)**
   - All room and match scores are kept in-memory during the game.
   - When the host closes the room or the match finishes, all match data is cleared.

7. **Custom Player Profile**
   - Any player can edit their display name at any time in the lobby or during the match.

---

## 🚀 How to Run

### 1. Start Server
Run the production server:
```bash
npm start
```
Or for development with live reload:
```bash
npm run dev
```

### 2. Connect from Mobile Devices
- Look at the console output for your local network IP (e.g., `http://192.168.x.x:3000`).
- Connect all mobile phones to the same Wi-Fi or Mobile Hotspot.
- Open the mobile browser (Safari on iPhone, Chrome on Android) and go to that address or scan the QR Code shown in the Lobby!

---

## 📜 13 Cards Rummy Rules Cheat-Sheet

1. **Deal**: 13 cards are dealt to each player. 1 wild joker card is cut from the shoe.
2. **Turn**: Draw 1 card from Closed Deck or Open Discard Pile, then Discard 1 card.
3. **Valid Declaration**:
   - Minimum 2 sequences required.
   - At least 1 must be a **Pure Sequence** (3+ cards of same suit in sequence without jokers).
   - At least 1 other sequence (can use jokers).
   - All other cards grouped into valid sequences or sets (3 or 4 cards of same rank with different suits).
