import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import App from '@/App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <Routes>
      <Route path="/channels/:textChannelId/voice/:voiceChannelId" element={<App />} />
      <Route path="/channels/:textChannelId" element={<App />} />
      <Route path="*" element={<Navigate to="/channels/general" replace />} />
    </Routes>
  </BrowserRouter>,
);
