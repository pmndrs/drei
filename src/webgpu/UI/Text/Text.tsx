//* Text (WebGPU) ==============================
// Text for WebGPURenderer (its WebGPU and WebGL2 backends), on @pmndrs/glyph: Unicode shaping and
// paragraph layout in Wasm, drawn with TSL node materials. The prop names follow the troika-based
// Text in src/legacy/UI/Text, which stays the Text of the WebGL build because glyph does not draw
// on the classic WebGLRenderer. Core re-exports whichever one the build's #drei-platform alias
// picks. Props troika has and glyph cannot honour are left out of TextProps and warn once.

import * as React from 'react'
import { Color, Matrix4, Ray, Vector3 } from 'three/webgpu'
import type { ColorRepresentation, Intersection, Raycaster } from 'three/webgpu'
import type { ThreeElements } from '@react-three/fiber'
import { suspend } from 'suspend-react'
import type { Font, msdf } from '@pmndrs/glyph'
import type { Text as GlyphTextObject, ThreeTextMaterial } from '@pmndrs/glyph/three'
import { ForwardRefComponent } from '@utils/ts-utils'

//* glyph, on demand --------------------------------
// glyph is half a megabyte of JavaScript, and the root entry is imported by apps that never draw
// text. It is loaded when the first Text mounts, which suspends for its font anyway. A static
// import would also make every dev server that does not pre-bundle glyph (see the docs) serve
// its few hundred modules to every page that imports drei.

type GlyphReact = typeof import('@pmndrs/glyph/react')
const loadGlyph = () => import('@pmndrs/glyph/react')
const useGlyph = (): GlyphReact => suspend(loadGlyph, ['@pmndrs/glyph/react'])

/** The object a `<Text>` ref points at: glyph's `Text`, an `Object3D` with `measure()`, `glyphs()` and `boundingBox`. */
export type TextObject = GlyphTextObject<any>

/** A font loaded with one of glyph's hooks (`useMsdf`, `useSlug`, `useBitmap` from `@pmndrs/glyph/react`). */
export type TextFont = Font<any>

type TextColor = ColorRepresentation | [r: number, g: number, b: number]

/**
 * The font used when `font` is not given: Roboto Regular, the TrueType twin of the .woff
 * troika-three-text defaults to. It is fetched from Google's font CDN and baked to an MSDF
 * atlas in a worker, which takes a few seconds and does not survive bundling for production.
 * It is there so that a bare `<Text>` shows something while developing; ship a baked font.
 */
export const DEFAULT_TEXT_FONT = 'https://fonts.gstatic.com/s/roboto/v18/KFOmCnqEu92Fr1Mu4mxP.ttf'

export type TextProps = Omit<ThreeElements['object3D'], 'ref' | 'children'> & {
  /** The text. Strings and numbers are joined; anything else is ignored with a warning. */
  children?: React.ReactNode
  /**
   * URL of a `.font.glb` baked ahead of time with `glyph bake`, or a font loaded with `useMsdf` /
   * `useSlug` / `useBitmap` from `@pmndrs/glyph/react`. A `.ttf` or `.otf` URL is baked to an
   * MSDF atlas in the browser instead: seconds of waiting, and only where glyph's package files
   * are served as published (a dev server), not in a bundled production build. `.woff` and
   * `.woff2` are not read. Defaults to Roboto, baked in the browser.
   */
  font?: string | TextFont
  color?: TextColor
  /** Font size in local units, default: 1 */
  fontSize?: number
  /** Width in local units at which lines wrap. Not set: only explicit line breaks. */
  maxWidth?: number
  /** Line height as a multiple of `fontSize`. Not set: the font's own line height. */
  lineHeight?: number
  /** Extra space between letters as a multiple of `fontSize`, default: 0 */
  letterSpacing?: number
  textAlign?: 'left' | 'right' | 'center' | 'justify'
  /** default: 'center' */
  anchorX?: 'left' | 'center' | 'right'
  /** default: 'middle' */
  anchorY?: 'top' | 'top-baseline' | 'middle' | 'bottom-baseline' | 'bottom'
  /** default: 'auto', the direction of the first letter */
  direction?: 'auto' | 'ltr' | 'rtl'
  whiteSpace?: 'normal' | 'nowrap'
  /**
   * Outline width in local units, or a percentage of `fontSize` ('5%'). MSDF fonts only, and no
   * wider than the atlas has distances for: 5% of `fontSize` with a font given by URL.
   */
  outlineWidth?: number | string
  outlineColor?: TextColor
  outlineOpacity?: number
  /**
   * With either offset set, a hard shadow of the glyphs in `outlineColor`, moved right by
   * `outlineOffsetX` and down by `outlineOffsetY` (local units, or a percentage of `fontSize`).
   * It is not widened by `outlineWidth` and cannot be blurred. MSDF fonts only.
   */
  outlineOffsetX?: number | string
  outlineOffsetY?: number | string
  fillOpacity?: number
  /** A glyph text material, made with `defineTextMaterial` from `@pmndrs/glyph/three`. */
  material?: ThreeTextMaterial
  /** Called with the text object once its layout is known and whenever the layout changes. */
  onSync?: (text: TextObject) => void
}

