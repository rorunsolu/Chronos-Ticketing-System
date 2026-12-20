import { createContext, useContext } from "react";
import type { AuthContextValue } from "@/common/types";

// The provider component lives in AuthProvider.tsx. Keeping it out of this
// file lets Vite hot-reload it (react-refresh/only-export-components).
export const AuthContext = createContext<AuthContextValue | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthContextProviderV2");
  }

  return context;
};
