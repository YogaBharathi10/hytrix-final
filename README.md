# Hytrix CRM

A real-time lead management CRM built with Next.js, deployable to Vercel.

## Features
- 👥 Full lead management with status tracking
- 💬 WhatsApp integration with personalised messages
- 📊 Analytics dashboard
- 🔍 AI-powered online lead import (via web search)
- 🌐 Client online presence research
- 🔐 Email verification with magic links (EmailJS)
- 💾 Data persisted in browser localStorage

## Quick Deploy to Vercel

1. Push this folder to a GitHub repo
2. Import the repo at [vercel.com/new](https://vercel.com/new)
3. Add environment variables (see below)
4. Deploy!

## Environment Variables

Add these in Vercel → Project → Settings → Environment Variables:

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | ✅ Yes | Your Anthropic API key from [console.anthropic.com](https://console.anthropic.com) |
| `NEXT_PUBLIC_EMAILJS_PUBLIC_KEY` | ✅ For email | EmailJS public key |
| `NEXT_PUBLIC_EMAILJS_SERVICE_ID` | ✅ For email | EmailJS service ID |
| `NEXT_PUBLIC_EMAILJS_TEMPLATE_ID` | ✅ For email | EmailJS template ID |

## Local Development

```bash
cp .env.example .env.local
# Fill in your keys in .env.local

npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## EmailJS Setup

1. Sign up free at [emailjs.com](https://www.emailjs.com)
2. Add an Email Service (Gmail, Outlook, etc.)
3. Create a Template with variables: `{{to_email}}`, `{{to_name}}`, `{{magic_link}}`, `{{app_name}}`
4. Copy your Public Key, Service ID, and Template ID into env vars

## How API Keys Are Handled

- `ANTHROPIC_API_KEY` lives **only on the server** — it's never sent to the browser.
- All Claude API calls go through `/api/claude`, a Next.js API route that proxies requests server-side.
