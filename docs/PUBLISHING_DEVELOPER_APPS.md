# Publishing accounts: developer apps checklist

`Settings → Publishing accounts` lets the app post to YouTube, TikTok, Instagram, Facebook Pages, Threads, X, Pinterest, LinkedIn, Vimeo, Dailymotion and Telegram from your own accounts (APP-541, tracker owner row O-63). Before any of these can connect, you need to register a developer app on each platform you want to use, and tell that platform the exact addresses the app's sign-in window will use.

This is one-time setup per platform, on each platform's own developer site, under your own account. Nothing here can be done for you: most of these consoles ask for your business details and your agreement to that platform's developer terms.

The values below are read straight from the app's own code (`electron/publish-accounts.js`), so they will not drift from what the app actually sends.

## The five fixed redirect ports

Most platforms require you to register the exact redirect address in advance. The app always uses one of five ports on your own machine, trying each in turn until one is free:

```
http://127.0.0.1:38201/callback
http://127.0.0.1:38202/callback
http://127.0.0.1:38203/callback
http://127.0.0.1:38204/callback
http://127.0.0.1:38205/callback
```

Register **all five** wherever a platform asks for a redirect/callback URI — you don't know ahead of time which one will be free when you sign in.

## Per-platform setup

| Platform | Where to register the app | App type / product to pick | Redirect URI(s) to add | Scopes the app requests |
|---|---|---|---|---|
| **YouTube** | [Google Cloud Console](https://console.cloud.google.com/apis/credentials) | OAuth client ID, type **Desktop app** | None to register — a Desktop-app client accepts any loopback port automatically | `https://www.googleapis.com/auth/youtube.upload`, `https://www.googleapis.com/auth/youtube.readonly` |
| **TikTok** | [TikTok for Developers](https://developers.tiktok.com/) | App with **Login Kit** and **Content Posting API** products | `http://127.0.0.1:*/callback/` (wildcard port; note the trailing slash) | `video.upload,video.publish` |
| **Instagram (Reels)** | [Meta for Developers](https://developers.facebook.com/) | App with the **Instagram API with Instagram Login** product | The five fixed-port URIs above | `instagram_business_basic,instagram_business_content_publish` |
| **Facebook Pages** | Meta for Developers (same app or a new one) | **Facebook Login** product | The five fixed-port URIs above | `pages_manage_posts,pages_read_engagement,pages_show_list` |
| **Threads** | Meta for Developers | **Threads API** product | The five fixed-port URIs above | `threads_basic,threads_content_publish` |
| **X (Twitter)** | [X Developer Portal](https://developer.x.com/) | App using **OAuth 2.0** with PKCE | The five fixed-port URIs above | `tweet.write tweet.read users.read media offline.access` |
| **Pinterest** | [Pinterest Developers](https://developers.pinterest.com/) | App with API access | The five fixed-port URIs above | `boards:read,pins:read,pins:write` |
| **LinkedIn** | [LinkedIn Developer Portal](https://www.linkedin.com/developers/apps) | App with **Sign In with LinkedIn using OpenID Connect** and **Share on LinkedIn** products | The five fixed-port URIs above | `w_member_social openid profile` |
| **Vimeo** | [Vimeo Developer](https://developer.vimeo.com/apps) | App with upload scope requested | The five fixed-port URIs above | `upload public` |
| **Dailymotion** | [Dailymotion Studio](https://www.dailymotion.com/studio) → Settings → Account → API keys | A private API key (no OAuth app, nothing to register) | None — there is no browser sign-in step | `video.manage` (requested when the key is exchanged; the key itself grants access as your channel) |
| **Telegram (channel)** | [@BotFather](https://t.me/BotFather) in Telegram | A bot, added as an admin of your channel | None | — (uses the bot token directly) |

## What to paste back into the app

For every platform except Dailymotion and Telegram, the developer console gives you a **client ID** (and, for most of them, a **client secret**). Paste those into the matching fields under `Settings → Publishing accounts`, then press **Connect** — a browser window opens for you to sign in and approve access, and the app picks up the result on one of the five ports above.

- **Dailymotion**: paste the API key where the app asks for it; there is no browser step. The app signs in directly as the app itself (`grant_type=client_credentials`). The resulting token lasts 30 minutes with no refresh token, so press **Connect** again whenever you need a fresh one.
- **Telegram**: paste the bot token from @BotFather; there is no browser step either.

## Notes and caveats

- Everything above was checked against each platform's own developer documentation (dated 2026-12-09, Dailymotion rechecked 2026-12-20). Platforms do sometimes change their docs; if a sign-in fails in a way that looks like a wrong URL or scope, check the platform's current documentation before assuming the app's code is wrong.
- The TikTok token URL and scope text were written from documentation that would not fully load at the time (2026-12-09) — treat TikTok as the platform most likely to need adjustment if its sign-in fails.
- Keys and secrets you paste into `Settings → Publishing accounts` are stored locally; see [`docs/BYOK_PROVIDER_SETUP.md`](BYOK_PROVIDER_SETUP.md) for how that storage works for the app's other provider keys.
- This checklist only covers *connecting* each account (APP-541). Posting directly from the app to each platform (plan 51, phases 3–4) is separate, later work.
