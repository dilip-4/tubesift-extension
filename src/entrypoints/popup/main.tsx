import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { themeStylesheet } from '@/branding/css-variables';
import { SettingsStore } from '@/storage/settings-store';
import { PopupApp, type ColorSchemeSource } from '@/ui/popup/PopupApp';
import './styles.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('TubeSift popup: #root element missing from popup/index.html');
}

// Theme variables generated from the design tokens (src/branding/brand.ts).
const themeStyle = document.createElement('style');
themeStyle.textContent = themeStylesheet('.popup');
document.head.append(themeStyle);

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const systemScheme: ColorSchemeSource = {
  subscribe(listener) {
    darkQuery.addEventListener('change', listener);
    return () => {
      darkQuery.removeEventListener('change', listener);
    };
  },
  prefersDark: () => darkQuery.matches,
};

const store = new SettingsStore(browser.storage.local);

createRoot(container).render(
  <StrictMode>
    <PopupApp
      version={browser.runtime.getManifest().version}
      store={store}
      systemScheme={systemScheme}
    />
  </StrictMode>,
);
