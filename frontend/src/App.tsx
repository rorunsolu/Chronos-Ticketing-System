import "@/App.css";
import AuthenticatedLayout from "@/components/AuthenticatedLayout";
import { ThemeProvider } from "@/components/theme-provider";
import "@/index.css";
import Account from "@/pages/Account";
import LoginPage from "@/pages/LoginPage";
import SignupPage from "@/pages/SignupPage";
import Security from "@/pages/Security";
import Tickets from "@/pages/Tickets";
import { Route, Routes } from "react-router-dom";
import type { FunctionComponent } from "@/common/types";
import Landing from "@/pages/Landing";
import NotFound from "@/pages/NotFound";
import { useAuth } from "@/context/AuthContext";
import { Navigate } from "react-router-dom";
import Ticket from "./pages/Ticket";
import Dashboard from "./pages/Dashboard";

const App = (): FunctionComponent => {
  const { session } = useAuth();

  return (
    <ThemeProvider
      defaultTheme="dark"
      storageKey="vite-ui-theme"
    >
      <Routes>
        <Route
          path="/"
          element={
            session ? (
              <AuthenticatedLayout>
                <Dashboard />
              </AuthenticatedLayout>
            ) : (
              <Navigate
                to="/landing"
                replace
              />
            )
          }
        />

        <Route
          path="/landing"
          element={
            session ? (
              <Navigate
                to="/"
                replace
              />
            ) : (
              <Landing />
            )
          }
        />
        <Route
          path="/signin"
          element={<LoginPage />}
        />
        <Route
          path="/signup"
          element={<SignupPage />}
        />

        <Route
          path="/ticket/:id"
          element={
            session ? (
              <AuthenticatedLayout>
                <Ticket />
              </AuthenticatedLayout>
            ) : (
              <Navigate to="/landing" />
            )
          }
        />

        {/* Old URL for the profile page (D-46) */}
        <Route
          path="/account"
          element={
            <Navigate
              to="/account/profile"
              replace
            />
          }
        />

        <Route
          path="/account/profile"
          element={
            session ? (
              <AuthenticatedLayout>
                <Account session={session} />
              </AuthenticatedLayout>
            ) : (
              <Navigate to="/landing" />
            )
          }
        />

        <Route
          path="/account/security"
          element={
            session ? (
              <AuthenticatedLayout>
                <Security session={session} />
              </AuthenticatedLayout>
            ) : (
              <Navigate to="/landing" />
            )
          }
        />

        <Route
          path="/tickets"
          element={
            session ? (
              <AuthenticatedLayout>
                <Tickets />
              </AuthenticatedLayout>
            ) : (
              <Navigate to="/landing" />
            )
          }
        />

        <Route
          path="*"
          element={<NotFound />}
        />
      </Routes>
    </ThemeProvider>
  );
};

export default App;
