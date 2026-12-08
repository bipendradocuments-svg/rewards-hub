# Rewards Hub

**Personal Membership, Loyalty & Travel Rewards Manager**

A modern, mobile-first Progressive Web App (PWA) for managing airline loyalty programmes, hotel memberships, credit card rewards, individual points expiry batches, travel bookings, vouchers, family pools, and valuation in one private command centre.

## Live HTTPS URL (Mobile & iPhone PWA Ready)

**https://bipendradocuments-svg.github.io/rewards-hub/**

---

## Key Capabilities

- **5 Primary Navigation Sections**: **Home**, **Memberships**, **Activity**, **Reminders**, and **Profile / Settings**, plus dedicated management hubs for **Vouchers & Benefits**, **Points Valuation**, **Family Profiles & Pools**, **Sync & Document Import**, and **Verified Rewards Q&A**.
- **Isolated Personal Vault vs Interactive Demo Mode**:
  - **Personal Vault** (`RewardsHubPersonalVault_v1`): Starts 100% clean with zero fake records for your private memberships.
  - **Demo Mode** (`RewardsHubDemoSandbox_v1`): Pre-seeded realistic airline, hotel, credit card, family pool, and expiring points batch records in an isolated IndexedDB database so exploring sample data never pollutes your real vault.
- **Granular Multi-Batch Expiry & Rolling Inactivity Tracking**:
  - Track separate points batches with independent expiry dates inside a single membership (e.g., KrisFlyer, Emirates Skywards, HDFC Infinia) with automatic **FIFO batch deduction** when redeeming or transferring points.
  - Track rolling inactivity rules (12 / 24 / 36 months from last qualifying transaction) for programmes like Marriott Bonvoy, Accor Live Limitless, and British Airways Avios.
- **10-Category Expiry & Reminder System**:
  - Configurable reminder lead-day milestones (`90d`, `60d`, `30d`, `7d`, `On expiry date`, plus custom day offsets).
  - Snooze, Mark-as-Completed, Reminder History log, Browser Web Push Notification alerts, `.ics` iCalendar download, and Email Summary Digest.
- **Honest Sync Centre & Local Document / Email Parser**:
  - Upload `.eml`, `.txt`, `.pdf`, `.csv`, or booking confirmations—or paste flight/hotel/voucher emails—and extract structured fields locally into a **mandatory Review & Confirmation screen** before saving.
  - Zero screen-scraping; never requests banking passwords, airline PINs, OTPs, or CVVs.
- **Rewards Valuation & Transfer Simulator**:
  - Configure per-programme `₹ / unit` redemption rates, track historical valuation snapshots, simulate card-to-partner transfer ratios, and strictly separate **Estimated Loyalty Currency Value** from **Guaranteed Face-Value Cash Vouchers**.
- **Family Membership Management**:
  - Manage household member profiles while keeping **Individual Balances** separate from **Officially Family-Pooled Programmes** (e.g., Emirates My Family, BA Household Account, Qatar Family Programme, Hilton Points Pooling) and shared vouchers.
- **Cloud-Ready Relational Schema (`supabase/schema.sql`)**:
  - Includes a complete 18-table PostgreSQL & Supabase migration script with Row-Level Security (RLS) policies for Phase 2 cloud OAuth deployment.

---

## Local Development

```bash
# Install dependencies
npm install

# Run unit & IndexedDB tests
npm test

# Build production TypeScript + PWA bundle
npm run build

# Start Vite dev server
npm run dev
```
