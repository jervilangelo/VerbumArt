import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 12;

const email = z.email({ error: "Enter a valid email address." }).max(254).trim().toLowerCase();
const password = z
  .string()
  .min(MIN_PASSWORD_LENGTH, { error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` })
  .max(72, { error: "Use at most 72 characters." });

export const signInInput = z.object({
  email,
  password: z.string().min(1, { error: "Enter your password." }).max(72),
  next: z.string().max(512).optional(),
});

export const signUpInput = z.object({
  email,
  password,
  displayName: z.string().trim().min(1, { error: "Enter your name." }).max(80),
  next: z.string().max(512).optional(),
});

export const resetInput = z.object({ email });

export const updatePasswordInput = z
  .object({ password, confirm: z.string() })
  .refine((value) => value.password === value.confirm, {
    error: "The passwords do not match.",
    path: ["confirm"],
  });
