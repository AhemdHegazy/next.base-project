# Passport PDF Fonts

`PassportPdfService` embeds these Arabic TTFs so passport PDFs render in the same
faces the admin picks per field (`amiri | tajawal | cairo`). The identical files
are self-hosted for the browser preview at `public/fonts/arabic/`, so the React
overlay matches the generated PDF.

Required files (already vendored here):

- `Amiri-Regular.ttf`, `Amiri-Bold.ttf`   — Amiri (naskh, the default; matches printed labels)
- `Tajawal-Regular.ttf`, `Tajawal-Bold.ttf` — Tajawal
- `Cairo-Regular.ttf`, `Cairo-Bold.ttf`   — Cairo (static instances of the variable font)

All are OFL-licensed (Google Fonts). If any file is missing, the service logs a
warning and that face is unavailable — it never silently falls back to a Latin
font for Arabic text. Amiri/Tajawal come straight from `google/fonts`; Cairo is
distributed only as a variable font upstream, so the static Regular/Bold here
were instanced from `Cairo[slnt,wght].ttf` at `wght=400` / `wght=700`.
