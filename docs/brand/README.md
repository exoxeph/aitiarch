# Aitiarch logo files

All files are vector SVG with the lettering drawn as outlines, so no font is needed to display them. The in-app version is `ui/src/brand/Logo.tsx`, which takes its colours from the Ember and Moss theme tokens. The README hero is `docs/media/hero.png`.

| Part | What it is |
| --- | --- |
| `symbol` | The brush-drawn arch shaped like an A, with an accent swash and an ink drop |
| `lockup-horizontal` | Symbol to the left of the wordmark |
| `lockup-stacked` | Symbol above the wordmark |
| `wordmark` | "Aitiarch." with a thin line joining the two i-dots to the final period |
| `wordmark-plain` | The same wordmark without the line |
| `banner-moss` | The horizontal lockup on a Moss panel (the Ember one is `docs/media/logo-ember.svg`) |

## Colour versions

| Version | Use on | Main colour | Accent |
| --- | --- | --- | --- |
| `ember` | the dark Ember theme, dark backgrounds | `#efe6d3` on `#1b150f` | `#e39a52` |
| `moss` | the dark Moss theme, dark backgrounds | `#e9e7d6` on `#151a12` | `#bccc7a` |
| `ink` | light backgrounds such as print or a white page | `#1b150f` | `#c9702a` |

The app has two dark themes and no light theme. The `ink` files exist for places outside the app. The Ember and Moss files are light on transparent, so put them on a dark background.

## Notes

- The wordmark is Newsreader Medium (SIL Open Font License), the same font family the app already ships in `ui/src/fonts`, converted to outlines.
- The brush mark is detailed and will blur at very small sizes. The favicon in `ui/index.html` is a simplified cut for that reason.
- The logo has not had a trademark search.
