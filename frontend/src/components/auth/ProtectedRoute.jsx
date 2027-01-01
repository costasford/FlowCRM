import { useAuth } from '../../contexts/AuthContext';
import { Navigate } from 'react-router-dom';
import { LoadError } from '../common/Loading';

const ProtectedRoute = ({ children }) => {
  const { user, loading, startError, resumeSession, logout } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  // Still signed in as far as we know, so say what went wrong rather than
  // showing the sign-in page as if the session had ended.
  if (!user && startError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-4 bg-gray-50 dark:bg-gray-900">
        <LoadError message={startError} onRetry={resumeSession} />
        <button type="button" className="text-sm text-gray-600 dark:text-gray-400 underline" onClick={logout}>Sign out</button>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

export default ProtectedRoute;