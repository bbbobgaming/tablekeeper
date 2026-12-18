# Scene pictures

Backdrops from **Fantasy Visual Novel Backgrounds** by willYEE
(https://willyee.itch.io/fantasy-visual-novel-backgrounds), CC0 1.0 (public domain, credit not required).
The originals are 1920×1080 PNG; here they are resized to 1280×720 JPG (quality 80), with 320×180
thumbnails in `thumbs/` for the scene picker.

Each scene has two files: `<id>-day.jpg` and `<id>-night.jpg`. The ids and names are listed in
`SCENES` in `js/scene.js`. A scene can borrow another scene's pictures (`img`) and can be fixed to
day or night (`fixed`), like Dark Domain, which always uses the night graveyard.

To add a scene: put `<id>-day.jpg`, `<id>-night.jpg` and the two thumbnails here, then add an
entry to `SCENES` with a name, a one-line mood and a fallback gradient.
