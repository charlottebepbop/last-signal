import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  plugins: [
    viteSingleFile(),
    {
      name: 'include-font-licenses',
      apply: 'build',
      transformIndexHtml() {
        return ['ibm-plex-mono', 'press-start-2p'].map((font) => ({
          tag: 'script',
          attrs: { type: 'text/plain', 'data-license': font },
          children: readFileSync(`node_modules/@fontsource/${font}/LICENSE`, 'utf8'),
        }))
      },
    },
  ],
})
