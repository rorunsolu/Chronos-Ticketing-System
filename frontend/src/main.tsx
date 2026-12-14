import App from "./App.tsx";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import AuthContext from "@/context/AuthProvider.tsx";
import { TooltipProvider } from "@/components/ui/tooltip";

import "@/index.css";
import "@/App.css";

const queryClient = new QueryClient();

const rootElement = document.getElementById("root") as HTMLElement;
if (!rootElement.innerHTML) {
  const root = createRoot(rootElement);
  root.render(
    <StrictMode>
      <BrowserRouter>
        <QueryClientProvider client={queryClient}>
          <AuthContext>
            <TooltipProvider>
              <App />
            </TooltipProvider>
          </AuthContext>
          <ReactQueryDevtools initialIsOpen={true} />
        </QueryClientProvider>
      </BrowserRouter>
    </StrictMode>,
  );
}
