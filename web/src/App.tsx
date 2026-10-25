import { Route, Routes } from 'react-router';
import { ProgramListPage } from './pages/ProgramListPage';

function App() {
  return (
    <Routes>
      <Route path="/" element={<ProgramListPage />} />
      {/* GM-14 adds /programs/:id. Until then the cards link to a page that does not exist. */}
      <Route path="*" element={<p>Page not found.</p>} />
    </Routes>
  );
}

export default App;
