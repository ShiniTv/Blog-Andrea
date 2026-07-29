import { useCallback, useEffect, useState } from "react";
import type { Session, SupabaseClient, User } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { createBrowserSupabase } from "./supabase";

let browserClient: SupabaseClient<Database> | null | undefined;

export function getBrowserSupabase() {
  if (typeof window === "undefined") return null;
  if (browserClient === undefined) {
    browserClient = createBrowserSupabase();
  }
  return browserClient;
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [supabase, setSupabase] = useState<SupabaseClient<Database> | null>(null);

  useEffect(() => {
    const client = getBrowserSupabase();
    setSupabase(client);

    if (!client) {
      setLoading(false);
      return;
    }

    let active = true;

    client.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    const { data: sub } = client.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setUser(next?.user ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const client = getBrowserSupabase();
    if (!client) return { error: new Error("Supabase no configurado") };
    const { error } = await client.auth.signInWithPassword({ email, password });
    return { error };
  }, []);

  const signOut = useCallback(async () => {
    const client = getBrowserSupabase();
    if (!client) return;
    await client.auth.signOut();
  }, []);

  return { session, user, loading, signIn, signOut, supabase };
}
