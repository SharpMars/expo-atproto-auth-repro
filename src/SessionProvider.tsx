import type { AtprotoDid, ExpoOAuthClientInterface, OAuthSession } from "@atproto/oauth-client-expo";
import * as store from "expo-secure-store";
import {
  PropsWithChildren,
  RefObject,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useState,
} from "react";

const CURRENT_AUTH_DID = "oauth_provider-current";

const SessionContext = createContext<{
  session: null | OAuthSession;
  isLoading: boolean;
  isLoggedIn: boolean;
  signIn: (input: string) => Promise<void>;
  signOut: () => Promise<void>;
}>({
  session: null,
  isLoading: false,
  isLoggedIn: false,
  signIn: async () => {
    throw new Error("AuthContext not initialized");
  },
  signOut: async () => {
    throw new Error("AuthContext not initialized");
  },
});

export function SessionProvider({
  client,
  children,
  ref,
}: PropsWithChildren<{
  client: ExpoOAuthClientInterface;
  ref: RefObject<any>;
}>) {
  const [initialized, setInitialized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<null | OAuthSession>(null);

  // Initialize by restoring the previously loaded session, if any.
  useEffect(() => {
    setInitialized(false);
    setSession(null);

    void client
      .handleCallback()
      .then(async (newSession) => {
        if (newSession) return setSession(newSession);

        const lastDid = await store.getItemAsync(CURRENT_AUTH_DID);
        if (!lastDid) return;

        // Use "false" as restore argument to allow the app to work off-line
        const restoredSession = await client.restore(lastDid, false);
        setSession(restoredSession);

        // Force a refresh here, which will cause the session to be deleted
        // by the "deleted" event handler if the refresh token was revoked
        await restoredSession.getTokenInfo(true);
      })
      .catch((err) => {
        console.warn("Error setting up OAuth Session", err);
      })
      .finally(() => {
        setInitialized(true);
        setLoading(false);
      });
  }, [client]);

  // If the current session gets deleted (e.g. from another browser tab, or
  // because a refresh token was revoked), clear it
  useImperativeHandle(ref, () => {
    return {
      onDeleted: (sub: AtprotoDid) => {
        if (!session) return;
        if (sub === session.did) {
          setSession(null);
          void store.deleteItemAsync(CURRENT_AUTH_DID);
        }
      },
    };
  });

  // When initializing the AuthProvider, we used "false" as restore's refresh
  // argument so that the app can work off-line. The following effect will
  // ensure that the session is pro actively refreshed whenever the app gets
  // back online.
  useEffect(() => {
    if (!session) return;

    // @NOTE If the refresh token was revoked, the "deleted" event will be
    // triggered on the client, causing the previous effect to clear the session
    const check = () => {
      void session.getTokenInfo(true).catch((err) => {
        console.warn("Failed to refresh token", err);
      });
    };

    const interval = setInterval(check, 10 * 60e3);
    return () => clearInterval(interval);
  }, [session]);

  const signIn = useCallback(
    async (input: string) => {
      setLoading(true);

      try {
        const session = await client.restore(input, true).catch(async (_err) => client.signIn(input));

        setSession(session);
        await store.setItemAsync(CURRENT_AUTH_DID, session.did);
      } catch (err) {
        console.warn(err);
      } finally {
        setLoading(false);
      }
    },
    [client]
  );

  const signOut = useCallback(async () => {
    if (session) {
      setSession(null);
      setLoading(true);
      try {
        await session.signOut();
      } finally {
        setLoading(false);
      }
      await store.deleteItemAsync(CURRENT_AUTH_DID);
    }
  }, [session]);

  return (
    <SessionContext.Provider
      value={{
        session,

        isLoading: !initialized || loading,
        isLoggedIn: !!session,

        signIn,
        signOut,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}

export function useOAuthSession(): OAuthSession {
  const { session } = useSession();
  if (!session) throw new Error("User is not logged in");
  return session;
}
