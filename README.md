# CHITFLOW

A mobile-first **Chit Management Application** built with React, TypeScript, Vite, Tailwind CSS, and Firebase (Authentication, Cloud Firestore, and Cloud Functions).

## Features

- **Google Sign-In & Admin Allowlist**: Firebase Authentication restricted to authorized administrators (`admins/{uid}`, `admin: true` custom claims, or `VITE_ADMIN_EMAILS`).
- **Mobile-First Experience**: Responsive layout with a fixed 5-tab mobile bottom navigation (`Dashboard`, `Chits`, `Completed`, `History`, `Settings`) and a `258px` desktop sidebar.
- **Chit Schemes & Exact 10-Month Schedules**: Pre-seeded defaults for `₹1,00,000`, `₹50,000`, and `₹25,000` chits with exact integer-rupee auction, received, kasar, and per-member collection schedules (`src/config/chitFinancialConfig.ts`).
- **Unique Batch Codes & Flexible Registration**:
  - Admin-entered unique batch codes (e.g., `JAN26101` for `₹1L`, `MAR26501` for `₹50K`, `SEP26201` for `₹25K`).
  - Add 1–10 members dynamically with the `+` button; start date becomes compulsory once all 10 members are added.
  - Strict 10-digit Indian mobile number validation and duplicate prevention.
- **Monthly Payments & Analytics**: Atomic Firestore transactions for `Mark as Paid`, `Partial Payment`, and audited `Correct Payment` (without deleting original records), plus live progress bars and collection analytics.
- **Asked for Payment & Chit Done**: Track payout requests, cancellations (with preserved history), and actual chit distributions separately from monthly collections.
- **Completed Chits (View-Only Archive)**: Completed batches are moved out of **Chit Schemes** and browsable under **Completed Chits** using the same Scheme → Batch → Member flow in read-only mode.
- **Transaction Audit Ledger & CSV Reports**: Filterable `auditLogs` formatted in `Asia/Kolkata` (`DD MMM YYYY, hh:mm AM/PM`), in-app notifications, and 6 CSV exports from live Firestore data.
- **Native Phone Dialer**: Tap any member's mobile number to open `tel:+91...`.

## Tech Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, React Router DOM, Framer Motion, React Hook Form, Zod, Lucide React, Date-fns
- **Backend**: Firebase Authentication (Google Sign-In), Cloud Firestore, Cloud Functions (`asia-south1`), Firestore Security Rules & Indexes
- **Testing**: Vitest

## Project Structure

```text
src/
  components/common/   # AppShell, BrandLogo, ConfirmModal, ErrorBoundary, StatusBadge, StateViews
  config/              # firebase.ts, chitFinancialConfig.ts (+ Vitest tests)
  hooks/               # useAuth, useToast
  pages/               # Login, Dashboard, Schemes, ChitCalculation, CreateBatch,
                       # BatchDetails, MemberDetails, CompletedChits, Transactions, Reports, Settings
  services/            # auth, firestore, payment, distribution, audit
  styles/              # Tailwind v4 design tokens & global styles
  types/               # TypeScript domain types
  utils/               # INR/IST formatters, phone helpers, batch code guides, CSV export
functions/             # Firebase Cloud Functions (recordPaymentSecure, markChitDoneSecure)
firestore.rules        # Admin-only security rules & append-only ledgers
firestore.indexes.json # Firestore composite indexes
```

## Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your Firebase project values:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   VITE_ADMIN_EMAILS=your-admin@example.com
   VITE_USE_EMULATORS=false
   ```

3. **Deploy Firestore rules & indexes**:
   ```bash
   npx firebase login
   npx firebase use <your-project-id>
   npx firebase deploy --only firestore
   ```

4. **Create initial administrator document**:
   In **Firebase Console → Firestore Database**, create collection `admins` and add a document with:
   - **Document ID**: your Firebase Auth UID
   - **Fields**: `uid` (string), `email` (string), `displayName` (string), `role` (`"admin"`), `active` (`true`, boolean)

5. **Run locally**:
   ```bash
   npm run dev
   ```

6. **Run tests & production build**:
   ```bash
   npm test
   npm run build
   ```

## Security

- Never commit `.env` or Firebase credentials (already excluded via `.gitignore`).
- All Firestore access requires an active admin document in `admins/{uid}` or the `admin: true` custom claim.
- Payment records, distributions, audit logs, and completed chit archives are immutable/append-only.
- Before final production release, remove the temporary `TODO: DEV ONLY` **Complete Payment** helper button in `src/pages/BatchDetails.tsx` and `completeAllPaymentsForBatch` in `src/services/payment.service.ts`.

