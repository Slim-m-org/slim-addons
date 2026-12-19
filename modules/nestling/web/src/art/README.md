# Bird and habitat art

Canvas 2d, no images, no dependencies.
Entry point is `index.ts`.

- `drawBird(ctx, look, x, y, size, t?)` draws a bird centred on x, y inside a size by size box, facing right. A negative size mirrors it. `t` in seconds animates blink, breathing, head turns, wing beats and water ripples; leave it out for a still frame.
- `LOOKS` maps each kebab-case species id to a `BirdLook`, plain data: family shape, pose, plumage colours, marks, pattern, beak, tail, legs, crest and size. `build` tweaks the family proportions for one species.
- `drawHabitat(ctx, kind, x, y, w, h, t?)` paints forest, wetland, grassland, coast or mountain, clipped to the rectangle.
- `drawResource(ctx, kind, x, y, size)` paints seed, berry, grub, fish or nectar.

Birds below 56 px skip feather lines and patterns.
A bird costs about 0.1 ms of canvas calls at 120 px, so caching is optional.
