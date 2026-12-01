# VulnoScope background

The current editorial magazine design uses six free Pexels photographs, stored in `public/photos/`, with one default per workspace page. See [Photo credits](photo-credits.md) for the source pages, photographers, and license. `app/editorial.css` displays the briefing photograph above its lead story and the other photographs as compact section artwork. The reading surface defaults to plain paper; settings can enable a faded photo backdrop. Section photography and neutral solid colors are defined in `lib/models/appearance.ts`.

## Earlier generated assets

The following assets and prompts document previous design iterations. They remain in the repository but are not used by the current background presets.

Asset: `public/background-research.webp` (built-in image generation; converted to WebP with Sharp).

Prompt: Use case: photorealistic-natural. Asset type: wide background picture for VulnScope website carousel. Scene: a quiet modern security research workspace, side view of a desk with closed notebook and softly glowing abstract monitors, no readable screen content. Dark graphite and restrained teal tones. Visual detail concentrated toward right, dark uncluttered negative space on left for white text. Premium editorial photograph, realistic lighting, wide landscape. No people, no readable text, no logos, no watermark.

Asset: `public/background-architecture.webp` (built-in image generation; converted to WebP with Sharp).

Prompt: Use case: photorealistic-natural. Asset type: wide background picture for VulnScope website carousel. Scene: an architectural photograph of a modern glass and steel building facade at blue hour, precise repeating geometric lines and warm restrained interior lights. Dark graphite and restrained teal tones. Visual detail concentrated toward right, dark uncluttered negative space on left for white text. Premium editorial photograph, realistic lighting, wide landscape. No people, no readable text, no logos, no watermark.

Additional background choices (generated with the built-in image tool and optimized to WebP):

Asset: `public/background-earth.webp`

Prompt: Use case: photorealistic-natural. Asset type: wide background photograph for VulnScope security dashboard feature carousel. Scene: a realistic orbital view of Earth at night, subtle city lights and a thin teal atmospheric rim, dark space. Wide landscape composition, main visual interest on the right, dark low-detail negative space on left for white text. Refined editorial photography, restrained colors, natural realistic detail. No text, no logos, no people, no watermarks.

Asset: `public/background-circuit.webp`

Prompt: Use case: photorealistic-natural. Asset type: wide background photograph for VulnScope security dashboard feature carousel. Scene: a premium macro photograph of a graphite circuit board, precise copper traces and restrained teal reflections. Wide landscape composition, main visual interest on the right, dark low-detail negative space on left for white text. Refined editorial photography, restrained colors, natural realistic detail. No text, no logos, no people, no watermarks.

Asset: `public/background-mountain.webp`

Prompt: Use case: photorealistic-natural. Asset type: wide background photograph for VulnScope security dashboard feature carousel. Scene: a quiet alpine mountain silhouette beneath a starry midnight sky, faint teal aurora on the horizon. Wide landscape composition, main visual interest on the right, dark low-detail negative space on left for white text. Refined editorial photography, restrained colors, natural realistic detail. No text, no logos, no people, no watermarks.

Asset: `public/security-background.webp` (1920 × 806, approximately 71 KB).

Created with the built-in image generation tool, then converted to WebP with Sharp. The generation prompts above record these earlier photographs' original design brief. All headings, data, forms, and navigation remain HTML in the current design.

Generation prompt:

> Use case: photorealistic-natural. Asset type: wide website background photograph for VulnScope, a vulnerability intelligence dashboard. Primary request: premium editorial photograph of a modern data center aisle, dark graphite server racks, restrained teal and amber indicator lights, soft atmospheric depth, quiet precise mood. Wide landscape composition, main racks and points of interest toward right, left half dark low-detail negative space for readable white text. Realistic hardware, subtle reflections, cinematic but natural lighting. No people, no text, no lettering, no logos, no watermarks. Produce a wide landscape image. This image will be saved into the current project as a website background asset.
