import { Link, Route, Routes } from 'react-router';
import { AppShell } from './layouts/AppShell';
import { ChecklistPage } from './pages/ChecklistPage';
import { LandingPage } from './pages/LandingPage';
import { MatchesPage } from './pages/MatchesPage';
import { ProfilePage } from './pages/ProfilePage';
import { ProgramDetailPage } from './pages/ProgramDetailPage';
import { ProgramListPage } from './pages/ProgramListPage';

// Every page is nested in AppShell (header, navigation, footer); AppShell shows the open page
// where it puts <Outlet />. GM-64: "/" is the landing page, the program list moved to /programs.
function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/programs" element={<ProgramListPage />} />
        <Route path="/programs/:id" element={<ProgramDetailPage />} />
        <Route path="/checklist" element={<ChecklistPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/matches" element={<MatchesPage />} />
        <Route
          path="*"
          element={
            <main className="flex flex-col gap-2">
              <h1 className="text-headline-lg">Page not found.</h1>
              <Link to="/programs">All programs</Link>
            </main>
          }
        />
      </Route>
    </Routes>
  );
}

export default App;
