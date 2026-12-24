# Coloring pages

Nine line drawings made for Drawarium, listed in `src/lib/image-processing/fishTemplateRegistry.ts`.
Every animal looks to the left. Lines are closed, so that Fill stays inside each part.

- `pages/*.svg`: the drawings, 1000 × 1000. Everything below is made from these.
- `references/*.png`: the same drawing at 1000 × 1000, black on white. The scanner looks for these lines.
- `masks/*.png`: the filled silhouette, the same size as the reference (white is the animal).
- `guides/*.png`: the blue outline over the camera, 600 × 600. The mobile app has its own copies.
- `previews/*.jpg`: 1200 × 630, for links in messengers. `all.jpg` belongs to the list of pages.
- `print/*.pdf`: the page `/coloring-pages/<id>` printed on Letter with 10 mm margins.
  `all.pdf` is all of them in one file. Print them again after changing a drawing or `ColoringSheet.tsx`.

A drawing cannot change its shape without a cost: sheets printed before no longer match and scan less well.
The address in the printed code, `/coloring-pages/<id>/scan`, must keep working for the same reason.
