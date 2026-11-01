import { Route, Routes } from 'react-router';
import { ChecklistPage } from './pages/ChecklistPage';
import { MatchesPage } from './pages/MatchesPage';
import { ProfilePage } from './pages/ProfilePage';
import { ProgramDetailPage } from './pages/ProgramDetailPage';
import { ProgramListPage } from './pages/ProgramListPage';

function App() {
  return (
    <Routes>
      <Route path="/" element={<ProgramListPage />} />
      <Route path="/programs/:id" element={<ProgramDetailPage />} />
      <Route path="/checklist" element={<ChecklistPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/matches" element={<MatchesPage />} />
      <Route path="*"element={<p>Page not found.</p>} />
    </Routes>
  );
}

export default App;
