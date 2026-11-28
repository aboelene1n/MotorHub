import { lazy, Suspense } from 'react';
import RouteError from './pages/RouteError';
const AdminLayout = lazy(() => import('./components/AdminLayout'));
const Admin = lazy(() => import('./pages/Admin'));
import Enquiries from './pages/Enquiries';
import Help from './pages/Help';
import Contact from './pages/Contact';
import { NotificationsProvider } from './context/NotificationsContext';
import Notifications from './pages/Notifications';
import Recovery from './pages/Recovery';
import {
  createBrowserRouter,
  createRoutesFromElements,
  Route,
  RouterProvider,
  Outlet,
  Navigate,
  useLocation,
} from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ScrollToTop from './components/ScrollToTop';
import SmoothLink from './components/SmoothLink';
import Home from './pages/Home';
import Cars from './pages/Cars';
import VehicleFilters from './pages/VehicleFilters';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Favorites from './pages/Favorites';
import Sell from './pages/Sell';
const VehicleDetails = lazy(() => import('./pages/VehicleDetails'));
import Bookings from './pages/Bookings';
import MyListings from './pages/MyListings';
import Account from './pages/Account';
import Checkout from './pages/Checkout';
function Protected({ children }) {
  const { user, loading } = useAuth(),
    location = useLocation();
  if (loading)
    return (
      <main className="container workspace" role="status">
        Loading your account…
      </main>
    );
  return user ? (
    children
  ) : (
    <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  );
}
function AdminOnly() {
  const { user } = useAuth();
  return user?.role === 'admin' ? (
    <Suspense
      fallback={
        <div className="console-loading" role="status">
          Loading administration…
        </div>
      }
    >
      <AdminLayout />
    </Suspense>
  ) : (
    <Navigate to="/dashboard" replace />
  );
}
function MemberDashboard() {
  const { user } = useAuth();
  return user?.role === 'admin' ? <Navigate to="/admin" replace /> : <Dashboard />;
}
function SiteLayout() {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <ScrollToTop />
      <Navbar />
      <div className="site-content" id="main-content" tabIndex={-1}>
        <Outlet />
      </div>
      <Footer />
    </>
  );
}
const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route
        path="/admin"
        errorElement={<RouteError />}
        element={
          <Protected>
            <AdminOnly />
          </Protected>
        }
      >
        <Route index element={<Admin />} />
        <Route path="account" element={<Account />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
      <Route element={<SiteLayout />} errorElement={<RouteError />}>
        <Route path="/" element={<Home />} />
        <Route path="/cars" element={<Cars listingType="Sale" />} />
        <Route path="/rentals" element={<Cars listingType="Rent" />} />
        <Route path="/cars/filters" element={<VehicleFilters />} />
        <Route path="/rentals/filters" element={<VehicleFilters />} />
        <Route
          path="/cars/:id"
          element={
            <Suspense
              fallback={
                <main className="container workspace" role="status">
                  Loading vehicle…
                </main>
              }
            >
              <VehicleDetails />
            </Suspense>
          }
        />
        <Route
          path="/enquiries"
          element={
            <Protected>
              <Enquiries />
            </Protected>
          }
        />
        <Route
          path="/enquiries/:id"
          element={
            <Protected>
              <Enquiries />
            </Protected>
          }
        />
        <Route path="/help" element={<Help />} />
        <Route path="/about" element={<Help about />} />
        <Route path="/contact" element={<Contact />} />
        <Route
          path="/notifications"
          element={
            <Protected>
              <Notifications />
            </Protected>
          }
        />
        <Route path="/forgot-password" element={<Recovery />} />
        <Route path="/reset-password" element={<Recovery reset />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/account"
          element={
            <Protected>
              <Account />
            </Protected>
          }
        />
        <Route
          path="/checkout/:id"
          element={
            <Protected>
              <Checkout />
            </Protected>
          }
        />
        <Route
          path="/dashboard"
          element={
            <Protected>
              <MemberDashboard />
            </Protected>
          }
        />
        <Route
          path="/favorites"
          element={
            <Protected>
              <Favorites />
            </Protected>
          }
        />
        <Route
          path="/sell"
          element={
            <Protected>
              <Sell />
            </Protected>
          }
        />
        <Route
          path="/bookings"
          element={
            <Protected>
              <Bookings />
            </Protected>
          }
        />
        <Route
          path="/my-listings"
          element={
            <Protected>
              <MyListings />
            </Protected>
          }
        />
        <Route
          path="*"
          element={
            <main className="container workspace">
              <h1>Page not found</h1>
              <SmoothLink to="/">Return home</SmoothLink>
            </main>
          }
        />
      </Route>
    </>,
  ),
);
export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <NotificationsProvider>
          <FavoritesProvider>
            <RouterProvider router={router} />
          </FavoritesProvider>
        </NotificationsProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
