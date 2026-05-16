import { SessionProvider } from "./SessionProvider";
import { createRef } from "react";
import {
  AtprotoDid,
  ExpoOAuthClient,
  ExpoOAuthClientInterface,
  ExpoOAuthClientOptions,
} from "@atproto/oauth-client-expo";
import SignIn from "./sign-in";

const sessionProviderRef = createRef<{ onDeleted: (sub: AtprotoDid) => void }>();
const oauthOps: ExpoOAuthClientOptions = {
  handleResolver: "https://slingshot.microcosm.blue",
  clientMetadata: require("../oauth-client-metadata.json"),
  onDelete(sub, cause) {
    if (sessionProviderRef.current) sessionProviderRef.current.onDeleted(sub);
  },
};
const oauth: ExpoOAuthClientInterface = new ExpoOAuthClient(oauthOps);

export default function App() {
  return (
    <SessionProvider client={oauth} ref={sessionProviderRef}>
      <SignIn />
    </SessionProvider>
  );
}
