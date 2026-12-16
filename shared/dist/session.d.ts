/**
 * Shared session types for Virtanis authentication.
 * Used by both frontend and backend.
 */
export interface SessionPayload {
    userId: string;
    email: string;
    role?: string;
    sessionId?: string;
    exp: number;
}
export declare const SESSION_COOKIE_NAME = "virtanis_session";
export declare const SESSION_MAX_AGE_SECONDS: number;
export declare function getSessionCookieOptions(isProduction?: boolean): {
    name: string;
    httpOnly: boolean;
    sameSite: "lax";
    secure: boolean;
    path: string;
    maxAge: number;
};
//# sourceMappingURL=session.d.ts.map