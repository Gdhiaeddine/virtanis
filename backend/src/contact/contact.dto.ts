/** POST /api/contact request headers (origin/referer checks). */
export interface ContactHeaders {
  origin?: string;
  referer?: string;
  contactFormSource?: string;
}
