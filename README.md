<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/ea3d14e2-6882-451b-9ebd-19ff17cd4f5d

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Windows EXE Packaging

Create an installable Windows package:

```powershell
npm install
npm run package:win
```

Create a portable Windows EXE:

```powershell
npm run package:win-portable
```

The generated files are written to `release/`.
