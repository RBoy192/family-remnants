# Fine-art poster previews

Renders the canvas poster styles (public/site/poster-art-*.js) at any size with an invented sample family.

    npm i --no-save @fontsource/cormorant-garamond @fontsource/cinzel
    node tools/poster-preview/render.js arbor|cosmos|geometric <widthPx> <height/width> <generations> out.jpg

24 x 36 in at 300 dpi: `node tools/poster-preview/render.js cosmos 7200 1.5 5 cosmos.jpg`.
Not wired into the site yet: the styles are waiting for approval.
