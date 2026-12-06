import * as React from 'react'
import { Texture as _Texture, TextureLoader } from '#three'
import { useLoader } from '@react-three/fiber'
import { useThree } from '@react-three/fiber/extension'
import { useLayoutEffect, useEffect, useRef } from 'react'

//* Types ==============================

type MappedTextureType<T extends string | string[] | Record<string, string>> = T extends string[]
  ? _Texture[]
  : T extends Record<string, string>
    ? { [K in keyof T]: _Texture }
    : _Texture

export const IsObject = (url: unknown): url is Record<string, string> =>
  url === Object(url) && !Array.isArray(url) && typeof url !== 'function'

/**
 * Loads textures using THREE's TextureLoader with suspense support.
 *
 * @example Single texture
 * ```jsx
 * const texture = useTexture('/texture.png')
 * ```
 *
 * @example Multiple textures
 * ```jsx
 * const [colorMap, normalMap] = useTexture(['/color.png', '/normal.png'])
 * ```
 */
export function useTexture<Url extends string[] | string | Record<string, string>>(
  input: Url,
  onLoad?: (texture: MappedTextureType<Url>) => void
): MappedTextureType<Url> {
  const renderer = useThree((state) => state.renderer)
  const textures = useLoader(TextureLoader, IsObject(input) ? Object.values(input) : input) as MappedTextureType<Url>

  // The record keeps its identity while its entries are unchanged. `input` is usually an inline
  // literal, new on every render, so it cannot key a memo; compare the mapped entries instead. The
  // ref is a cache keyed on content, so a render React discards cannot leave a wrong result in it.
  const keyedRef = useRef<Record<string, _Texture> | null>(null)
  let mappedTextures = textures
  if (IsObject(input)) {
    const keyed: Record<string, _Texture> = {}
    let i = 0
    for (const key in input) keyed[key] = (textures as unknown as _Texture[])[i++]
    const previous = keyedRef.current
    const keys = Object.keys(keyed)
    const unchanged =
      previous !== null &&
      Object.keys(previous).length === keys.length &&
      keys.every((key) => previous[key] === keyed[key])
    keyedRef.current = unchanged ? previous : keyed
    mappedTextures = keyedRef.current as MappedTextureType<Url>
  }

  useLayoutEffect(() => {
    onLoad?.(mappedTextures)
  }, [onLoad])

  // https://github.com/mrdoob/three.js/issues/22696
  // Upload the texture to the GPU immediately instead of waiting for the first render
  // NOTE: only available for WebGLRenderer
  useEffect(() => {
    if ('initTexture' in renderer) {
      let textureArray: _Texture[] = []
      if (Array.isArray(textures)) {
        textureArray = textures
      } else if ((textures as _Texture).isTexture) {
        textureArray = [textures as _Texture]
      } else if (IsObject(textures)) {
        textureArray = Object.values(textures) as unknown as _Texture[]
      }

      textureArray.forEach((texture) => {
        if (texture instanceof _Texture) {
          renderer.initTexture(texture)
        }
      })
    }
  }, [renderer, textures])

  return mappedTextures
}

useTexture.preload = (url: string | string[]) => useLoader.preload(TextureLoader, url)
useTexture.clear = (input: string | string[]) => useLoader.clear(TextureLoader, input)

//

export const Texture = ({
  children,
  input,
  onLoad,
}: {
  children?: (texture: ReturnType<typeof useTexture>) => React.ReactNode
  input: Parameters<typeof useTexture>[0]
  onLoad?: Parameters<typeof useTexture>[1]
}) => {
  const ret = useTexture(input, onLoad)

  return <>{children?.(ret)}</>
}
