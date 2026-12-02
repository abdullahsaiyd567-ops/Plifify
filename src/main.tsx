import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import './lib/pwaInstallStore';
import App from './App.tsx';
import './index.css';

registerSW();

createRoot(document.getElementById('root')!).render(<App />);
