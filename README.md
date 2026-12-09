# JARVIS (Gemini)

A JARVIS-style voice assistant in one web page. Tap the orb, speak, and it answers out loud using Google Gemini.

- It starts listening when it opens (if your iPhone blocks that, touch the screen once). Say **“Talk to me, Jarvis”** for a spoken news briefing, or **“Jarvis, …”** to ask anything. The newspaper button gives the briefing too.
- Open it in Safari on iPhone, then Share › Add to Home Screen to use it like an app.
- Bring your own Gemini API key (free at https://aistudio.google.com/apikey). It is stored only in your browser on your device and sent only to Google.
- Optional Google Search grounding for current answers; sources appear under each reply.

## ULTRON

`ultron.html` is JARVIS's evil twin: the same voice assistant with a red, glitching core that has a face in it, a deep slow voice, and a theatrical villain personality. He still answers your questions properly; the menace is just an act.

- Say **“Ultron, …”** to ask anything, or **“Wake up, Ultron”** for a spoken report on the news.
- Ultron runs on **Claude Opus 5.5**, not Gemini. Paste an Anthropic API key in its Settings (create one at https://platform.claude.com/settings/keys). It is stored only in your browser on your device and sent only to Anthropic. API use is paid per use and billed to that Anthropic account, separately from any Claude plan.
- He searches the web for current answers and the news report, and the sources appear under each reply.
- Quick questions use low effort so he answers fast; the news report uses medium.
- If Claude's safety checks decline a request, Anthropic automatically retries it on its recommended fallback model.
- Switch between the two with the round button next to Settings in each page's header.

### ULTRON in the Claude app

`claude-app/ultron.html` is the version published as an artifact, so it opens inside the Claude app and on claude.ai. It thinks with Claude Opus 5.5 through your own Claude account (no API key), searches the web through the Parallel Search connector, and speaks with a Claude voice. Where the app offers it (the desktop app, Chrome-based browsers), there is a mic button; elsewhere, type or use your keyboard's dictation. Hands-free "Ultron, …" listening isn't possible inside the app.
