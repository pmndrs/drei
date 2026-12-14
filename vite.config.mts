/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import glslifyPlugin from 'vite-plugin-glslify'
const glslify = (glslifyPlugin as { default?: typeof glslifyPlugin }).default ?? glslifyPlugin
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin'
import { playwright } from '@vitest/browser-playwright'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
  plugins: [react(), glslify()],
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
          ],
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
          include: ['test/browser/**/*.test.{ts,tsx}', 'src/core/UI/useCursor/useCursor.test.ts'],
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
