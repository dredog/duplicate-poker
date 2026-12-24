import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `npm run build` makes the site for Vercel.
// `npm run build:claude` makes one self-contained page for claude.ai (no Firebase inside).
export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'claude' && inline()],
  define: { __CLAUDE_PAGE__: JSON.stringify(mode === 'claude') },
  publicDir: mode === 'claude' ? false : 'public', // alerts and icons are for the site only
  build: mode === 'claude' ? { outDir: 'dist-claude', cssCodeSplit: false, modulePreload: false, minify: false } : {},
}))

function inline() {
  return {
    name: 'inline-page', enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'], files = Object.values(bundle)
      const js = files.filter((f) => f.type === 'chunk'), css = files.filter((f) => f.fileName.endsWith('.css'))
      let html = page.source.replace(/<script type="module"[^>]*><\/script>/, '').replace(/<link rel="(stylesheet|manifest|apple-touch-icon)"[^>]*>/g, '')
      html = html.replace('</head>', () => '<style>' + css.map((f) => f.source).join('') + '</style></head>')
      html = html.replace('</body>', () => js.map((f) => '<script type="module">' + f.code.replace(/<\/script/g, '<\\/script') + '</script>').join('') + '</body>')
      page.source = html
      for (const f of [...js, ...css]) delete bundle[f.fileName]
    },
  }
}
