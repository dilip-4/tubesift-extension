import { defineConfig } from 'wxt';
import { brand } from './src/branding/brand';
import { E2E_MANIFEST_KEY } from './tests/e2e/extension-key';

const isE2E = process.env.TUBESIFT_E2E === '1';

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifestVersion: 3,
  // e2e builds go to their own folder so they can never be zipped or shipped by mistake.
  outDir: isE2E ? '.output-e2e' : '.output',
  // Chrome 138+ supports <link rel="modulepreload"> natively; Vite's polyfill would add a
  // `fetch` call to the popup bundle for no benefit.
  vite: () => ({ build: { modulePreload: { polyfill: false } } }),
  manifest: {
    name: brand.name,
    description: brand.shortDescription,
    // `storage` is the only permission. Host access comes solely from the content script
    // match on www.youtube.com (see entrypoints/youtube.content). No background worker.
    permissions: ['storage'],
    // CSS `sibling-index()` (used to keep non-eligible results in place) needs Chrome 138.
    minimum_chrome_version: '138',
    icons: {
      16: 'icons/16.png',
      32: 'icons/32.png',
      48: 'icons/48.png',
      128: 'icons/128.png',
    },
    action: {
      default_title: brand.name,
      default_icon: {
        16: 'icons/16.png',
        32: 'icons/32.png',
      },
    },
    ...(isE2E ? { key: E2E_MANIFEST_KEY } : {}),
  },
});
