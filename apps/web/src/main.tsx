import { createRoot } from 'react-dom/client';
import { Root } from '@petal/app';
import '@petal/app/styles.css';
import { webPlatform } from './platform';

createRoot(document.getElementById('root')!).render(<Root platform={webPlatform} />);
