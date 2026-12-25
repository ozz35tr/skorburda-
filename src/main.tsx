import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {initMobileNativeGuards} from './lib/mobileZoomLock';

initMobileNativeGuards();
registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(<App />);
