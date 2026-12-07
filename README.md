# ExpenseFlow AI

A premium, production-ready SaaS expense tracker with a Linear/Vercel/Stripe-grade UI. Track expenses, plan budgets, scan receipts, and unlock AI-powered insights — built with Next.js, React 19, TypeScript, and Tailwind CSS.

## ✨ Features

- **Dashboard** — today/week/month/total expenses, current balance, remaining budget, savings
- **Expense management** — CRUD, duplicate, notes, tags, receipts, 10 categories, 8 payment methods (Cash, Bank, bKash, Nagad, Rocket, PayPal…)
- **Income tracker** — salary, freelancing, business, bonus, investment, other
- **Budget planner** — animated progress bars, over-budget alerts and warning badges
- **Bill reminders** — 3 days / 1 day / due-today states, recurring frequency
- **Analytics** — spending trends, category pie, income vs expense, 6 key statistics
- **AI insights** — generated from your real data (swap in Claude for live generation)
- **Receipt scanner** — simulated AI scan that auto-fills the expense form
- **Savings goals** — targets with contributions and progress
- **Reports** — daily/weekly/monthly/yearly/custom with CSV, Excel, and PDF export
- **Settings** — profile, currency, theme, timezone, language
- **Dark & light mode**, glassmorphism, skeleton loading, empty states, responsive mobile-first layout

## 🚀 Getting started

```bash
npm ci
npm run dev
```

Configure the required environment variables in `.env.local` before starting the app:

```env
MONGODB_URI=
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
FIREBASE_ADMIN_PROJECT_ID=
FIREBASE_ADMIN_CLIENT_EMAIL=
FIREBASE_ADMIN_PRIVATE_KEY=
```

The Firebase Admin values must come from a service account for the same Firebase project used by the client app. Store the private key securely and encode line breaks as `\n`. Create an account at `/register`, then open `/dashboard`; dashboard data is stored in MongoDB and scoped to the authenticated Firebase user.

## 🧱 Tech stack

Next.js (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Firebase Auth · MongoDB + Mongoose · Framer Motion · Recharts · React Hook Form + Zod · Lucide

## 📁 Structure

```
src/app            # routes: /, /login, /register, /forgot-password, /dashboard/*
src/components     # ui primitives, landing sections, dashboard widgets
src/lib            # data store, analytics, formatting, theme
src/types          # domain types & constants
```

## 🗺️ Roadmap

Cloudinary uploads, Claude OCR + insights, Stripe + SSLCommerz billing, team workspace, and an admin panel. See [PLAN.md](./PLAN.md) for the full plan.

## 🧑‍💻 Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start dev server (Turbopack) |
| `npm run build` | Production build |
| `npm run start` | Serve production build |
| `npm run lint` | ESLint |
