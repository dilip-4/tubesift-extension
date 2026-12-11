import { brand } from '@/branding/brand';

interface AppProps {
  /** Extension version from the manifest; injected so the component stays testable. */
  version: string;
}

export function App({ version }: AppProps) {
  return (
    <main className="popup">
      <header className="popup__header">
        <img className="popup__logo" src="/icons/48.png" alt="" width={32} height={32} />
        <div>
          <h1 className="popup__title">{brand.name}</h1>
          <p className="popup__version">Version {version}</p>
        </div>
      </header>
      <p className="popup__tagline">{brand.tagline}</p>
      <p className="popup__privacy">{brand.privacyLine}</p>
      <p className="popup__notice">{brand.independenceNotice}</p>
    </main>
  );
}