//* Props troika has and glyph does not --------------------------------

const UNSUPPORTED: Record<string, string> = {
  characters: 'it is not needed: the text suspends until its font is ready. Bake a subset with `glyph bake --unicodes`',
  clipRect: 'glyph clips to a box with its own `constraints` and `layout.overflow`',
  curveRadius: 'glyph has no curved layout',
  debugSDF: 'it is a troika debugging aid',
  depthOffset: 'set polygonOffset on a material made with defineTextMaterial',
  fontStyle: 'pass the italic font file as `font`',
  fontWeight: 'pass the font file of that weight as `font`',
  glyphGeometryDetail: 'glyph draws one quad per glyph',
  outlineBlur: 'glyph outlines and shadows have hard edges',
  overflowWrap: 'glyph breaks lines by the Unicode line breaking rules',
  sdfGlyphSize: 'load the font with useMsdf(url, { emSize }) and pass it as `font`',
  strokeColor: 'glyph has no inner stroke',
  strokeOpacity: 'glyph has no inner stroke',
  strokeWidth: 'glyph has no inner stroke',
}

const warned = new Set<string>()
function warnOnce(key: string, message: string) {
  if (warned.has(key)) return
  warned.add(key)
  console.warn(`drei: <Text> ${message}`)
}

//* Prop mapping --------------------------------

const scratchColor = /* @__PURE__ */ new Color()
const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** glyph takes colours as linear RGBA in 0..1, which is how three stores a Color. */
function linearRgba(color: TextColor, opacity = 1): readonly [number, number, number, number] {
  if (Array.isArray(color)) scratchColor.setRGB(color[0], color[1], color[2])
  else scratchColor.set(color)
  return [clamp01(scratchColor.r), clamp01(scratchColor.g), clamp01(scratchColor.b), clamp01(opacity)]
}

/** A length in local units: a number, or a percentage of the font size as troika takes it. */
function length(value: number | string | undefined, fontSize: number): number {
  if (value === undefined) return 0
  if (typeof value === 'number') return value
  const parsed = parseFloat(value)
  if (Number.isNaN(parsed)) return 0
  return value.trim().endsWith('%') ? (parsed / 100) * fontSize : parsed
}

/**
 * The widest outline an MSDF atlas at glyph's default settings draws cleanly, as a fraction of
 * the font size. The atlas knows distances up to 4 texels from a glyph at 64 texels per em
 * (6.25%); the last texel goes to antialiasing. Measured: from 5.5% on, a faint band reaches the
 * edges of every glyph's quad, and from 7% the whole quad is filled.
 */
const MSDF_OUTLINE_LIMIT = 0.05

const ANCHOR_Y = {
  top: 'top',
  'top-baseline': 'first-baseline',
  middle: 'middle',
  'bottom-baseline': 'last-baseline',
  bottom: 'bottom',
} as const

// glyph aligns to the start or end of the paragraph's direction; troika's textAlign is physical
const TEXT_ALIGN = { left: 'start', right: 'end', center: 'center', justify: 'justify' } as const
const TEXT_ALIGN_RTL = { left: 'end', right: 'start', center: 'center', justify: 'justify' } as const

const RTL_LETTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u

/** Whether the paragraph runs right to left: stated, or under 'auto' taken from its first letter, as the bidi algorithm does. */
function isRightToLeft(text: string, direction: 'auto' | 'ltr' | 'rtl'): boolean {
  if (direction !== 'auto') return direction === 'rtl'
  const first = text.match(/\p{L}/u)
  return first !== null && RTL_LETTER.test(first[0])
}

//* Raycasting --------------------------------
// glyph batches the glyphs of every Text into draws it owns, so the Text object itself has
// nothing to hit. Pointer events test the rectangle the text is drawn in, as troika does.

const inverseMatrix = /* @__PURE__ */ new Matrix4()
const localRay = /* @__PURE__ */ new Ray()
const hitPoint = /* @__PURE__ */ new Vector3()

