
import { prisma } from "../../database/prisma.js";
import type {
    CreatePostInput,
    ReplacePostInput,
    UpdatePostInput
} from "./posts.schema.js";

import { AppError } from "../../errors/app-error.js";
import { unlink } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const uploadsDir = fileURLToPath(
    new URL("../../../uploads/", import.meta.url)
);

const validateTags = async (
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    names: string[]
) => {
    const tags = await tx.tag.findMany({
        where: {
            name: {
                in: names
            }
        },
        select: {
            id: true,
            name: true
        }
    });

    if (tags.length !== names.length) {
        const foundNames = new Set(
            tags.map((tag) => tag.name)
        );

        const unknownTags = names.filter(
            (name) => !foundNames.has(name)
        );

        throw new AppError(
            `Unknown tags: ${unknownTags.join(", ")}`,
            400
        );
    }

    return tags;
};

const buildTagRelations = (
    tags: { id: number; name: string }[]
) => ({
    deleteMany: {},
    create: tags.map((tag) => ({
        tag: {
            connect: {
                id: tag.id
            }
        }
    }))
});

// CREATE
export const createPost = async (
    data: CreatePostInput,
    authorId: number
) => {
    return prisma.$transaction(async (tx) => {
        const tags = await validateTags(tx, data.tags);

        return tx.post.create({
            data: {
                title: data.title,
                content: data.content,
                coverImage: data.coverImage ?? null,
                authorId,
                tags: {
                    create: tags.map((tag) => ({
                        tag: {
                            connect: {
                                id: tag.id
                            }
                        }
                    }))
                }
            },
            select: {
                id: true,
                title: true,
                content: true,
                coverImage: true,
                published: true,
                createdAt: true,
                updatedAt: true,
                author: {
                    select: {
                        id: true,
                        name: true,
                        profileImage: true
                    }
                },
                tags: {
                    select: {
                        tag: {
                            select: {
                                id: true,
                                name: true
                            }
                        }
                    }
                }
            }
        });
    });
};

// READ: Published posts
export const getPublishedPosts = async () => {
    return prisma.post.findMany({
        where: {
            published: true
        },
        orderBy: {
            createdAt: "desc"
        },
        select: {
            id: true,
            title: true,
            content: true,
            coverImage: true,
            createdAt: true,
            updatedAt: true,
            author: {
                select: {
                    id: true,
                    name: true,
                    profileImage: true
                }
            },
            tags: {
                select: {
                    tag: {
                        select: {
                            id: true,
                            name: true
                        }
                    }
                }
            }
        }
    });
};

// READ: One published post or own post
export const getPostById = async (
    id: number,
    userId?: number
) => {
    return prisma.post.findFirst({
        where: {
            id,
            OR: [
                { published: true },
                ...(userId !== undefined
                    ? [{ authorId: userId }]
                    : [])
            ]
        },
        select: {
            id: true,
            title: true,
            content: true,
            coverImage: true,
            published: true,
            createdAt: true,
            updatedAt: true,
            author: {
                select: {
                    id: true,
                    name: true,
                    profileImage: true
                }
            },
            tags: {
                select: {
                    tag: {
                        select: {
                            id: true,
                            name: true
                        }
                    }
                }
            }
        }
    });
};

// Shared ownership check
const ensurePostOwnership = async (
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    id: number,
    authorId: number
) => {
    const post = await tx.post.findFirst({
        where: {
            id,
            authorId
        },
        select: {
            id: true
        }
    });

    if (!post) {
        throw new AppError("Post not found", 404);
    }
};

// PUT: Full replacement
export const replacePost = async (
    id: number,
    authorId: number,
    data: ReplacePostInput
) => {
    return prisma.$transaction(async (tx) => {
        await ensurePostOwnership(tx, id, authorId);

        const tags = await validateTags(tx, data.tags);

        return tx.post.update({
            where: { id },
            data: {
                title: data.title,
                content: data.content,
                coverImage: data.coverImage,
                tags: buildTagRelations(tags)
            },
            select: {
                id: true,
                title: true,
                content: true,
                coverImage: true,
                published: true,
                createdAt: true,
                updatedAt: true,
                author: {
                    select: {
                        id: true,
                        name: true,
                        profileImage: true
                    }
                },
                tags: {
                    select: {
                        tag: {
                            select: {
                                id: true,
                                name: true
                            }
                        }
                    }
                }
            }
        });
    });
};

// PATCH: Partial update
export const updatePost = async (
    id: number,
    authorId: number,
    data: UpdatePostInput
) => {
    return prisma.$transaction(async (tx) => {
        await ensurePostOwnership(tx, id, authorId);

        const tags = data.tags !== undefined
            ? await validateTags(tx, data.tags)
            : undefined;

        return tx.post.update({
            where: { id },
            data: {
                ...(data.title !== undefined && {
                    title: data.title
                }),
                ...(data.content !== undefined && {
                    content: data.content
                }),
                ...(data.coverImage !== undefined && {
                    coverImage: data.coverImage
                }),
                ...(tags !== undefined && {
                    tags: buildTagRelations(tags)
                })
            },
            select: {
                id: true,
                title: true,
                content: true,
                coverImage: true,
                published: true,
                createdAt: true,
                updatedAt: true,
                author: {
                    select: {
                        id: true,
                        name: true,
                        profileImage: true
                    }
                },
                tags: {
                    select: {
                        tag: {
                            select: {
                                id: true,
                                name: true
                            }
                        }
                    }
                }
            }
        });
    });
};

// DELETE
export const deletePost = async (
    id: number,
    authorId: number
) => {
    const imagePaths = await prisma.$transaction(async (tx) => {
        await ensurePostOwnership(tx, id, authorId);

        const images = await tx.postImage.findMany({
            where: {
                postId: id
            },
            select: {
                path: true
            }
        });

        await tx.post.delete({
            where: {
                id
            }
        });

        return images.map((image) => image.path);
    });

    // Database deletion succeeded. Now remove physical files.
    const root = resolve(uploadsDir);

    const results = await Promise.allSettled(
        imagePaths.map(async (imagePath) => {
            if (!imagePath.startsWith("/uploads/")) {
                return;
            }

            const target = resolve(
                root,
                imagePath.slice("/uploads/".length)
            );

            if (!target.startsWith(root + sep)) {
                return;
            }

            await unlink(target);
        })
    );

    const failedDeletions = results.filter(
        (result) => result.status === "rejected"
    );

    if (failedDeletions.length > 0) {
        console.error(
            `Failed to delete ${failedDeletions.length} physical post image(s).`
        );
    }

    return {
        id,
        deleted: true,
        imageFilesDeleted: imagePaths.length - failedDeletions.length
    };
};
