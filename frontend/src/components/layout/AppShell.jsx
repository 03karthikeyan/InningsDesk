import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, Moon, Sun } from 'lucide-react';
import { BrandMark } from '../BrandMark.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

const navLinkClass = ({ isActive }) =>
  `inline-flex h-8 items-center rounded-sm px-2.5 text-xs font-semibold transition-colors ${
    isActive
      ? 'bg-[var(--surface-muted)] text-[var(--text-primary)]'
      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]'
  }`;

export function AppShell() {
  const { isDark, toggleTheme } = useTheme();
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <header className="no-print sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--surface-panel)]">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-4 sm:gap-6">
            <Link
              to="/"
              className="flex items-center gap-2.5 text-[var(--text-primary)] no-underline"
            >
              <BrandMark className="h-7 w-7 shrink-0" />
              <div className="flex flex-col leading-none">
                <span className="text-[15px] font-bold tracking-[-0.02em]">
                  InningsDesk
                </span>
                <span className="mt-0.5 hidden text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-secondary)] sm:block">
                  Match Scoring
                </span>
              </div>
            </Link>

            <nav className="hidden items-center gap-1 sm:flex" aria-label="Primary">
              <NavLink to="/" end className={navLinkClass}>
                Matches
              </NavLink>
              <NavLink to="/history" className={navLinkClass}>
                History
              </NavLink>
              {isAuthenticated && (
                <NavLink to="/dashboard" className={navLinkClass}>
                  Dashboard
                </NavLink>
              )}
              {isAdmin && (
                <NavLink to="/admin/scorers" className={navLinkClass}>
                  Scorers
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <span className="hidden text-xs text-[var(--text-secondary)] md:inline">
                  {user?.name}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Log out"
                  title="Log out"
                  className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-[var(--border-default)] px-2.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex h-8 items-center rounded-sm bg-[#173D30] px-3 text-xs font-semibold text-[#F5F7F4] transition-colors hover:bg-[#245744]"
              >
                Scorer Login
              </Link>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[var(--border-default)] bg-transparent text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Clean single-row mobile navigation */}
        <nav
          className="flex items-center gap-1 overflow-x-auto border-t border-[var(--border-default)] px-4 py-1.5 sm:hidden"
          aria-label="Mobile navigation"
        >
          <NavLink to="/" end className={navLinkClass}>
            Matches
          </NavLink>
          <NavLink to="/history" className={navLinkClass}>
            History
          </NavLink>
          {isAuthenticated && (
            <NavLink to="/dashboard" className={navLinkClass}>
              Dashboard
            </NavLink>
          )}
          {isAdmin && (
            <NavLink to="/admin/scorers" className={navLinkClass}>
              Scorers
            </NavLink>
          )}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-7">
        <Outlet />
      </main>

      <footer className="no-print border-t border-[var(--border-default)] bg-[var(--surface-panel)]">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>InningsDesk — Tennis ball cricket scoring platform</span>
          <span>Public scorecards require no account</span>
        </div>
      </footer>
    </div>
  );
}
