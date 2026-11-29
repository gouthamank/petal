import { createRoot } from 'react-dom/client';
import { Root, type Platform } from '@petal/app';
import '@petal/app/styles.css';

const platform: Platform = {
    kind: 'desktop',
    serverUrl: import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3000',
    os: window.petal.os,
    openExternal: (url) => window.petal.openExternal(url),
};

createRoot(document.getElementById('root')!).render(<Root platform={platform} />);
