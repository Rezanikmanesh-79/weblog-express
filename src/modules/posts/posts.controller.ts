
import type { Request, Response } from "express";

import {
    createPost,
    getPublishedPosts,
    getPostById,
    replacePost,
    updatePost,
    deletePost
} from "./posts.service.js";

import {
    createPostSchema,
    replacePostSchema,
    updatePostSchema
} from "./posts.schema.js";

import { AppError } from "../../errors/app-error.js";

// Validate and parse post ID
const getPostId = (value: string | string[]): number => {
    if (typeof value !== "string") {
        throw new AppError("Invalid post ID", 400);
    }

    const id = Number(value);

    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new AppError("Invalid post ID", 400);
    }

    return id;
};

// POST /posts
// Create a new post
export const createPostController = async (
    req: Request,
    res: Response
): Promise<void> => {
    const data = createPostSchema.parse(req.body);

    const post = await createPost(
        data,
        req.user!.id
    );

    res.status(201).json({
        message: "Post created successfully",
        post
    });
};

// GET /posts
// Get all published posts
export const getPublishedPostsController = async (
    req: Request,
    res: Response
): Promise<void> => {
    const posts = await getPublishedPosts();

    res.status(200).json({
        posts
    });
};

// GET /posts/:id
// Get a published post or the authenticated author's own post
export const getPostByIdController = async (
    req: Request,
    res: Response
): Promise<void> => {
    const id = getPostId(req.params.id!);
    const userId = req.user?.id;

    const post = await getPostById(
        id,
        userId
    );

    if (!post) {
        throw new AppError("Post not found", 404);
    }

    res.status(200).json({
        post
    });
};

// PUT /posts/:id
// Replace all editable post fields
export const replacePostController = async (
    req: Request,
    res: Response
): Promise<void> => {
    const id = getPostId(req.params.id!);

    const data = replacePostSchema.parse(
        req.body
    );

    const post = await replacePost(
        id,
        req.user!.id,
        data
    );

    res.status(200).json({
        message: "Post replaced successfully",
        post
    });
};

// PATCH /posts/:id
// Partially update a post
export const updatePostController = async (
    req: Request,
    res: Response
): Promise<void> => {
    const id = getPostId(req.params.id!);

    const data = updatePostSchema.parse(
        req.body
    );

    const post = await updatePost(
        id,
        req.user!.id,
        data
    );

    res.status(200).json({
        message: "Post updated successfully",
        post
    });
};

// DELETE /posts/:id
// Delete an author's own post
export const deletePostController = async (
    req: Request,
    res: Response
): Promise<void> => {
    const id = getPostId(req.params.id!);

    const result = await deletePost(
        id,
        req.user!.id
    );

    res.status(200).json({
        message: "Post deleted successfully",
        ...result
    });
};
