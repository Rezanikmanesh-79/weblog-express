import type { Request, Response, NextFunction } from "express";
import { prisma } from "../../database/prisma.js";
import { AppError } from "../../errors/app-error.js";

export const authorizeWriter = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    const user = await prisma.account.findUnique({
        where: {
            id: req.user!.id
        },
        select: {
            roles: true
        }
    });

    if (!user || !user.roles.includes("WRITER")) {
        throw new AppError("Forbidden", 403);
    }

    next();
};