import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell.jsx';
import { ProtectedRoute } from './components/auth/ProtectedRoute.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { CreateMatchPage } from './pages/CreateMatchPage.jsx';
import { MatchManagePage } from './pages/MatchManagePage.jsx';
import { LiveScoringPage } from './pages/LiveScoringPage.jsx';
import { ScorersPage } from './pages/ScorersPage.jsx';
import { PublicScorecardPage } from './pages/PublicScorecardPage.jsx';
import { MatchHistoryPage } from './pages/MatchHistoryPage.jsx';
import { ScorecardReportPage } from './pages/ScorecardReportPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/history" element={<MatchHistoryPage />} />
          <Route path="/match/:publicId" element={<PublicScorecardPage />} />
          <Route path="/match/:publicId/report" element={<ScorecardReportPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/matches/new"
            element={
              <ProtectedRoute requireAdmin>
                <CreateMatchPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/matches/:id/manage"
            element={
              <ProtectedRoute>
                <MatchManagePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/matches/:id/score"
            element={
              <ProtectedRoute>
                <LiveScoringPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/scorers"
            element={
              <ProtectedRoute requireAdmin>
                <ScorersPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
