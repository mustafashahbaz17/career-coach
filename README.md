# Eliza Fatima: scroll-walk portfolio

A one-page portfolio where a small illustrated character walks through a landscape as you scroll, past six chapters
(Hello, Education, Skills, Work, Projects, Contact) while the sky goes from dawn to night. Plain printable résumé at `/resume/`.

- Stack: Vite + vanilla TypeScript, plain CSS, inline SVG. No framework, no canvas, no animation library.
- **All text lives in `src/content.json`.** Anything starting with `TODO` is sample text to replace.
- Run: `npm install`, `npm run dev`. Build: `npm run build` (outputs `dist/`).
- Checks: `npx vite preview --port 4173` then `node scripts/checks.mjs` (set `CHROME_PATH` if Playwright's own browser isn't installed).
- Screenshots: `node scripts/shots.mjs` writes `shots/<width>-<p>.png`.

Files: `scroll.ts` (the one animation loop), `world.ts` (sizes and the ground curve), `hero.ts` (the character),
`sky.ts` (colours, sun, moon, stars), `chapters.ts` (props, cards, reveals), `a11y.ts`, `ambient.css` (decorative loops).
