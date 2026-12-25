# Rotunda on mobile

The eight PNGs are the CC0-1.0 surfaces from
[the web gallery](../../../front-end/public/textures/gallery/README.md).
They can be regenerated with the web project's generate-gallery-textures.py.

The JPEGs are mobile renders of the repository's procedural artwork. Native
Expo GL has no HTML canvas. Use the web galleryTheme palettes and the room
names from docs/tasks/grand-gallery/inventory.json. Render drawSkylight,
drawFrieze and drawRotundaSign from front-end/src/helpers/rotundaTextures.ts
with a Canvas 2D implementation. For the full wall atlas, place the sign and
drawPrint artwork from galleryStories.ts in the 2048 × 1536 rectangles in
GalleryStories.tsx. The lotus and generic signs use 1024 × 896. Export at
half resolution, JPEG quality 91. No third-party photos are bundled.
