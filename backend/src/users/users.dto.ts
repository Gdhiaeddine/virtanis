export interface UserRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  createdAt: string;
}

/** The user as the API returns it — never with the password hash. */
export type PublicUser = Omit<UserRecord, 'passwordHash'>;

export function toPublicUser(user: UserRecord): PublicUser {
  const rest = { ...user };
  delete (rest as Partial<UserRecord>).passwordHash;
  return rest;
}
