# SwarmCord

Zero-logging Discord-style peer-to-peer communication running directly between browsers over **WebRTC**, **magnet links**, and an ephemeral stateless signaling relay.

**[Launch Live App](https://ais-pre-ykqyzzrqbxaesahfqher7r-787775893512.us-west2.run.app)** · **[GitHub Pages Landing Site](./docs/index.html)**

---

## What SwarmCord Does

SwarmCord lets groups and pairs chat, talk, stream screens, and manage community permissions without archiving chat logs or media on central application servers.

- **1-on-1 Direct P2P Messaging & Calling**: Add people directly by searching their profile name in the ephemeral RAM-only peer directory, sharing or pasting a personal `?dm=` invite link, or clicking **Direct Message (P2P)** on any server member. Automatically establishes a dedicated two-person WebRTC tunnel for chat, file attachments, voice calls, screen sharing, and soundboard clips.
- **Magnet-Link Servers & Channels**: Spin up communities identified by a 40-character BitTorrent-style `magnet:?xt=urn:btih:` hash with multiple text/voice channels, custom icons, and custom banners. Every session starts with zero preloaded servers.
- **Voice Channels & Live Soundboard**: Low-latency WebRTC voice channels with speaking rings, mute/deafen controls, and 6 synthesized soundboard clips mixed directly into the outgoing peer audio stream.
- **Screen Sharing & Canvas Broadcast**: Share a desktop display/window or broadcast a live canvas video feed across connected voice or DM participants.
- **Customizable RBAC Roles**: Create hierarchical server roles with custom colors, member hoisting, and granular channel/admin permissions.
- **Identity, Drawn Avatars & Optional Claimed Accounts**: First-time visitors enter a username and start with an automatically generated doodle avatar (with optional drawing pad or image upload and custom profile banners). Optionally claim your profile with email and password via Firebase Auth to sync your server bookmarks across devices—while keeping all messages zero-log in browser RAM.
- **Panic Wipe**: The red shield-slash button at the bottom of the left rail immediately disconnects active streams and P2P meshes, signs out if claimed, resets your peer identity, and clears all servers and messages from RAM.

---

## Privacy & Data Boundaries

| Data Type | Storage / Transport | Persistence |
| --- | --- | --- |
| Chat messages, replies, reactions, files | Direct WebRTC DataChannels | Browser RAM only (wiped on reload / Panic Wipe) |
| Voice, soundboard, screen share streams | Direct WebRTC DTLS-SRTP MediaStreams | Never recorded or proxied through server |
| Online peer directory & signaling | Stateless WebSocket `/ws-tracker` + `BroadcastChannel` | Volatile server RAM only, deleted on disconnect |
| Optional claimed account bookmarks | Firebase Auth + Firestore | Display profile + server magnet bookmarks only (0 messages stored) |

---

## Repository Structure

```text
├── docs/                  # Standalone GitHub Pages landing site (github.io)
│   ├── index.html         # PortWatch-inspired overview & redirect page to the live app
│   └── assets/            # Hero skyline backdrop
├── .github/workflows/
│   └── deploy-pages.yml   # Automated GitHub Actions deployment for docs/ -> GitHub Pages
├── server.ts              # Express + stateless /ws-tracker WebRTC signaling & peer directory
├── src/
│   ├── domain/            # Pure RBAC, magnet URI, DM hashing, soundboard & profile logic + tests
│   ├── p2p/               # SwarmRoomMesh, Web Audio mixer/soundboard, PeerDirectoryClient
│   ├── firebase/          # Optional account claiming & server bookmark sync
│   └── components/        # Chat, voice stage, direct messages, modals & mobile drawers
└── firestore.rules        # Firestore security rules for claimed account bookmarks
```

---

## Local Development

```bash
npm install
npm run dev
```

- Main SwarmCord app: `http://localhost:3000/`
- GitHub Pages landing preview: `http://localhost:3000/github-pages/`

Run domain tests, type-check, and production build:

```bash
npx tsx --test src/domain/*.test.ts
npm run lint
npm run build
```

---

## Publishing the Landing Page to `github.io`

This repository includes a self-contained static site in [`docs/index.html`](./docs/index.html) and a workflow at [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml):

1. Push this repository to GitHub (`main` branch).
2. In your GitHub repository, go to **Settings -> Pages**.
3. Under **Build and deployment**, select **GitHub Actions** (or **Deploy from a branch** -> `main` -> `/docs`).
4. GitHub will publish the explanation & redirect landing page at `https://<your-username>.github.io/<repo-name>/`.
5. To override the redirect target without editing HTML, append `?app=https://your-app-host.example` or update `DEFAULT_APP_URL` inside `docs/index.html`.
