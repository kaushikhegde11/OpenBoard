# Security

OpenBoard is a single-user app that runs on your own computer and reads and writes files in one folder. This page covers what it protects against, what was checked, and how to host it safely.

## Threat model

| Risk | Why it matters | What OpenBoard does |
|---|---|---|
| Someone on your network opens your board | The server can rename, move and trash files in your board folder | Listens on `127.0.0.1` only by default. It **refuses to start** on a network address unless `OPENBOARD_PASSCODE` is set |
| A website you visit talks to your local OpenBoard (DNS rebinding) | A malicious page can point its own domain at `127.0.0.1` | Every request's `Host` must be `localhost`, `127.0.0.1`, the configured `HOST`, or a name in `OPENBOARD_ALLOWED_HOSTS`; anything else gets `421` |
| A website you visit sends requests to OpenBoard (CSRF) | It could create, edit or trash items | State-changing API calls with a foreign `Origin` are refused (`403`); JSON bodies also require a CORS preflight that OpenBoard never grants |
| A malicious image file | Image decoders are a classic attack surface | Uploads must decode as a real image (the extension alone isn't trusted). Decoding is capped at 200 megapixels to stop decompression bombs. sharp/libvips are kept on patched versions |
| An SVG with embedded script | Opening `/files/x.svg` could run script in OpenBoard's origin | All image responses carry `Content-Security-Policy: default-src 'none'; …; sandbox` and `X-Content-Type-Options: nosniff`, so scripts in images never run |
| Path tricks (`../`) | Reading or writing outside the board folder | Every path is resolved and checked against the board root; the hidden `.openboard/` data folder is never served |
| Clickjacking and injection in the app itself | | Production builds send a strict CSP (`script-src 'self'`, no objects, no framing), `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` and `Cross-Origin-Opener-Policy` |
| Unsafe source links | `javascript:` URLs in a "source link" | Only `http:` and `https:` links are stored (checked on the server) and they open with `rel="noopener noreferrer"` |
| Leaking internals in errors | Stack traces and paths | Unexpected server errors return a generic message; details are logged in your terminal only |
| Losing files | | OpenBoard never deletes images. "Move to trash" moves them into `.openboard/trash/` so you can restore them |

## Audit (16 October 2026)

- `npm audit`: **0 known vulnerabilities** after upgrading `sharp` from 0.34.5 to **0.35.5**. 0.34.5 bundled libvips, libheif and librsvg versions with high-severity advisories (GHSA-f88m-g3jw-g9cj, GHSA-rgj7-g3m4-5g8c, GHSA-wq5f-xc86-pv6w).
- Manual review and live tests against a running server:

| Check | Result |
|---|---|
| Request with a foreign `Host` header | 421, refused |
| Cross-site `POST` with a foreign `Origin` | 403, refused |
| Same-origin `POST` | 200, allowed |
| Upload of a non-image renamed `.png` | 400, rejected |
| Image responses | CSP `sandbox` and `nosniff` present |
| `GET /files/.openboard/db.json` | 403 |
| `GET /thumbs/../../../etc/passwd` | 400 |
| `HOST=0.0.0.0` without a passcode | server refuses to start |
| Passcode: none / wrong / right | 401 / 401 / 200 |

Run `npm audit` yourself after `npm install`; new advisories appear over time.

## Hosting safely

1. **Just you, on this computer:** the defaults (`HOST=127.0.0.1`) are the safest option.
2. **Your other devices, anywhere (recommended):** keep `HOST=127.0.0.1` and use [Tailscale](https://tailscale.com) (free personal plan) with `tailscale serve --bg 5173`. Only devices signed in to your Tailscale account can reach it, traffic is encrypted, and you get a real `https://` address. Add that name to `OPENBOARD_ALLOWED_HOSTS`.
3. **Your home network:** set `HOST=0.0.0.0` **and** a long `OPENBOARD_PASSCODE`. Plain `http://` on a LAN is not encrypted, so only do this on a network you trust.
4. **Never** port-forward OpenBoard to the public internet. It's built for one person, not for public hosting.

## Reporting a vulnerability

Please open a private security advisory on the GitHub repository (Security, then "Report a vulnerability") rather than a public issue.
