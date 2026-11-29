# 🚀 Rummy-Mullai Palam - ലൈവ് ആക്കാനുള്ള ഗൈഡ് (Deployment Guide)

ഈ ഗെയിം ഇന്റർനെറ്റിൽ ലൈവ് ആക്കി ലോകത്തെവിടെയുമുള്ള ആളുകൾക്ക് മൊബൈലിലും കമ്പ്യൂട്ടറിലും കളിക്കാൻ സൗജന്യമായി ചെയ്യാവുന്ന ഏറ്റവും മികച്ച വഴികൾ താഴെ നൽകുന്നു:

---

## ഓപ്ഷൻ 1: Render.com വഴി സൗജന്യമായി 24/7 ലൈവ് ആക്കുക (ഏറ്റവും ശുപാർശ ചെയ്യുന്നത് ⭐)

**Render.com** പൂർണ്ണമായും സൗജന്യമായി Node.js, WebSockets (Socket.IO), റിയൽ-ടൈം മൾട്ടിപ്ലെയർ എന്നിവ സപ്പോർട്ട് ചെയ്യുന്നു. നിങ്ങളുടെ കമ്പ്യൂട്ടർ ഓഫ് ചെയ്താലും ഗെയിം 24 മണിക്കൂറും ഓൺലൈനിൽ ഉണ്ടാകും.

### ഘട്ടം 1: GitHub-ലേക്ക് കോഡ് അപ്‌ലോഡ് ചെയ്യുക
നിങ്ങളുടെ പ്രോജക്റ്റ് ഇതിനകം Git ആയി റെഡിയാണ്.
1. [github.com](https://github.com)-ൽ ലോഗിൻ ചെയ്ത് **"New Repository"** ക്ലിക്ക് ചെയ്യുക (പേര്: `rummy-mullai-palam`).
2. നിങ്ങളുടെ ടെർമിനലിൽ താഴെ പറയുന്ന കമാൻഡുകൾ നൽകുക:
   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/rummy-mullai-palam.git
   git branch -M main
   git push -u origin main
   ```

### ഘട്ടം 2: Render-ൽ ഡിപ്ലോയ് ചെയ്യുക
1. [render.com](https://render.com)-ൽ ഒരു സൗജന്യ അക്കൗണ്ട് ഉണ്ടാക്കുക (GitHub വഴി സൈൻ ഇൻ ചെയ്യാം).
2. ഡാഷ്‌ബോർഡിൽ മുകളിലുള്ള **"New +"** ബട്ടൺ അമർത്തി **"Web Service"** തിരഞ്ഞെടുക്കുക.
3. നിങ്ങളുടെ GitHub റിപോസിറ്ററി (`rummy-mullai-palam`) സെലക്ട് ചെയ്യുക.
4. താഴെ പറയുന്ന വിവരങ്ങൾ നൽകുക:
   - **Name**: `rummy-mullai-palam`
   - **Region**: Singapore / Frankfurt (ഏറ്റവും അടുത്തുള്ളത്)
   - **Runtime**: `Node`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Instance Type**: `Free`
5. **"Deploy Web Service"** ക്ലിക്ക് ചെയ്യുക!

🎉 **2 മിനിറ്റിനുള്ളിൽ** Render നിങ്ങൾക്ക് ഒരു സൗജന്യ ലൈവ് HTTPS URL തരും (ഉദാഹരണത്തിന്: `https://rummy-mullai-palam.onrender.com`).
ഈ ലിങ്ക് ലോകത്തെവിടെയുമുള്ള സുഹൃത്തുക്കൾക്ക് അയച്ചുകൊടുക്കാം, എല്ലാവർക്കും മൊബൈൽ ബ്രൗസറിൽ റൂം കോഡ് അടിച്ച് ലൈവായി ഒന്നിച്ച് കളിക്കാം!

---

## ഓപ്ഷൻ 2: Railway.app വഴി ഡിപ്ലോയ് ചെയ്യുക
1. [railway.app](https://railway.app)-ൽ ലോഗിൻ ചെയ്യുക.
2. "New Project" -> "Deploy from GitHub repo" തിരഞ്ഞെടുക്കുക.
3. തനിയെ Build ആയി 1 മിനിറ്റിൽ ലൈവ് ലിങ്ക് ലഭിക്കും.

---

## പ്രോജക്റ്റ് ക്രമീകരണങ്ങൾ (Settings Summary)
- **Port**: ക്ലൗഡ് പ്ലാറ്റ്‌ഫോമുകൾ നൽകുന്ന `process.env.PORT` തനിയെ ഉപയോഗിക്കും (ലോക്കലിൽ 3000).
- **WebSockets**: Socket.IO ക്ലൗഡ് ഡൊമെയ്‌നിലേക്ക് തനിയെ കണക്ട് ആകും.
- **Frontend**: Vite Build വഴി `dist/` ഫോൾഡർ പ്രൊഡക്ഷൻ-റെഡിയായി സെർവർ ചെയ്യപ്പെടുന്നു.