export function raycastText(this: TextObject, raycaster: Raycaster, intersects: Intersection[]) {
  const box = this.boundingBox
  if (box.isEmpty()) return
  localRay.copy(raycaster.ray).applyMatrix4(inverseMatrix.copy(this.matrixWorld).invert())
  // The text lies in its local z = 0 plane
  if (localRay.direction.z === 0) return
  const t = -localRay.origin.z / localRay.direction.z
  if (t < 0) return
  localRay.at(t, hitPoint)
  if (hitPoint.x < box.min.x || hitPoint.x > box.max.x || hitPoint.y < box.min.y || hitPoint.y > box.max.y) return
  hitPoint.applyMatrix4(this.matrixWorld)
  const distance = raycaster.ray.origin.distanceTo(hitPoint)
  if (distance < raycaster.near || distance > raycaster.far) return
  intersects.push({ distance, point: hitPoint.clone(), object: this })
}

//* Fonts --------------------------------

/** What a font URL is to glyph: baked ahead of time, a source it bakes in the browser, or a format it does not read. */
export function fontKind(url: string): 'baked' | 'source' | 'unreadable' {
  const extension = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(url)?.[1].toLowerCase()
  if (extension === 'glb') return 'baked'
  if (extension === 'woff' || extension === 'woff2') return 'unreadable'
  return 'source'
}

//* Components --------------------------------

type GlyphTextProps = React.ComponentProps<GlyphReact['Text']>

type LoadedTextProps = Omit<TextProps, 'font'> & {
  font: TextFont
  /** Widest outline the font's atlas can draw, as a fraction of the font size. Not set: not limited here. */
  outlineLimit?: number
}

const LoadedText = /* @__PURE__ */ React.forwardRef<TextObject, LoadedTextProps>(
  (
    {
      children,
      font,
      color,
      fontSize = 1,
      maxWidth,
      lineHeight,
      letterSpacing,
      textAlign,
      anchorX = 'center',
      anchorY = 'middle',
      direction = 'auto',
      whiteSpace,
      outlineWidth,
      outlineColor = 'black',
      outlineOpacity = 1,
      outlineOffsetX,
      outlineOffsetY,
      fillOpacity,
      material,
      onSync,
      outlineLimit,
      ...props
    },
    ref
  ) => {
    const { Text: GlyphText } = useGlyph()

    const text = React.useMemo(() => {
      let joined = ''
      React.Children.forEach(children, (child) => {
        if (typeof child === 'string' || typeof child === 'number') joined += child
        else if (child !== null && child !== undefined && typeof child !== 'boolean') {
          warnOnce('children', 'takes strings and numbers as children. Pass a glyph text material as `material`.')
        }
      })
      return joined
    }, [children])

    const objectProps: Record<string, unknown> = props
    for (const key in UNSUPPORTED) {
      if (!(key in objectProps)) continue
      if (objectProps[key] !== undefined) {
        warnOnce(key, `does not support \`${key}\` on WebGPU: ${UNSUPPORTED[key]}.`)
      }
      delete objectProps[key]
    }

    // Colours can be arrays or Color objects that are new on every render; compare them by value
    const fill =
      color === undefined && fillOpacity === undefined ? undefined : linearRgba(color ?? 'white', fillOpacity)
    const outline = linearRgba(outlineColor, outlineOpacity)
    let width = length(outlineWidth, fontSize)
    if (outlineLimit !== undefined && width > outlineLimit * fontSize) {
      warnOnce(
        'outlineLimit',
        `draws outlines up to ${outlineLimit * 100}% of fontSize with a font given by URL; \`outlineWidth\` was reduced to that.`
      )
      width = outlineLimit * fontSize
    }
    const offsetX = length(outlineOffsetX, fontSize)
    const offsetY = length(outlineOffsetY, fontSize)
    const hasShadow = outlineOffsetX !== undefined || outlineOffsetY !== undefined
    const fillKey = fill?.join()
    const outlineKey = outline.join()

    const style = React.useMemo<NonNullable<GlyphTextProps['style']>>(
      () => ({
        fontSize,
        ...(lineHeight === undefined ? {} : { lineHeight }),
        // troika's letterSpacing is in ems, glyph's in local units
        ...(letterSpacing === undefined ? {} : { letterSpacing: letterSpacing * fontSize }),
        direction,
        ...(fill === undefined ? {} : { color: fill }),
        ...(width > 0 ? { outline: { color: outline, width } } : {}),
        ...(hasShadow ? { shadow: { color: outline, offset: [offsetX, offsetY] as const } } : {}),
      }),
      // fill and outline stand in the list as their values, fillKey and outlineKey
       
      [fontSize, lineHeight, letterSpacing, direction, fillKey, outlineKey, width, hasShadow, offsetX, offsetY]
    )

    const rightToLeft = isRightToLeft(text, direction)
    const layout = React.useMemo<NonNullable<GlyphTextProps['layout']>>(
      () => ({
        wrap: whiteSpace === 'nowrap' ? 'none' : 'word',
        // Not set: the start of the paragraph, which is troika's default too
        ...(textAlign === undefined ? {} : { align: (rightToLeft ? TEXT_ALIGN_RTL : TEXT_ALIGN)[textAlign] }),
      }),
      [whiteSpace, textAlign, rightToLeft]
    )

    const x = anchorX === 'left' || anchorX === 'right' ? anchorX : 'center'
    const y = ANCHOR_Y[anchorY] ?? 'middle'
    if (x !== anchorX || !(anchorY in ANCHOR_Y)) {
      warnOnce(
        'anchor',
        'takes keywords for `anchorX` and `anchorY` on WebGPU, not numbers or percentages; the text is anchored at its centre instead.'
      )
    }
    const constraints = React.useMemo<NonNullable<GlyphTextProps['constraints']>>(
      () => ({
        anchor: { x, y },
        ...(maxWidth === undefined || maxWidth === Infinity
          ? {}
          : { width: { mode: 'at-most' as const, size: maxWidth } }),
      }),
      [x, y, maxWidth]
    )

    const onSyncRef = React.useRef(onSync)
    React.useLayoutEffect(() => void (onSyncRef.current = onSync))
    const onLayout = React.useCallback((object: TextObject) => onSyncRef.current?.(object), [])

    return (
      <GlyphText
        ref={ref}
        raycast={raycastText}
        {...(objectProps as GlyphTextProps)}
        font={font}
        style={style}
        layout={layout}
        constraints={constraints}
        material={material}
        onLayout={onSync ? onLayout : undefined}
      >
        {text}
      </GlyphText>
    )
  }
)

