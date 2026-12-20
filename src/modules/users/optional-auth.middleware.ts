
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { AppError } from "../../errors/app-error.js";

export const optionalAuthenticate = (
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    const authHeader = req.headers.authorization;

    // No token: continue as guest
    if (!authHeader) {
        next();
        return;
    }

    if (!authHeader.startsWith("Bearer ")) {
        throw new AppError("Invalid authorization header", 401);
    }

    const token = authHeader.slice(7).trim();

    if (!token) {
        throw new AppError("Unauthorized", 401);
    }

    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
        throw new Error("JWT_SECRET is not configured");
    }

    let payload: jwt.JwtPayload | string;

    try {
        payload = jwt.verify(token, jwtSecret, {
            algorithms: ["HS256"]
        });
    } catch (error) {
        if (
            error instanceof jwt.TokenExpiredError ||
            error instanceof jwt.JsonWebTokenError
        ) {
            throw new AppError("Invalid or expired token", 401);
        }

        throw error;
    }

    if (
        typeof payload === "string" ||
        typeof payload.sub !== "string" ||
        !/^\d+$/.test(payload.sub)
    ) {
        throw new AppError("Invalid token payload", 401);
    }

    req.user = {
        id: Number(payload.sub)
    };

    next();
};
