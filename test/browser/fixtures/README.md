# Font fixtures

Inter Regular, by The Inter Project Authors, under the SIL Open Font License 1.1 (`Inter-LICENSE.txt`).

- `Inter-Regular.ttf`: the Latin subset Google Fonts serves, for the troika-based `Text` of the WebGL build.
- `inter-hi.font.glb`: the glyphs `H`, `I` and space of that file, baked to an MSDF atlas for the glyph-based `Text`:

  ```sh
  yarn glyph bake --input test/browser/fixtures/Inter-Regular.ttf --output test/browser/fixtures/inter-hi.font.glb --unicodes U+0020,U+0048,U+0049 --msdf
  ```

Rebake the `.font.glb` when `@pmndrs/glyph` is upgraded across a font format change.
