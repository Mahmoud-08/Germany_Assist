import { Link, Route, Routes } from 'react-router';
import { RequireAuth } from './components/RequireAuth';
import { AppShell } from './layouts/AppShell';
import { AccountPage } from './pages/AccountPage';
import { ChecklistPage } from './pages/ChecklistPage';
import { ChooseUsernamePage } from './pages/ChooseUsernamePage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { MatchesPage } from './pages/MatchesPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { ProfilePage } from './pages/ProfilePage';
import { ProgramDetailPage } from './pages/ProgramDetailPage';
import { ProgramListPage } from './pages/ProgramListPage';
import { RecoveryCodePage } from './pages/RecoveryCodePage';
import { RegisterPage } from './pages/RegisterPage';
import { TimelinePage } from './pages/TimelinePage';

// Every page is nested in AppShell (header, navigation, footer); AppShell shows the open page
// where it puts <Outlet />. GM-64: "/" is the landing page, the program list moved to /programs.
function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/programs" element={<ProgramListPage />} />
        <Route path="/programs/:id" element={<ProgramDetailPage />} />
        {/* Your own data: needs an account (GM-42). Logged out, these send you to /login. */}
        <Route element={<RequireAuth />}>
          <Route path="/checklist" element={<ChecklistPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/matches" element={<MatchesPage />} />
          <Route path="/account" element={<AccountPage />} />
        </Route>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/choose-username" element={<ChooseUsernamePage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/recovery-code" element={<RecoveryCodePage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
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
