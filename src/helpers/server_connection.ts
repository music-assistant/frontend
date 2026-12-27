import {
  type ConnectionIdentity,
  createLocalConnectionIdentity,
  createRemoteConnectionIdentity,
} from "@/helpers/connection_identity";
import { api } from "@/plugins/api";
import { remoteConnectionManager } from "@/plugins/remote";

/** The identity of the server the API is connected to, if it has one. */
export function getCurrentConnectionIdentity(): ConnectionIdentity | undefined {
  return api.isRemoteConnection.value
    ? createRemoteConnectionIdentity(
        remoteConnectionManager.currentRemoteId.value,
      )
    : createLocalConnectionIdentity(api.baseUrl);
}
