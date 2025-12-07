# Yeildin Protocol: Frontend Design Document

**Version**: 1.0  
**Date**: December 4, 2025  
**Author**: Manus AI
**Status**: Draft

---

## 1. Introduction

### 1.1. Purpose

This document outlines the complete frontend design for the **Yeildin Protocol**, translating its complex on-chain mechanics into a fast, intuitive, and visually engaging user experience. The design is guided by a **Retro Cyberpunk** aesthetic, emphasizing a dark, neon-infused interface that is both stylish and highly functional.

This guide is intended for frontend developers, UI/UX designers, and project managers to build a user interface that is consistent with the protocol's powerful features and the user's expectations for a cutting-edge DeFi application.

### 1.2. Design Philosophy

-   **Clarity in Complexity**: Abstract the protocol’s intricate backend logic (e.g., conditional valuation, algorithmic fees) into simple, understandable UI components. The user should feel powerful, not overwhelmed.
-   **Speed and Responsiveness**: The UI must feel instantaneous. All interactions, from button clicks to data loading, should provide immediate feedback through animations, loading states, and optimistic updates where appropriate.
-   **Immersive Aesthetics**: The retro cyberpunk theme is not just a skin; it informs the entire user experience. Neon glows, subtle CRT scan-line effects, and glitch animations will be used to provide feedback and enhance the feeling of interacting with a futuristic financial terminal.
-   **User Empowerment**: The design prioritizes giving users clear, actionable information and powerful tools (like the "Magic" buttons) to make informed decisions quickly.

---

## 2. Visual Identity & Theme: Retro Cyberpunk

### 2.1. Color Palette

The theme is built on a dark foundation with vibrant, glowing accents to create high contrast and a distinct neon-noir atmosphere.

| Color Role | Hex Code | Description |
| --- | --- | --- |
| **Primary Background** | `#0A0514` | A deep, dark purple, reminiscent of a midnight sky. |
| **Secondary Background** | `#1C122C` | A slightly lighter purple for modals, cards, and input fields. |
| **Primary Accent (Cyan)** | `#00FFFF` | The main interactive color for buttons, links, and active states. |
| **Secondary Accent (Magenta)**| `#FF00FF` | Used for highlights, charts, and secondary call-to-actions. |
| **Tertiary Accent (Yellow)** | `#FFFF00` | Used for warnings, alerts, and critical information. |
| **Primary Text** | `#E0D8F0` | A very light lavender for all body copy, ensuring readability. |
| **Secondary Text** | `#A094B8` | A muted lavender for labels, placeholders, and less critical info. |

### 2.2. Typography

-   **Headings (`H1`, `H2`, `H3`)**: **"VT323"** or a similar pixelated, retro-style font. Should have a subtle neon glow effect.
-   **Body & UI Text**: **"Inter"** or a similar clean, highly-readable sans-serif font. This contrast ensures that while the app is stylized, it remains perfectly usable.

### 2.3. Iconography & Effects

-   **Icons**: Minimalist, single-line icons with a neon glow on hover/active states.
-   **Effects**: A persistent, subtle **CRT scan-line overlay** on the main background. Interactive elements will feature a soft **neon glow** and subtle **glitch animations** on hover to provide feedback.

---

## 3. Component Library & Wireframes

This section details the core UI components of the application.

### 3.1. Main Layout & Header

-   **Description**: A persistent header provides global navigation and wallet connection status.
-   **Components**:
    -   **Logo**: "YEILDIN" text in the retro heading font, with a cyan neon glow.
    -   **Navigation Tabs**: "Deposit", "Withdraw", "Swap". The active tab glows brightly.
    -   **Wallet Connector**: A button displaying either "Connect Wallet" or the user's truncated wallet address (e.g., `4a2b...f8e1`). When connected, it has a cyan border.

### 3.2. Wallet Connection Modal

-   **Trigger**: Clicking "Connect Wallet".
-   **Appearance**: A modal window with the secondary background color.
-   **Content**: A list of supported Solana wallets (e.g., Phantom, Solflare, Backpack) with their logos. On hover, the selected wallet logo glows.
-   **States**: "Connecting..." (shows a loading spinner), "Error" (shows a yellow error message).

### 3.3. Core Interaction Terminal (Deposit/Withdraw/Swap)

This is the central component for all primary user actions, changing its content based on the selected tab.

-   **Appearance**: A card-like element with a dark background and a glowing border.
-   **Deposit Tab**:
    -   Input field for selecting a meme coin to deposit (with dropdown showing token icon, name, and balance).
    -   Input field for the amount.
    -   Read-only display showing the calculated USD value.
    -   "Deposit" button (Primary Accent color).
