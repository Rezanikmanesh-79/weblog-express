import type { Request, Response } from "express";
import { prisma } from "../../database/prisma.js";

export const getMeController = async (
    req: Request,
    res: Response
): Promise<void> => {

    const user = await prisma.account.findUnique({
        where: {
            id: req.user!.id
        },
        select: {
            id: true,
            email: true,
            name: true,
            profileImage: true,
            roles: true,
            createdAt: true,

            posts: {
                select: {
                    id: true,
                    title: true,
                    content: true,
                    coverImage: true,
                    published: true,
                    createdAt: true,
                    updatedAt: true
                },
                orderBy: {
                    createdAt: "desc"
                }
            }
        }
    });

    if (!user) {
        res.status(404).json({
            message: "User not found"
        });
        return;
    }

    res.status(200).json({
        user
    });
};