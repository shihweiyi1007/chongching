import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { EmptyState } from './components/ui';
import { configured } from './lib/api';
import HomePage from './pages/Home/HomePage';
import TripLayout from './pages/Trip/TripLayout';

export default function App() {
  if (!configured) {
    return <EmptyState sticker="sulk">還沒連上資料庫，請先在 src/config.ts 填入 Supabase 的網址與 anon key。</EmptyState>;
  }
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/trip/:id/:tab?" element={<TripLayout />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
