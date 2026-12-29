import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ToastProvider } from './hooks/useToast';
import { LoadingState } from './components/common/StateViews';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppLockScreen } from './components/common/AppLockScreen';
import { AutoUpdater } from './components/common/AutoUpdater';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Schemes } from './pages/Schemes';
import { ChitCalculation } from './pages/ChitCalculation';
import { CreateBatch } from './pages/CreateBatch';
import { BatchDetails } from './pages/BatchDetails';
import { MemberDetails } from './pages/MemberDetails';
import { CompletedChits } from './pages/CompletedChits';
import { Transactions } from './pages/Transactions';
import { Reports } from './pages/Reports';
import { Settings } from './pages/Settings';

function RequireAdmin({ children }: { children: ReactNode }) {
  const { admin, loading, isAppLocked } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingState label="Verifying administrator session..." />
      </div>
    );
  }
  if (!admin) {
    return <Navigate to="/login" replace />;
  }
  if (isAppLocked) {
    return <AppLockScreen />;
  }
  return <>{children}</>;
}

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, search]);
  return null;
}

export function App() {
  return (
    <ErrorBoundary>
      <AutoUpdater />
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <ScrollToTop />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="/"
              element={
                <RequireAdmin>
                  <Dashboard />
                </RequireAdmin>
              }
            />
            <Route
              path="/schemes"
              element={
                <RequireAdmin>
                  <Schemes />
                </RequireAdmin>
              }
            />
            <Route
              path="/schemes/:schemeId"
              element={
                <RequireAdmin>
                  <Schemes />
                </RequireAdmin>
              }
            />
            <Route
              path="/schemes/:schemeId/calculation"
              element={
                <RequireAdmin>
                  <ChitCalculation />
                </RequireAdmin>
              }
            />
            <Route
              path="/schemes/:schemeId/create-batch"
              element={
                <RequireAdmin>
                  <CreateBatch />
                </RequireAdmin>
              }
            />
            <Route
              path="/schemes/:schemeId/batches/:batchId"
              element={
                <RequireAdmin>
                  <BatchDetails />
                </RequireAdmin>
              }
            />
            <Route
              path="/schemes/:schemeId/batches/:batchId/members/:memberId"
              element={
                <RequireAdmin>
                  <MemberDetails />
                </RequireAdmin>
              }
            />
            <Route
              path="/completed"
              element={
                <RequireAdmin>
                  <CompletedChits />
                </RequireAdmin>
              }
            />
            <Route
              path="/completed/:schemeId"
              element={
                <RequireAdmin>
                  <CompletedChits />
                </RequireAdmin>
              }
            />
            <Route
              path="/completed/:schemeId/batches/:batchId"
              element={
                <RequireAdmin>
                  <BatchDetails />
                </RequireAdmin>
              }
            />
            <Route
              path="/completed/:schemeId/batches/:batchId/members/:memberId"
              element={
                <RequireAdmin>
                  <MemberDetails />
                </RequireAdmin>
              }
            />
            <Route
              path="/transactions"
              element={
                <RequireAdmin>
                  <Transactions />
                </RequireAdmin>
              }
            />
            <Route
              path="/reports"
              element={
                <RequireAdmin>
                  <Reports />
                </RequireAdmin>
              }
            />
            <Route
              path="/settings"
              element={
                <RequireAdmin>
                  <Settings />
                </RequireAdmin>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;

