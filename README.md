# 🪙 GoldVault — Gold Portfolio Tracker

A beautiful, fully offline React Native app to track your gold holdings in India.

---

## Features

### 📊 Dashboard
- Live 24K / 22K / 18K gold rates in INR (auto-fetched)
- Total portfolio value at a glance
- P&L summary across all holdings
- Quick list of recent holdings

### ➕ Add Holdings
For each piece of gold, you can enter:
- **Name / Description** (e.g., "Mangalsutra", "5g Coin")
- **Carat** — 24K, 22K, 18K, 14K
- **Weight** in grams
- **Type** — Necklace, Ring, Earrings, Bracelet, Bangle, Anklet, Pendant, Coin, Bar, Other
- **Date of Purchase**
- **Bought Rate** (per gram) — with auto-fill from today's live rate
- **Making Charges** — as % of gold value or fixed ₹ amount
- **GST** — toggle 3% GST (Indian standard)
- **Full Breakdown** shown before saving: Gold Value → Making Charges → Subtotal → GST → Total Paid

### 💼 Portfolio
- Full list of all holdings with filters (All / 24K / 22K / 18K)
- Sort by: Date, Current Value, P&L%, Weight
- Portfolio composition chart by jewelry type
- Per-holding P&L badges

### 📈 Holding Detail
- Current market value vs total paid
- Return on gold-only cost vs total cost (including making + GST)
- Full cost breakdown table
- **Inflation Analysis** — does this holding beat India CPI inflation?
- Inflation surplus/shortfall in INR

### 💹 Live Rates
- Real-time gold rates fetched from free APIs
- 30-day price history chart (built automatically)
- Quick weight calculator (1g → 100g)
- International: USD/oz + USD-INR rate
- Pull-to-refresh

### 📉 Inflation Analysis
- Visual comparison: gold return vs India CPI inflation
- 6-year CPI bar chart
- Each holding rated: "Beats Inflation" or "Lags Inflation"
- Based on RBI CPI data (2015–2025)

---

## How Gold Rates Are Fetched

The app uses two free, no-key-required APIs:

1. **Gold API** (`api.gold-api.com`) → USD spot price for gold (per troy oz)
2. **Frankfurter v2** (`api.frankfurter.dev`) → USD to INR exchange rate

Formula:
```
INR/gram (24K) = (USD/troy_oz × USD_INR) / 31.1035
INR/gram (22K) = 24K rate × (22/24)
INR/gram (18K) = 24K rate × (18/24)
```

Requests time out after 10 seconds so an unavailable provider does not leave the
refresh spinner running indefinitely. The last successful rates remain cached
locally, and the app refreshes them at most once per local calendar day when it
opens (or whenever you manually refresh). A 90-day history is stored for the chart.

---

## Setup & Installation

### Prerequisites
- Node.js 18+
- Expo CLI: `npm install -g expo-cli`
- Expo Go app on your phone (iOS/Android)

### Install
```bash
cd GoldTracker
npm install
```

### Run
```bash
npx expo start
```

Scan the QR code with Expo Go on your phone.

### Build (standalone APK)
```bash
npm install -g eas-cli
eas login
eas build --platform android --profile preview
```

---

## Data Storage

All data is stored **100% locally** using `@react-native-async-storage/async-storage`.

| Key | Content |
|-----|---------|
| `@gold_holdings` | All your holding records |
| `@gold_rate_cache` | Last fetched live rate |
| `@gold_rate_history` | 90-day daily rate log |

No backend. No account. No cloud. Your data never leaves your phone.

---

## Project Structure

```
GoldTracker/
├── App.js                          # Navigation root
├── src/
│   ├── context/
│   │   └── GoldContext.js          # All state, storage, API logic
│   ├── screens/
│   │   ├── DashboardScreen.js      # Home / overview
│   │   ├── PortfolioScreen.js      # All holdings list
│   │   ├── AddHoldingScreen.js     # Add / edit form
│   │   ├── HoldingDetailScreen.js  # Single holding detail
│   │   ├── LiveRatesScreen.js      # Live rates + chart
│   │   └── InflationScreen.js      # Inflation analysis
│   └── utils/
│       ├── theme.js                # Colors, shadows
│       └── formatters.js           # INR, %, date, grams
```

---

## Customisation Tips

- **Change GST rate**: Edit `const GST_RATE = 3` in `AddHoldingScreen.js`
- **Add more carats**: Edit `CARATS` array in `AddHoldingScreen.js`
- **Add jewelry types**: Edit `JEWELRY_TYPES` array
- **Update inflation data**: Edit `INDIA_INFLATION_DATA` in `GoldContext.js`
- **Change refresh interval**: Edit `15 * 60 * 1000` in `GoldContext.js` (15 min default)
