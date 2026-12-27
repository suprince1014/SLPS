# SLPS Vapi — PC / Desktop Web Portal

A standalone, zero-build desktop web application for **Saurashtra Leuva Patel Samaj (SLPS) Vapi**, built in a separate folder (`slps_pc_web/`) without modifying any existing mobile app or backend files.

It connects directly to the live Hostinger PHP+MySQL REST API (`https://supple-lawngreen-wombat-02.hostingersite.com/slps_api/api.php`) so all members, notices, events, businesses, jobs, matrimonial profiles, trustees, and family records stay in sync with the mobile app.

## Local Preview on PC

Because this uses ES modules (`<script type="module">`), serve it over a local HTTP server (do not open via `file://`):

```powershell
# Option 1: Python
cd slps_pc_web
python -m http.server 8080

# Option 2: Node.js
npx serve slps_pc_web -l 8080
```

Then open `http://localhost:8080` in your desktop browser.

## Deploying to GitHub Pages / Other Hosting

### GitHub Pages
1. Push the `slps_pc_web/` folder (or copy its contents to your GitHub Pages repository root / `docs/` folder).
2. In your GitHub repository: **Settings → Pages → Source** → select branch & folder.
3. Your desktop portal will be live at `https://<username>.github.io/<repo>/`.

### Netlify / Vercel / Hostinger
- Upload or point the publish directory to `slps_pc_web/`. No build command is needed.