const UrlText = /* @__PURE__ */ React.forwardRef<TextObject, Omit<TextProps, 'font'> & { font: string }>(
  ({ font, ...props }, ref) => {
    const { useMsdf } = useGlyph()

    const kind = fontKind(font)
    // glyph's baker reads TrueType and OpenType only, and says so in a way that does not name the prop
    if (kind === 'unreadable') {
      throw new Error(
        `drei: <Text> cannot load "${font}" on WebGPU. Pass a .ttf or .otf file, or a .font.glb baked with \`glyph bake\`.`
      )
    }
    // A baked font is ready as soon as it is fetched. Anything else glyph bakes in a worker it
    // loads from its own package files, which bundlers do not carry into a production build.
    if (kind === 'source') {
      warnOnce(
        `bake ${font}`,
        `is baking "${font}" in the browser. That takes seconds, and the worker that does it is lost in bundled production builds: bake the font ahead of time with \`glyph bake\` and pass the .font.glb.`
      )
    }
    return (
      <LoadedText ref={ref} font={useMsdf(font) as Font<typeof msdf>} outlineLimit={MSDF_OUTLINE_LIMIT} {...props} />
    )
  }
)

/**
 * Text for WebGPU, with Unicode shaping, line wrapping and MSDF rendering by
 * [@pmndrs/glyph](https://github.com/pmndrs/glyph). It suspends while the font loads.
 *
 * Glyph loads a Wasm module next to its own files. Vite before 8 needs it left out of
 * dependency pre-bundling for that: `optimizeDeps: { exclude: ['@pmndrs/glyph'] }`.
 *
 * @example Basic usage
 * ```jsx
 * <Text color="black" anchorX="center" anchorY="middle">
 *   hello world!
 * </Text>
 * ```
 *
 * @example A font baked with `glyph bake --input Inter-Regular.ttf --output inter.font.glb --msdf`
 * ```jsx
 * <Text font="/fonts/inter.font.glb" fontSize={0.5} maxWidth={4} outlineWidth="5%" outlineColor="black">
 *   The quick brown fox jumps over the lazy dog
 * </Text>
 * ```
 */
export const Text: ForwardRefComponent<TextProps, TextObject> = /* @__PURE__ */ React.forwardRef<TextObject, TextProps>(
  ({ font = DEFAULT_TEXT_FONT, ...props }, ref) =>
    typeof font === 'string' ? (
      <UrlText ref={ref} font={font} {...props} />
    ) : (
      <LoadedText ref={ref} font={font} {...props} />
    )
)
