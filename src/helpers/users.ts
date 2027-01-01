import { type User, UserRole } from "@/plugins/api/interfaces";

/** Username of the Home Assistant integration's system account. */
export const HOMEASSISTANT_SYSTEM_USER = "homeassistant_system";

/** Whether the user is the Home Assistant integration's system account. */
export const isSystemUser = (user: User): boolean =>
  user.username === HOMEASSISTANT_SYSTEM_USER;

/**
 * Whether the user can have a passkey and linked sign-ins, and sign in a device.
 * A guest or service account can't, as it is not of one person.
 */
export const canLinkSignIns = (user: User): boolean =>
  user.role !== UserRole.GUEST && user.role !== UserRole.SERVICE;

/**
 * Whether the user has a password to sign in with. A user without one only signs
 * in at an identity provider.
 */
export const userHasPassword = (user: User | undefined): boolean =>
  user?.has_password ?? true;
