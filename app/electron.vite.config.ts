import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import { searchForWorkspaceRoot, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import { buildRendererMetaCsp } from './src/shared/security'

function injectRendererCspPlugin(): Plugin {
  return {
    name: 'wyt-inject-renderer-csp',
    transformIndexHtml(html, ctx) {
      const csp = buildRendererMetaCsp(Boolean(ctx.server))
      const metaTag = `<meta http-equiv="Content-Security-Policy" content="${csp}" />`
      if (html.includes('<!-- CSP_META_PLACEHOLDER -->')) {
        return html.replace('<!-- CSP_META_PLACEHOLDER -->', metaTag)
      }
      return html.replace('</head>', `    ${metaTag}\n  </head>`)
    },
  }
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@main': resolve('src/main')
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        output: {
          format: 'cjs',
          entryFileNames: '[name].cjs'
        }
      }
    }
  },
  renderer: {
    base: './',
    server: {
      fs: { allow: [searchForWorkspaceRoot(process.cwd()), resolve('../assets/maps')] }
    },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        '@': resolve('src/renderer/src')
      }
    },
    plugins: [react(), injectRendererCspPlugin()],
    // Allow the WASM binary to be served from node_modules in dev mode
    optimizeDeps: {
      exclude: ['sql.js']
    }
  }
})
