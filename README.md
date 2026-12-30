# Skepsi — A Minimalist Blog

A black-and-white, read-only blog hosted on GitHub Pages. Articles are written in Markdown and rendered client-side.

## Structure

```
skepsi/
├── index.html                  # Main page (article list + reader + shots)
├── tailwind.css                # Pre-built minified Tailwind utilities
├── style.css                   # Custom styles & markdown prose
├── app.js                      # Blog engine (routing, rendering, theme)
├── favicon.png                 # Optimized 64x64 favicon
├── apple-touch-icon.png        # 180x180 iOS touch icon
├── articles/
│   ├── posts.json              # Article index (metadata, newest first)
│   ├── feed.xml                # RSS 2.0 feed
│   ├── shots.md                # Short-form notes (Shots!)
│   ├── software2026.md
│   ├── Friction in Programming.md
│   ├── pay-that-toll.md
│   ├── internet.md
│   ├── hackathon.md
│   └── AI-experience.md
└── README.md
```

## Adding a New Article

1. Write your article in Markdown and save it in the `articles/` folder (e.g., `my-new-post.md`). Prefer kebab-case filenames and omit a top-level `# Title` (the reader renders `title` from `posts.json` automatically).
2. Add an entry at the top of `articles/posts.json`:

```json
{
  "slug": "my-new-post",
  "title": "My New Post",
  "date": "2026-06-10",
  "excerpt": "A short description of the article."
}
```

3. Add a matching `<item>` to `articles/feed.xml` and update `<lastBuildDate>`.
4. Commit and push. That's it.

> **Note:** The `slug` must match the `.md` filename (without the extension).

## Day / Night Mode

Click the moon/sun icon in the top-right corner. Your preference is saved in `localStorage` and persists across sessions. If no preference is set, it follows your system theme live.

## RSS Feed

Subscribe using the RSS icon in the top-right corner or open `articles/feed.xml` directly.

## Deploying to GitHub Pages

1. Create a repository on GitHub (e.g., `skepsi`)
2. Push this folder to the `main` branch
3. Go to **Settings → Pages**
4. Set **Source** to "Deploy from a branch" and select `main` / `/ (root)`
5. Your blog will be live at `https://<username>.github.io/skepsi/`

## Tech Stack

- **HTML / CSS / JavaScript** — No frameworks, no build step required to deploy
- **Tailwind CSS** — Pre-built static `tailwind.css` (zero runtime JS compiler)
- **marked.js + DOMPurify** — Version-pinned with SRI for safe client-side Markdown rendering
- **Google Fonts** — Inter, Newsreader, JetBrains Mono (only used weights)

## Design Principles

- Only black and white — no colors
- No sign-ups, no comments, no analytics
- Articles are read-only
- Typography-first design
- Smooth transitions and micro-animations
