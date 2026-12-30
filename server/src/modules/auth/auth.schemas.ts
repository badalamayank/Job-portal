import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.').max(254));

export const registerBody = z.object({
  email,
  // bcrypt ignores everything after 72 bytes, so longer passwords are refused rather than cut.
  password: z.string().min(8, 'Use at least 8 characters.')
    .refine((v) => new TextEncoder().encode(v).length <= 72, 'Use at most 72 characters.'),
  fullName: z.string().trim().min(1, 'Enter your name.').max(100),
  role: z.enum(['candidate', 'recruiter']),
});

export const loginBody = z.object({ email, password: z.string().min(1, 'Enter your password.').max(200) });

export const user = z.object({
  id: z.uuid(),
  email: z.string(),
  fullName: z.string(),
  role: z.enum(['candidate', 'recruiter', 'admin']),
});

export const session = z.object({ accessToken: z.string(), user });

export type User = z.infer<typeof user>;
export type Session = z.infer<typeof session>;
export type RegisterBody = z.infer<typeof registerBody>;
export type LoginBody = z.infer<typeof loginBody>;
