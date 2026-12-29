# Adroa Domain

Company training portal (adroadomain.com) for MSSP customers: businesses sign up,
add employees and assign cybersecurity training hosted on LearnHouse
(learn.adroadomain.com). Also hosts the Virtual Certification Manager (`/vcm`).

- **Frontend:** Vite + React + Tailwind, deployed on Vercel
- **Auth & data:** Supabase (`supabase/*.sql` holds the schema and policy scripts)
- **Courses:** LearnHouse (self-hosted on AWS Lightsail)
- **Serverless:** `api/sso.ts` signs LearnHouse SSO tokens server-side

## Quick start
```bash
corepack enable
pnpm install
cp .env.example .env.local   # fill in values
pnpm dev
```

`pnpm build` runs the type check and production build. Vercel installs with pnpm
(`pnpm-lock.yaml`); don't commit a `package-lock.json`.

## Environment
See `.env.example`. Anything prefixed `VITE_` is public and ends up in the browser
bundle. Secrets (like `SSO_SECRET`) must never use that prefix.
