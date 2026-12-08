/** POST /api/auth/login request body. */
export interface LoginDto {
  email?: string;
  password?: string;
}

/** POST /api/auth/register request body. */
export interface RegisterDto {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
}
