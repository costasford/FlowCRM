import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { PageErrorBoundary } from './components/common/ErrorBoundary';
import Layout from './components/layout/Layout';
import Login from './pages/auth/Login';
import Dashboard from './pages/Dashboard';
import Contacts from './pages/Contacts';
import ContactDetail from './pages/ContactDetail';
import Properties from './pages/Properties';
import PropertyDetail from './pages/PropertyDetail';
import Leases from './pages/Leases';
import Maintenance from './pages/Maintenance';
import Deals from './pages/Deals';
import DealDetail from './pages/DealDetail';
import Tasks from './pages/Tasks';
import Activities from './pages/Activities';
import Team from './pages/Team';
import Account from './pages/Account';
import ProtectedRoute from './components/auth/ProtectedRoute';

function App() {
  return (
    <PageErrorBoundary>
      <ThemeProvider>
      <AuthProvider>
        <Router basename="/FlowCRM">
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<Login />} />
            
            {/* Protected routes */}
            <Route path="/" element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }>
              <Route index element={<Dashboard />} />
              <Route path="contacts" element={<Contacts />} />
              <Route path="contacts/:id" element={<ContactDetail />} />
              <Route path="properties" element={<Properties />} />
              <Route path="properties/:id" element={<PropertyDetail />} />
              <Route path="leases" element={<Leases />} />
              <Route path="maintenance" element={<Maintenance />} />
              {/* The old address of the properties page. */}
              <Route path="companies" element={<Navigate to="/properties" replace />} />
              <Route path="deals" element={<Deals />} />
              <Route path="deals/:id" element={<DealDetail />} />
              <Route path="tasks" element={<Tasks />} />
              <Route path="activities" element={<Activities />} />
              <Route path="team" element={<Team />} />
              <Route path="account" element={<Account />} />
            </Route>
            
            {/* 404 fallback - redirect to dashboard */}
            <Route path="*" element={
              <ProtectedRoute>
                <Navigate to="/" replace />
              </ProtectedRoute>
            } />
          </Routes>
        </Router>
      </AuthProvider>
      </ThemeProvider>
    </PageErrorBoundary>
  );
}

export default App;
