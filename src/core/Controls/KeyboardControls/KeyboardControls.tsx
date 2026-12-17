import * as React from 'react'
import { create, StoreApi, UseBoundStore } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'

// These are removed in Zustand v4
type State = object // unknown
type StateSelector<T extends State, U> = (state: T) => U
type EqualityChecker<T> = (state: T, newState: T) => boolean
type StateListener<T> = (state: T, previousState: T) => void

// Zustand v3 marked deprecations in 3.x, but there's no visible upgrade path
type StoreApiWithSubscribeWithSelector<T extends State> = Omit<StoreApi<T>, 'subscribe'> & {
  subscribe: {
    (listener: StateListener<T>): () => void
    <StateSlice>(
      selector: StateSelector<T, StateSlice>,
      listener: StateListener<StateSlice>,
      options?: {
        equalityFn?: EqualityChecker<StateSlice>
        fireImmediately?: boolean
      }
    ): () => void
  }
}

type KeyboardControlsState<T extends string = string> = { [K in T]: boolean }

export type KeyboardControlsEntry<T extends string = string> = {
  /** Name of the action */
  name: T
  /** The keys that define it, you can use either event.key, or event.code */
  keys: string[]
  /** If the event receives the keyup event, true by default */
  up?: boolean
}

export type KeyboardControlsProps = {
  /** A map of named keys */
  map: KeyboardControlsEntry[]
  /** All children will be able to useKeyboardControls */
  children: React.ReactNode
  /** Optional onchange event */
  onChange?: (name: string, pressed: boolean, state: KeyboardControlsState) => void
  /** Optional event source */
  domElement?: HTMLElement
}

type KeyboardControlsApi<T extends string = string> = [
  StoreApiWithSubscribeWithSelector<KeyboardControlsState<T>>['subscribe'],
  StoreApiWithSubscribeWithSelector<KeyboardControlsState<T>>['getState'],
  UseBoundStore<StoreApi<KeyboardControlsState<T>>>,
]

const context = /* @__PURE__ */ React.createContext<KeyboardControlsApi>(null!)

/**
 * A rudimentary keyboard controller which distributes your defined data-model
 * to the `useKeyboardControls` hook. It's a rather simple way to get started with keyboard input.
 *
 * Wrap your app into `<KeyboardControls>` then access key state reactively or transiently.
 *
 * @example Setup with enum
 * ```jsx
 * enum Controls {
 *   forward = 'forward',
 *   back = 'back',
 *   left = 'left',
 *   right = 'right',
 * }
 *
 * const map = [
 *   { name: Controls.forward, keys: ['ArrowUp', 'KeyW'] },
 *   { name: Controls.back, keys: ['ArrowDown', 'KeyS'] },
 * ]
 *
 * <KeyboardControls map={map}>
 *   <App />
 * </KeyboardControls>
 * ```
 *
 * @example Reactive usage
 * ```jsx
 * const forwardPressed = useKeyboardControls((state) => state.forward)
 * ```
 *
 * @example Transient usage
 * ```jsx
 * const [sub, get] = useKeyboardControls()
 * useFrame(() => {
 *   const pressed = get().back
 * })
 * ```
 */
export function KeyboardControls({ map, children, onChange, domElement }: KeyboardControlsProps) {
  const key = map.map((item) => item.name + item.keys).join('-')
  const useControls = React.useMemo(() => {
    return create(
      subscribeWithSelector(() =>
        map.reduce((prev, cur) => ({ ...prev, [cur.name]: false }), {} as KeyboardControlsState)
      )
    )
  }, [key])
  const api: KeyboardControlsApi = React.useMemo(
    () => [useControls.subscribe, useControls.getState, useControls],
    [key]
  )
  const set = useControls.setState

  React.useEffect(() => {
    const config = map.map(({ name, keys, up }) => ({
      keys,
      up,
      fn: (value) => {
        // Set zustand state
        set({ [name]: value })
        // Inform callback
        if (onChange) onChange(name, value, api[1]())
      },
    }))
    // An action is pressed while at least one of its keys is held, so track
    // the held keys per action and only fire on transitions. One key may
    // drive several actions.
    type Action = { fn: (value: boolean) => void; up: boolean; held: Set<string> }
    const actions: Action[] = config.map(({ fn, up = true }) => ({ fn, up, held: new Set() }))
    const keyMap = config.reduce(
      (out, { keys }, index) => {
        keys.forEach((key) => {
          ;(out[key] ??= []).push(actions[index])
        })
        return out
      },
      {} as Record<string, Action[]>
    )

    const match = ({ key, code }: KeyboardEvent) => {
      if (keyMap[key]) return { id: key, matched: keyMap[key] }
      if (keyMap[code]) return { id: code, matched: keyMap[code] }
      return null
    }

    const downHandler = (event: KeyboardEvent) => {
      const result = match(event)
      if (!result) return
      result.matched.forEach((action) => {
        const wasPressed = action.held.size > 0
        action.held.add(result.id)
        if (!wasPressed) action.fn(true)
      })
    }

    const upHandler = (event: KeyboardEvent) => {
      const result = match(event)
      if (!result) return
      result.matched.forEach((action) => {
        const wasHeld = action.held.delete(result.id)
        if (wasHeld && action.up && action.held.size === 0) action.fn(false)
      })
    }

    const blurHandler = () => {
      // Reset all keys to unpressed when window loses focus
      actions.forEach((action) => {
        const wasPressed = action.held.size > 0
        action.held.clear()
        if (wasPressed && action.up) action.fn(false)
      })
      const resetState = map.reduce((prev, cur) => ({ ...prev, [cur.name]: false }), {} as KeyboardControlsState)
      set(resetState)
    }

    const source = domElement || window
    source.addEventListener('keydown', downHandler as EventListenerOrEventListenerObject, { passive: true })
    source.addEventListener('keyup', upHandler as EventListenerOrEventListenerObject, { passive: true })
    window.addEventListener('blur', blurHandler)

    return () => {
      source.removeEventListener('keydown', downHandler as EventListenerOrEventListenerObject)
      source.removeEventListener('keyup', upHandler as EventListenerOrEventListenerObject)
      window.removeEventListener('blur', blurHandler)
    }
  }, [domElement, key, onChange])

  return <context.Provider value={api} children={children} />
}

type Selector<T extends string = string> = (state: KeyboardControlsState<T>) => boolean

export function useKeyboardControls<T extends string = string>(): [
  StoreApiWithSubscribeWithSelector<KeyboardControlsState<T>>['subscribe'],
  StoreApiWithSubscribeWithSelector<KeyboardControlsState<T>>['getState'],
]
export function useKeyboardControls<T extends string = string>(sel: Selector<T>): ReturnType<Selector<T>>
export function useKeyboardControls<T extends string = string>(
  sel?: Selector<T>
):
  | ReturnType<Selector<T>>
  | [
      StoreApiWithSubscribeWithSelector<KeyboardControlsState<T>>['subscribe'],
      StoreApiWithSubscribeWithSelector<KeyboardControlsState<T>>['getState'],
    ] {
  const [sub, get, store] = React.useContext<KeyboardControlsApi<T>>(context)
  if (sel) return store(sel)
  else return [sub, get]
}
