import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/supabaseClient";
import type { Session } from "@supabase/supabase-js";
import type { AuthContextProviderProps } from "@/common/types";
import { AuthContext } from "@/context/AuthContext";

const AuthContextProviderV2: React.FC<AuthContextProviderProps> = ({
  children,
}: AuthContextProviderProps) => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  const signUpUser = async (email: string, password: string, name: string) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.toLowerCase(),
      password: password,
      // Stored in auth.users.raw_user_meta_data; the handle_new_user trigger
      // copies it into public.users.name
      options: { data: { name: name.trim() } },
    });

    if (error) {
      console.log("SIgn up error", error);
      return { sucesses: false, error: error };
    }
    return { sucesses: true, data };
  };

  const signInUser = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.toLowerCase(),
      password: password,
    });

    if (error) {
      console.log("SIgn in error", error);
      return { sucesses: false, error: error };
    }
    return { sucesses: true, data };
  };

  // Sign in and sign up are the same call: Supabase creates the account the
  // first time a Google user signs in. Default (implicit) flow: Supabase sends
  // the session back in the URL #fragment and supabase-js reads it on load.
  // redirectTo must be listed in Supabase → Auth → URL Configuration →
  // Redirect URLs, or Supabase falls back to the Site URL.
  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/` },
    });

    if (error) {
      console.log("Google sign in error", error);
      return { sucesses: false, error };
    }
    return { sucesses: true };
  };

  // D-41: each guest is a new anonymous auth user (auth.users.is_anonymous).
  // The handle_new_user trigger makes them an agent named "Guest". There's no
  // way back into a guest account after signing out.
  const signInAsGuest = async () => {
    const { error } = await supabase.auth.signInAnonymously();

    if (error) {
      console.log("Guest sign in error", error);
      return { sucesses: false, error };
    }
    return { sucesses: true };
  };

  // D-46: see AuthContextValue in common/types.ts for the reauthentication flow
  const updatePassword = async (
    password: string,
    currentPassword: string,
    nonce?: string,
  ) => {
    const { error } = await supabase.auth.updateUser({
      password,
      current_password: currentPassword,
      ...(nonce ? { nonce } : {}),
    });

    if (error) {
      return { sucesses: false, error };
    }
    return { sucesses: true };
  };

  const sendReauthenticationCode = async () => {
    const { error } = await supabase.auth.reauthenticate();

    if (error) {
      console.log("Reauthentication error", error);
      return { sucesses: false, error };
    }
    return { sucesses: true };
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Error signing out:", error);
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      console.log("Supabase session:", session);
      console.log("Supabase user:", session?.user);
      setLoading(false);
    });

    supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      // Drop every cached query so the next user to sign in on this tab
      // never sees the previous user's data. SIGNED_OUT also fires for
      // sign-outs from another tab and for sessions that can't be refreshed.
      if (event === "SIGNED_OUT") {
        queryClient.clear();
      }
      console.log("Auth event:", event, "session:", session);
      console.log("Auth user:", session?.user);
    });
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        signUpUser,
        signInUser,
        signInWithGoogle,
        signInAsGuest,
        signOut,
        updatePassword,
        sendReauthenticationCode,
      }}
    >
      {/* Restoring the session reads local storage and is near-instant, so
          render nothing rather than flash a loading message */}
      {loading ? null : children}
    </AuthContext.Provider>
  );
};

export default AuthContextProviderV2;
