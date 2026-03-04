# Neyo Fruit Stock

Live stock · Fruit value · trade and more.

## Dev
```bash
npm install
npm run dev
```

## Deploy Netlify
- Build command: `npm run build`
- Publish directory: `dist`

### Environment variables (Netlify → Site settings → Environment variables)
Required for Trades (accounts + global trades + chat):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Optional for Stock (more reliable parsing):
- `OPENAI_API_KEY`
- `OPENAI_MODEL` (optional)

## Supabase setup
1) Create a Supabase project.
2) In Supabase SQL editor, run `supabase/schema.sql`.
3) Enable Email/Password auth (Auth → Providers).
4) Copy `Project URL` + `anon public` key into Netlify env vars above.

