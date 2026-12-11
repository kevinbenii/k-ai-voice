# K-AI voice

Website for K-AI, a clap-activated voice assistant for Windows, powered by Claude.

**Live site:** https://kevinbenii.github.io/k-ai-voice/ · **Trust Center:** https://kevinbenii.github.io/k-ai-voice/trust.html

## What's here

- Static HTML, CSS and JavaScript. No frameworks, no third-party scripts, no trackers.
- A live demo: clap twice into your mic (processed only in your browser) or press Wake to hear a spoken greeting with live weather.
- Self-hosted fonts (SIL Open Font License, licenses in `assets/fonts`).

## Security and accessibility

- Strict Content Security Policy with Trusted Types; the only outside request is the Open-Meteo weather API.
- Built to WCAG 2.2 AA. Every push runs axe-core, a CSP-violation check, a broken-link check, a secret scan and CodeQL.
- GitHub Actions are pinned to exact commits and kept current by Dependabot.
- Vulnerability disclosure: see [SECURITY.md](SECURITY.md).

## Run the checks locally

```
npm ci
npx playwright install chromium
python -m http.server 8080
npm run check -- http://127.0.0.1:8080
```

Built by Kevin Beni, University of South Carolina. An independent student project; not affiliated with Anthropic, Microsoft or any government agency.
