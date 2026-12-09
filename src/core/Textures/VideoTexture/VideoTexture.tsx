/* eslint react-hooks/exhaustive-deps: 1 */
import * as React from 'react'
import * as THREE from '#three'
import { forwardRef, useEffect, useImperativeHandle, useSyncExternalStore } from 'react'
import { useThree } from '@react-three/fiber/extension'
import { clear, suspend } from 'suspend-react'
import type Hls from 'hls.js'

const IS_BROWSER = /* @__PURE__ */ (() =>
  typeof window !== 'undefined' &&
  typeof window.document?.createElement === 'function' &&
  typeof window.navigator?.userAgent === 'string')()

let _HLSModule: typeof import('hls.js') | null = null
async function getHls(...args: ConstructorParameters<typeof Hls>) {
  _HLSModule ??= await import('hls.js') // singleton
  const Ctor = _HLSModule.default
  if (Ctor.isSupported()) {
    return new Ctor(...args)
  }

  return null
}

/**
 * Creates a video texture from a URL or MediaSource object.
 * Supports HLS streaming, auto-play, and suspense.
 *
 * @example Basic usage
 * ```jsx
 * const texture = useVideoTexture('/video.mp4')
 * return <meshBasicMaterial map={texture} toneMapped={false} />
 * ```
 */
export function useVideoTexture(
  srcOrSrcObject: HTMLVideoElement['src' | 'srcObject'],
  {
    unsuspend = 'loadedmetadata',
    start = true,
    hls: hlsConfig = {},
    crossOrigin = 'anonymous',
    muted = true,
    loop = true,
    playsInline = true,
    onVideoFrame,
    ...videoProps
  }: {
    /** Event name that will unsuspend the video */
    unsuspend?: keyof HTMLVideoElementEventMap
    /** Auto start the video once unsuspended */
    start?: boolean
    /** HLS config */
    hls?: Parameters<typeof getHls>[0]
    /**
     * request Video Frame Callback (rVFC)
     *
     * @see https://web.dev/requestvideoframecallback-rvfc/
     * @see https://www.remotion.dev/docs/video-manipulation
     * */
    onVideoFrame?: VideoFrameRequestCallback
  } & Partial<Omit<HTMLVideoElement, 'children' | 'src' | 'srcObject'>> = {}
) {
  const renderer = useThree((state) => state.renderer)
  const cacheKey = [useVideoTexture, srcOrSrcObject]
  const { texture, subscribe, isReleased } = suspend(async () => {
    const video = Object.assign(document.createElement('video'), {
      crossOrigin,
      loop,
      muted,
      playsInline,
      ...videoProps,
    })
    const ready = new Promise<void>((resolve) => {
      video.addEventListener(unsuspend, () => resolve(), { once: true })
    })

    let hls: Hls | null = null
    if (typeof srcOrSrcObject === 'string') {
      video.src = srcOrSrcObject
      if (IS_BROWSER && srcOrSrcObject.endsWith('.m3u8')) {
        hls = await getHls(hlsConfig)
        if (hls && _HLSModule) {
          const player = hls
          player.on(_HLSModule.Events.MEDIA_ATTACHED, () => void player.loadSource(srcOrSrcObject))
          player.attachMedia(video)
        }
      }
    } else {
      video.srcObject = srcOrSrcObject
    }

    const texture = new THREE.VideoTexture(video)
    texture.colorSpace = renderer.outputColorSpace

    let consumers = 0
    let released = false
    const subscribe = () => {
      // React checks the snapshot again if a concurrent render read this entry before it was released.
      if (released) return () => {}
      consumers++
      return () => {
        consumers--
        if (consumers === 0) {
          // Give Strict Mode's effect replay and immediate remounts a chance to retain the entry.
          queueMicrotask(() => {
            if (consumers !== 0 || released) return
            released = true
            clear(cacheKey)
            video.pause()
            hls?.destroy()
            video.srcObject = null
            video.removeAttribute('src')
            video.load()
            texture.dispose()
          })
        }
      }
    }

    await ready
    return { texture, subscribe, isReleased: () => released }
  }, cacheKey)

  const released = useSyncExternalStore(subscribe, isReleased)
  const video = texture.source.data as HTMLVideoElement
  useVideoFrame(video, released ? undefined : onVideoFrame)

  useEffect(() => {
    if (start && !isReleased()) {
      void video.play().catch((error: unknown) => {
        // Releasing the video can interrupt a play request that has not settled yet.
        if (!(isReleased() && error instanceof DOMException && error.name === 'AbortError')) throw error
      })
    }
  }, [video, start, isReleased])

  return texture
}

//
// VideoTexture
//

type UseVideoTextureParams = Parameters<typeof useVideoTexture>
type VideoTexture = ReturnType<typeof useVideoTexture>

export type VideoTextureProps = {
  children?: (texture: VideoTexture) => React.ReactNode
  src: UseVideoTextureParams[0]
} & UseVideoTextureParams[1]

/**
 * Declarative video texture component.
 *
 * @example With render prop
 * ```jsx
 * <VideoTexture src="/video.mp4">
 *   {(texture) => <meshBasicMaterial map={texture} toneMapped={false} />}
 * </VideoTexture>
 * ```
 */
export const VideoTexture = /* @__PURE__ */ forwardRef<VideoTexture, VideoTextureProps>(
  ({ children, src, ...config }, fref) => {
    const texture = useVideoTexture(src, config)

    useImperativeHandle(fref, () => texture, [texture]) // expose texture through ref

    return <>{children?.(texture)}</>
  }
)

// rVFC hook

const useVideoFrame = (video: HTMLVideoElement, f?: VideoFrameRequestCallback) => {
  useEffect(() => {
    if (!f) return
    if (!video.requestVideoFrameCallback) return

    let handle: ReturnType<(typeof video)['requestVideoFrameCallback']>
    const callback: VideoFrameRequestCallback = (...args) => {
      f(...args)
      handle = video.requestVideoFrameCallback(callback)
    }
    handle = video.requestVideoFrameCallback(callback)

    return () => video.cancelVideoFrameCallback(handle)
  }, [video, f])
}
