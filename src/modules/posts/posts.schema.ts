
import { z } from "zod";

const tagsSchema = z.array(
    z.string().trim().min(1)
).refine(
    (tags) => new Set(tags).size === tags.length,
    {
        message: "Duplicate tags are not allowed"
    }
);

// POST
export const createPostSchema = z.object({
    title: z.string().trim().min(1).max(255),
    content: z.string().trim().min(1),
    coverImage: z.string().nullable().optional(),
    tags: tagsSchema.default([])
});

export type CreatePostInput = z.infer<typeof createPostSchema>;

// PUT: Full replacement
export const replacePostSchema = z.object({
    title: z.string().trim().min(1).max(255),
    content: z.string().trim().min(1),
    coverImage: z.string().nullable(),
    tags: tagsSchema
});

export type ReplacePostInput = z.infer<typeof replacePostSchema>;

// PATCH: Partial update
export const updatePostSchema = z.object({
    title: z.string().trim().min(1).max(255).optional(),
    content: z.string().trim().min(1).optional(),
    coverImage: z.string().nullable().optional(),
    tags: tagsSchema.optional()
}).refine(
    (data) => Object.keys(data).length > 0,
    {
        message: "At least one field must be provided"
    }
);

export type UpdatePostInput = z.infer<typeof updatePostSchema>;
