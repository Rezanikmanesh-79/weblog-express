import {z} from "zod"

export const registerSchema = z.object({
    email:z.email().trim(),
    password:z.string().min(8),
    name:z.string().min(3).optional(),
});

export const loginSchema = z.object({
    email:z.email(),
    password:z.string().min(1),
})

export type RegisterInput=z.infer<typeof registerSchema>
export type LoginInput=z.infer<typeof loginSchema>