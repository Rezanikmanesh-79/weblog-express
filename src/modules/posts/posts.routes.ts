
import { Router } from "express";

import {
    getPublishedPostsController,
    getPostByIdController,
    createPostController,
    replacePostController,
    updatePostController,
    deletePostController
} from "./posts.controller.js";

import { optionalAuthenticate } from "../users/optional-auth.middleware.js";
import { authenticate } from "../users/auth.middleware.js";
import { authorizeWriter } from "../users/authorize.middleware.js";

const router = Router();

// Public: Read published posts
router.get("/", getPublishedPostsController);

// Public + Optional Authentication: Read one post
router.get(
    "/:id",
    optionalAuthenticate,
    getPostByIdController
);

// Writer: Create a post
router.post(
    "/",
    authenticate,
    authorizeWriter,
    createPostController
);

// Writer: Replace own post
router.put(
    "/:id",
    authenticate,
    authorizeWriter,
    replacePostController
);

// Writer: Partially update own post
router.patch(
    "/:id",
    authenticate,
    authorizeWriter,
    updatePostController
);

// Writer: Delete own post
router.delete(
    "/:id",
    authenticate,
    authorizeWriter,
    deletePostController
);

export default router;