-   **Withdraw Tab**:
    -   Input field for the amount of YEILDIN LP tokens to burn.
    -   A dynamic list showing the proportional amount of each underlying token the user will receive.
    -   "Withdraw" button.
-   **Swap Tab**:
    -   Two input fields: "You Pay" and "You Receive" for selecting tokens and amounts.
    -   A toggle button to switch the input/output tokens.
    -   Displays key info: Price impact, slippage tolerance settings, and the calculated floor price.
    -   "Swap" button.

### 3.4. The "Magic" Buttons

As per the original prompt, these are the hero features of the UI, placed prominently.

-   **Location**: In the main hero section of the application, always visible.
-   **Appearance**: Large, distinct buttons with a pulsating magenta glow to draw attention.
-   **Magic Swap Button**:
    -   **Text**: "Magic Swap"
    -   **Action**: Opens a dedicated modal that simplifies the `shit_token -> SOL -> juicy_token` flow. The user selects the input and output tokens, and the UI abstracts the multi-leg swap into a single confirmation.
-   **Magic Liquidity Button**:
    -   **Text**: "Magic Liquidity"
    -   **Action**: Opens a modal for performing a one-click deposit and withdrawal, enabling users to rebalance their holdings within the pool atomically.

### 3.5. Stats & Information Displays

Real-time data should be displayed clearly throughout the app.

-   **Location**: A dedicated sidebar or a section below the main interaction terminal.
-   **Components**:
    -   **Redemption Rate Chart**: A real-time line chart (using the magenta accent color) showing the YEILDIN redemption rate over time.
    -   **Current Fees Display**: A small panel showing the current, dynamically-adjusted fees for Deposit, Withdraw, and Swap actions. The numbers should glow yellow to indicate they are variable.
    -   **Pool Info**: Displays information about the currently selected pool, including the underlying curve configuration and total value locked (TVL).

### 3.6. Create Pool Interface

-   **Trigger**: A "Create Pool" button in the header or a dedicated page.
-   **Appearance**: A multi-step modal or a full-page form.
-   **Steps**:
    1.  **Select Token**: User selects the meme coin to create a pool for.
    2.  **Configure Parameters**: The UI fetches the token's bonding curve config and displays it. The user can review the parameters.
    3.  **Upload Metadata**: Input fields for the LP token name and symbol. An upload field for the token image, which is sent to a blob storage service.
    4.  **Confirm & Deploy**: A final review screen showing all configurations. The "Deploy" button triggers a Jito bundle to create the pool and update the LP metadata atomically.

---

## 4. User Flows

### 4.1. Onboarding & First Deposit

1.  User lands on the page and sees the glowing "Connect Wallet" button.
2.  User clicks, selects their wallet from the modal, and approves the connection in the wallet extension.
3.  The button now shows their address, and the UI populates with their token balances.
4.  The user navigates to the "Deposit" tab.
5.  They select a supported meme coin from the dropdown.
6.  They enter an amount to deposit.
7.  The UI instantly displays the estimated USD value and the number of YEILDIN LP tokens they will receive.
8.  User clicks "Deposit". The wallet prompts for transaction approval.
9.  The UI shows a "Processing..." state with a glitch animation. Upon confirmation, a success notification appears.

### 4.2. Magic Swap Flow

1.  User clicks the pulsating "Magic Swap" button.
2.  A modal appears with two large token selectors: "From" and "To".
3.  User selects their input token (`shit_token`) and the desired output token (`juicy_token`).
4.  The UI fetches quotes and calculates the estimated output amount, displaying the full `shit_token -> SOL -> juicy_token` path for transparency.
5.  User clicks "Initiate Magic Swap".
6.  The wallet prompts for a single transaction approval (for the Jito bundle).
7.  The UI shows a unique animation indicating the bundle is being processed by Jito validators.
8.  Upon success, the user receives a notification and their balances are updated.

---

## 5. Technology Stack (Frontend)

| Category | Technology | Rationale |
| --- | --- | --- |
| **Framework** | Next.js (React) | For server-side rendering (fast initial load), static site generation, and API routes for caching. |
| **Styling** | Tailwind CSS | For rapid, utility-first styling that is highly customizable to achieve the cyberpunk theme. |
| **State Management**| Zustand | A lightweight, simple state management library perfect for managing global state like wallet connection and user balances. |
| **Data Fetching** | React Query (TanStack Query) | For managing server state, caching, and re-fetching of on-chain data, providing a responsive feel. |
| **Wallet Adapter** | Solana Wallet-Adapter | The official library for integrating multiple Solana wallets. |
| **Charts** | Recharts | A composable charting library that can be easily styled to match the neon theme. |
| **Animations** | Framer Motion | For creating the fluid animations, glows, and glitch effects required by the theme. |
