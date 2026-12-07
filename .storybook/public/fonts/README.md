# Fonts for the Text stories

`*.font.glb` are fonts baked ahead of time for `Text` on WebGPU (`@pmndrs/glyph`), so the stories draw
their text on the first frames, without the network and without baking a font in the browser.

| File                             | Font                                         | Glyphs                               | License                                    |
| -------------------------------- | -------------------------------------------- | ------------------------------------ | ------------------------------------------ |
| `inter-latin.font.glb`           | Inter Regular, The Inter Project Authors     | U+0020–007E                          | SIL OFL 1.1, `Inter-LICENSE.txt`           |
| `scheherazade-rtl-story.font.glb` | Scheherazade New Regular, SIL Global         | the characters of the Text Rtl story | SIL OFL 1.1, `ScheherazadeNew-LICENSE.txt` |

Both are MSDF atlases at glyph's default settings, baked from the `.ttf` files Google Fonts serves:

```sh
yarn glyph bake --input Inter-Regular.ttf --output .storybook/public/fonts/inter-latin.font.glb --unicodes U+0020-007E --msdf
yarn glyph bake --input ScheherazadeNew-Regular.ttf --output .storybook/public/fonts/scheherazade-rtl-story.font.glb --msdf \
  --unicodes U+0020,U+0041,U+0045,U+0048,U+0049,U+004C,U+004D,U+004E,U+004F,U+0052,U+0053,U+0054,U+0058,U+0623,U+0625,U+0627,U+0628,U+0629,U+062A,U+062B,U+062D,U+062E,U+062F,U+0630,U+0631,U+0633,U+0634,U+0636,U+0638,U+0639,U+0641,U+0642,U+0643,U+0644,U+0645,U+0646,U+0647,U+0648,U+064A
```

Rebake them when `@pmndrs/glyph` is upgraded across a font format change.
