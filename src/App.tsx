import { useEffect } from "react";
import { BrowserRouter, Navigate, useRoutes } from "react-router-dom";
import { CicloProvider } from "./state/store";
import { useCiclo } from "./state/hooks";
import { useAlerts } from "./lib/alerts";
import { useWeather } from "./lib/weather";
import { useRideTracking } from "./lib/rideTracker";
import { useForecasts } from "./lib/forecast";
import { routes as onboarding } from "./screens/onboarding/routes";
import { routes as today } from "./screens/today/routes";
import { routes as batteries } from "./screens/batteries/routes";
import { routes as calendar } from "./screens/calendar/routes";
import { routes as ask } from "./screens/ask/routes";
import { routes as me } from "./screens/me/routes";
import { routes as demo } from "./screens/demo/routes";

function Home() {
  const { state } = useCiclo();
  return <Navigate to={state.onboarded ? "/today" : "/welcome"} replace />;
}

function AppRoutes() {
  const { state } = useCiclo();
  useAlerts();
  useWeather();
  useRideTracking();
  useForecasts();
  // The rider's language (M3) applies app-wide.
  useEffect(() => {
    document.documentElement.lang = state.settings.language;
  }, [state.settings.language]);
  return useRoutes([
    { path: "/", element: <Home /> },
    ...onboarding,
    ...today,
    ...batteries,
    ...calendar,
    ...ask,
    ...me,
    ...demo,
    { path: "*", element: <Home /> },
  ]);
}

export default function App() {
  return (
    <CicloProvider>
      <BrowserRouter>
        <div className="device">
          <AppRoutes />
        </div>
      </BrowserRouter>
    </CicloProvider>
  );
}
