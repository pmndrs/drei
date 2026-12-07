/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import glslifyPlugin from 'vite-plugin-glslify'
const glslify = (glslifyPlugin as { default?: typeof glslifyPlugin }).default ?? glslifyPlugin
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin'
import { playwright } from '@vitest/browser-playwright'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Vitest's browser mode wraps every dynamic import in a call on a global that only its page has.
// @pmndrs/glyph bakes fonts in module workers that import their Wasm glue dynamically, so without
// this they throw "Cannot read properties of undefined (reading 'wrapDynamicImport')" and no
// story or test can use a .ttf font. Only the test runner needs it; Storybook and apps do not.
function glyphWorkersUnderVitest(): Plugin {
  return {
    name: 'drei-glyph-workers-under-vitest',
    enforce: 'post',
    transform(code, id) {
      if (!/@pmndrs\/glyph\/dist\/.*worker\.js/.test(id)) return null
      return {
        code: `globalThis.__vitest_browser_runner__ ??= { wrapDynamicImport: (load) => load() };\n${code}`,
        map: null,
      }
    },
  }
}

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
  plugins: [react(), glslify(), glyphWorkersUnderVitest()],
  // Expose DREI_STRICT_GPU to the browser so `.storybook/vitest.setup.ts` can
  // decide whether uncaptured WebGPU errors fail a story (#2817).
  envPrefix: ['VITE_', 'DREI_'],
  resolve: {
    alias: {
      '@lib': path.resolve(__dirname, './lib'),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        plugins: [
          // The plugin will run tests for the stories defined in your Storybook config
          // See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
          storybookTest({
            configDir: path.join(__dirname, '.storybook'),
          }),
        ],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({
              // Headless Chromium has no camera, so getUserMedia rejects with NotSupportedError and
              // the WebcamVideoTexture story fails the run with an unhandled error. Chromium's fake
              // capture device gives it a real stream to draw instead.
              launchOptions: {
                args: [
                  '--use-fake-device-for-media-stream',
                  '--use-fake-ui-for-media-stream',
                  ...(process.env.DREI_WEBGPU_FLAGS ? process.env.DREI_WEBGPU_FLAGS.split(' ') : []),
                ],
              },
            }),
            instances: [
              {
                browser: 'chromium',
              },
            ],
          },
          setupFiles: ['.storybook/vitest.setup.ts'],
        },
      },
      {
        // Plain browser tests that need a real DOM and real renderers but no story,
        // e.g. Html's root lifecycle (#2867). They run with the stories.
        extends: true,
        optimizeDeps: {
          include: [
            'three',
            'three/webgpu',
            '@react-three/fiber',
            '@react-three/fiber/legacy',
            '@react-three/fiber/extension',
            'react',
            'react-dom/client',
            // Text: troika for the WebGL build, @pmndrs/glyph for the WebGPU one. glyph finds its Wasm
            // and workers next to its own files, so it stays out of the pre-bundle; what it imports
            // goes in, so that it shares one three with the tests.
            'three/tsl',
            'troika-three-text',
            'suspend-react',
            'ajv',
            'gltf-validator',
          ],
          exclude: ['@pmndrs/glyph'],
        },
        resolve: {
          alias: {
            // The WebGL alias set: core here is core as /legacy ships it
            '#three': 'three',
            '#three-addons': path.resolve(__dirname, './src/utils/three-addons.ts'),
            '#drei-platform': path.resolve(__dirname, './src/utils/drei-platform.ts'),
            '@core': path.resolve(__dirname, './src/core'),
            '@legacy': path.resolve(__dirname, './src/legacy'),
            '@external': path.resolve(__dirname, './src/external'),
            '@experimental': path.resolve(__dirname, './src/experimental'),
            '@webgpu': path.resolve(__dirname, './src/webgpu'),
            '@utils': path.resolve(__dirname, './src/utils'),
          },
        },
        test: {
          name: 'browser',
          include: ['test/browser/**/*.test.{ts,tsx}'],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright({
              // Software WebGL so the tests run without a GPU.
              launchOptions: {
                args: [
                  '--use-gl=angle',
                  '--use-angle=swiftshader',
                  '--enable-unsafe-swiftshader',
                  ...(process.env.DREI_WEBGPU_FLAGS ? process.env.DREI_WEBGPU_FLAGS.split(' ') : []),
                ],
              },
            }),
            instances: [
              {
                browser: 'chromium',
              },
            ],
          },
        },
      },
    ],
  },
})
