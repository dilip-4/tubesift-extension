import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('TubeSift popup: #root element missing from popup/index.html');
}
createRoot(container).render(
  <StrictMode>
    <App version={browser.runtime.getManifest().version} />
  </StrictMode>,
);
