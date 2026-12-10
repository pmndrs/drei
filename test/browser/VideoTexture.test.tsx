import * as React from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import type { VideoTexture as ThreeVideoTexture } from 'three'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { VideoTexture, useVideoTexture } from '../../src/core/Textures/VideoTexture/VideoTexture'

vi.mock('@react-three/fiber/extension', () => ({
  useThree: (select: (state: unknown) => unknown) => select({ renderer: { outputColorSpace: 'srgb' } }),
}))

const hls = vi.hoisted(() => ({
  attachMedia: vi.fn(),
  destroy: vi.fn(),
  loadSource: vi.fn(),
  on: vi.fn(),
}))

vi.mock('hls.js', () => ({
  Events: { MEDIA_ATTACHED: 'mediaAttached' },
  default: class {
    static isSupported = () => true
    attachMedia = hls.attachMedia
    destroy = hls.destroy
    loadSource = hls.loadSource
    on = hls.on
  },
}))

describe('VideoTexture ownership', () => {
  let root: Root
  let videos: HTMLVideoElement[]
  let textures: Map<string, ThreeVideoTexture>
  let source: string

  beforeEach(() => {
    root = createRoot(document.createElement('div'))
    videos = []
    textures = new Map()
    source = `data:video/mp4;base64,#${crypto.randomUUID()}`
    const createElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag, options) => {
      const element = createElement(tag, options)
      if (element instanceof HTMLVideoElement) videos.push(element)
      return element
    })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    vi.clearAllMocks()
  })

  afterEach(async () => {
    root.unmount()
    await Promise.resolve()
    vi.restoreAllMocks()
  })

  function HookConsumer({ id, src, start }: { id: string; src: string | MediaStream; start?: boolean }) {
    const texture = useVideoTexture(src, { start })
    React.useEffect(() => {
      textures.set(id, texture)
    }, [id, texture])
    return null
  }

  function ComponentConsumer({ id, src }: { id: string; src: string }) {
    return (
      <VideoTexture
        src={src}
        ref={(texture) => {
          if (texture) textures.set(id, texture)
        }}
      />
    )
  }

  function render(children: React.ReactNode) {
    flushSync(() => root.render(<React.Suspense fallback={null}>{children}</React.Suspense>))
  }

  async function ready(index: number, id: string) {
    await expect.poll(() => videos[index]).toBeInstanceOf(HTMLVideoElement)
    videos[index].dispatchEvent(new Event('loadedmetadata'))
    await expect.poll(() => textures.get(id)).toBeDefined()
  }

  test('releases the texture only after the last hook or component consumer unmounts', async () => {
    const hook = <HookConsumer id="hook" key="hook" src={source} />
    render([hook, <ComponentConsumer id="component" key="component" src={source} />])
    await ready(0, 'component')
    const texture = textures.get('component')
    expect(textures.get('hook')).toBe(texture)
    const dispose = vi.fn()
    texture?.addEventListener('dispose', dispose)

    render(hook)
    await Promise.resolve()
    expect(videos[0].pause).not.toHaveBeenCalled()
    expect(dispose).not.toHaveBeenCalled()

    render(null)
    await expect.poll(() => dispose.mock.calls.length).toBe(1)
    expect(videos[0].pause).toHaveBeenCalledTimes(1)
    expect(videos[0].hasAttribute('src')).toBe(false)
    expect(videos[0].load).toHaveBeenCalledTimes(1)

    textures.delete('hook')
    render(hook)
    await ready(1, 'hook')
    expect(textures.get('hook')).not.toBe(texture)
  })

  test('keeps a Strict Mode consumer alive through effect replay and immediate remount', async () => {
    const viewer = (
      <React.StrictMode>
        <HookConsumer id="strict" src={source} />
      </React.StrictMode>
    )
    render(viewer)
    await ready(0, 'strict')
    const texture = textures.get('strict')
    const dispose = vi.fn()
    texture?.addEventListener('dispose', dispose)
    expect(videos[0].pause).not.toHaveBeenCalled()

    render(null)
    render(viewer)
    await Promise.resolve()
    expect(videos).toHaveLength(1)
    expect(textures.get('strict')).toBe(texture)
    expect(videos[0].pause).not.toHaveBeenCalled()

    render(null)
    await expect.poll(() => dispose.mock.calls.length).toBe(1)
  })

  test('releases the previous source after a source change commits', async () => {
    render(<HookConsumer id="first" src={source} />)
    await ready(0, 'first')
    const oldTexture = textures.get('first')
    const dispose = vi.fn()
    oldTexture?.addEventListener('dispose', dispose)

    render(<HookConsumer id="second" src={`${source}-second`} />)
    await ready(1, 'second')
    await expect.poll(() => dispose.mock.calls.length).toBe(1)
    expect(videos[0].pause).toHaveBeenCalledTimes(1)
    expect(vi.mocked(HTMLMediaElement.prototype.pause).mock.contexts).toEqual([videos[0]])
  })

  test('keeps HLS attached when start changes and destroys it on final release', async () => {
    const hlsSource = `data:application/x-mpegURL,#${crypto.randomUUID()}.m3u8`
    render(<HookConsumer id="hls" src={hlsSource} />)
    await expect.poll(() => hls.attachMedia.mock.calls.length).toBe(1)
    await ready(0, 'hls')

    render(<HookConsumer id="hls" src={hlsSource} start={false} />)
    await Promise.resolve()
    expect(hls.destroy).not.toHaveBeenCalled()

    render(null)
    await expect.poll(() => hls.destroy.mock.calls.length).toBe(1)
  })

  test('handles playback interrupted by final release', async () => {
    let abortPlayback: () => void = () => {}
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(
      () =>
        new Promise<void>((_, reject) => {
          abortPlayback = () => reject(new DOMException('The video was released', 'AbortError'))
        })
    )
    vi.mocked(HTMLMediaElement.prototype.pause).mockImplementation(() => abortPlayback())

    render(<HookConsumer id="playing" src={source} />)
    await ready(0, 'playing')
    expect(videos[0].play).toHaveBeenCalledTimes(1)
    render(null)
    await expect.poll(() => vi.mocked(videos[0].pause).mock.calls.length).toBe(1)
  })

  test('detaches a caller-owned MediaStream without stopping its tracks', async () => {
    const stream = document.createElement('canvas').captureStream()
    const track = stream.getVideoTracks()[0]
    const stop = vi.spyOn(track, 'stop')
    try {
      render(<HookConsumer id="stream" src={stream} />)
      await ready(0, 'stream')
      expect(videos[0].srcObject).toBe(stream)

      render(null)
      await expect.poll(() => videos[0].srcObject).toBeNull()
      expect(stop).not.toHaveBeenCalled()
      expect(track.readyState).toBe('live')
    } finally {
      track.stop()
    }
  })
})
