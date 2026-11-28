# SplitPay ⚡ Real-Time Group & Sub-Channel Expense Ledger

<div align="center">

![Next.js](https://img.shields.io/badge/Next.js-14-black?style=for-the-badge&logo=next.js)
![Capacitor](https://img.shields.io/badge/Capacitor-Android-119EFF?style=for-the-badge&logo=capacitor)
![Supabase](https://img.shields.io/badge/Supabase-Realtime%20DB-3ECF8E?style=for-the-badge&logo=supabase)
![TailwindCSS](https://img.shields.io/badge/Tailwind-CSS-38B2AC?style=for-the-badge&logo=tailwind-css)
![Status](https://img.shields.io/badge/Status-Active%20Beta-orange?style=for-the-badge)
![License](https://img.shields.io/badge/License-Proprietary%20%2F%20All%20Rights%20Reserved-red?style=for-the-badge)

<p align="center">
  A zero-trust, real-time group expense management and debt simplification platform engineered for <b>Desktop Web (PWA)</b> and <b>Native Android APK (`@capacitor/android`)</b>.
</p>

[📲 Download Latest APK](#-quick-apk-download) • [✨ Key Features](#-features--highlights) • [📸 Screenshots](#-app-showcase) • [🛠️ Setup Guide](#%EF%B8%8F-step-by-step-setup-guide) • [🤝 Contributing](#-contributing)

</div>

---

## ⚠️ Important Project Disclaimer

> [!WARNING]  
> **Development Status Notice:**  
> **SplitPay is an active, ongoing project and is not yet in its finalized production release state.**  
> Certain experimental features and UI modules may have known bugs or inconsistent behaviors depending on your Android OS version, OEM vendor skin (MIUI, OneUI, ColorOS, OxygenOS), and specific APK build installed.  
>  
> **Please download, test, and use this application at your own discretion.**

### 🐛 Current Known Issues & Limitations
1. **OEM UPI App Intent Filtering:** Certain vendor ROMs with aggressive battery management (e.g., Xiaomi MIUI, Oppo ColorOS) may block background intent launches to UPI apps (Google Pay, PhonePe, Paytm) unless the user manually grants the *"Display pop-up windows while running in the background"* permission.
2. **Native Camera vs. File Picker Fallback:** On select Android 13/14 devices, strict scoped storage policies may cause the AI Bill Scanner to default to the system image gallery picker instead of invoking the direct in-app camera viewfinder.
3. **Realtime WebSocket Reconnection on Sleep:** When your phone remains in deep sleep / battery saver mode, Supabase Realtime WebSocket connections may suspend and require 2–3 seconds to re-sync upon bringing the app back to the foreground.
4. **Offline Ledger Sync Conflicts:** Submitting multiple rapid expense requests while completely offline under poor network conditions may occasionally require a manual pull-to-refresh to resolve state synchronization.

---

## 📲 Quick APK Download

You can download and install the latest compiled Android APK directly onto your phone:

<div align="center">

<a href="https://github.com/PraneetBose/splitpay/releases/download/v1.0.0/SplitPay.apk">
  <img src="https://img.shields.io/badge/Download_APK-SplitPay_v1.0.0_Release-2ea44f?style=for-the-badge&logo=android&logoColor=white" alt="Download SplitPay APK" />
</a>

<br/><br/>

📦 **[👉 Click Here to Download SplitPay.apk (GitHub Release Direct Download)](https://github.com/PraneetBose/splitpay/releases/download/v1.0.0/SplitPay.apk)**  
🔖 *Or browse all assets and release notes on the [GitHub Releases](https://github.com/PraneetBose/splitpay/releases) page.*

</div>

> [!TIP]
> **Smooth Installation Guide (Handling Play Protect):**
> Because this APK is distributed directly outside the Google Play Store, Android scans direct APK downloads with Google Play Protect:
> 1. When prompted *"For your security, your phone is not allowed to install unknown apps from this source"*, tap **Settings** and enable **"Allow from this source"**.
> 2. If Play Protect displays *"Blocked by Play Protect"* or *"Unrecognized app"*, tap **More details** ➔ **Install anyway**.  
> SplitPay is digitally signed with an RSA-2048 Release Key and contains **zero ads, zero trackers, and zero telemetry**.

---

## 📸 App Showcase

<div align="center">
<table>
  <tr>
    <td align="center" width="50%">
      <b>Dashboard & Pending Settlements (Spider-Verse Theme)</b><br/>
      <img src="assets/screenshots/dashboard-spiderverse.jpg" width="360" alt="Dashboard Spider-Verse Theme" />
    </td>
    <td align="center" width="50%">
      <b>One-Tap Reminders & Settlements Modal</b><br/>
      <img src="assets/screenshots/reminders-settlements.jpg" width="360" alt="Reminders and Settlements" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <b>Profile, Friend Code & UPI Handle Settings</b><br/>
      <img src="assets/screenshots/profile-upi.jpg" width="360" alt="Profile Settings" />
    </td>
    <td align="center" width="50%">
      <b>Dynamic Theme & Appearance Studio</b><br/>
      <img src="assets/screenshots/theme-studio.jpg" width="360" alt="Theme Studio" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <b>Dark Knight / Wayne Tech Live Activity Feed</b><br/>
      <img src="assets/screenshots/dark-knight-feed.jpg" width="360" alt="Dark Knight Live Feed" />
    </td>
    <td align="center" width="50%">
      <b>Channel Expense Ledger & AI Bill Scanner</b><br/>
      <img src="assets/screenshots/channel-live.jpg" width="360" alt="Channel Live Ledger" />
    </td>
  </tr>
</table>
</div>

---

## ✨ Features & Highlights

* **Master Groups & Scoped Sub-Channels:** Create master workspaces with isolated sub-channel ledgers (`#general`, `#trip-expenses`, `#dinner`) so balances never cross-contaminate.
* **Universal Friend Identity Codes (`PRN-XXXX`):** Permanent database-backed alphanumeric identifiers allowing instant friend discovery and privacy-preserved group additions without exposing personal phone numbers.
* **Smart Debt Simplifier Algorithm:** Reduces multi-party debts down to the theoretical minimum number of transactions using a greedy creditor-debtor graph matching engine ($O(N \log N)$ complexity).
* **Multi-Theme Engine:** Real-time theme studio with animated overlays, sound effects, and tactile haptic feedback (featuring **Spider-Verse**, **Dark Knight / Wayne Tech**, **Neumorphic**, **Doctor Doom**, and **CRED Luxury**).
* **AI Bill Scanner & Receipt Audit:** Powered by Google Gemini Vision OCR to parse restaurant receipts, extract itemized prices, and verify UTR payment confirmations with anti-fraud duplicate detection.
* **Direct UPI Integrations:** Instant one-tap deep links into installed UPI clients (`tez://`, `phonepe://`, `paytmmp://`, `upi://`) alongside dynamic high-contrast QR generation for desktop browsers.

---

## 🛠️ Step-by-Step Setup Guide

Follow these steps to set up and run the project locally on your machine.

### Prerequisites
* **Node.js**: v18.17.0 or higher
* **npm**: v9.0.0 or higher
* **Android Studio**: Hedgehog (2023.1.1) or newer (for building the native Android APK)
* **Java Development Kit (JDK)**: OpenJDK 17

### 1. Clone the Repository
```bash
git clone https://github.com/PraneetBose/splitpay.git
cd splitpay
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to create your local environment file:
```bash
cp .env.example .env.local
```

Open `.env.local` and configure your credentials:
```env
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# Google Gemini Vision (OCR)
GEMINI_API_KEY=your_gemini_api_key

# Brevo OTP Services (Optional - Falls back to terminal console in development)
BREVO_API_KEY=your_brevo_api_key
BREVO_SENDER_EMAIL=auth@splitpay.app
BREVO_SENDER_NAME=SplitPay Verification

# Cryptographic HMAC Salt
OTP_SECRET_SALT=your_random_secure_salt_string_2026
```

### 4. Database Initialization (Supabase)
1. Head to your [Supabase Dashboard](https://supabase.com/dashboard).
2. Open the **SQL Editor**.
3. Run the complete schema script located at `supabase/schema.sql` to initialize tables, RLS security policies, real-time publications, and triggers.

### 5. Run Local Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📱 Building the Native Android APK

This project uses **Capacitor** to bridge Next.js to native Android.

### 1. Build Web Assets & Sync
```bash
npm run build
npx cap sync android
```

### 2. Open in Android Studio
```bash
npx cap open android
```

### 3. Build Safe Signed Release APK via Terminal
```bash
cd android
./gradlew assembleRelease
```
The compiled APK will be output at:
```
android/app/build/outputs/apk/release/app-release.apk
```

---

## 🔒 Authorship & Deep Watermark Verification

To protect against code theft and plagiarized forks, core algorithmic components in this repository contain invisible zero-width cryptographic steganographic watermarks.

You can verify the original creator signature on any protected file at any time:
```bash
node scripts/watermark.js verify src/lib/debt-simplifier.ts
node scripts/watermark.js verify src/context/ThemeContext.tsx
node scripts/watermark.js verify src/components/ThemeCustomizer.tsx
```

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!  
If you discover any bugs or want to help improve SplitPay:

1. **Fork the Repository**
2. **Create your Feature Branch** (`git checkout -b feature/AmazingFeature`)
3. **Commit your Changes** (`git commit -m 'Add some AmazingFeature'`)
4. **Push to the Branch** (`git push origin feature/AmazingFeature`)
5. **Open a Pull Request**

Please make sure to test your changes across both Web and Android environments before submitting PRs.

---

## 📄 License & Intellectual Property

This project is governed by a **Proprietary Source-Available License**.  
Copyright © 2026 **Praneet Bose**. All Rights Reserved.

* The code is made publicly available for educational, personal evaluation, and portfolio review purposes.
* Commercial redistribution, unauthorized copying, or republication of this software or its compiled binaries without explicit prior written consent from the author is strictly prohibited.
* For licensing inquiries or commercial use, contact the author.
