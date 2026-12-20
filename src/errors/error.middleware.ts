
import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AppError } from "./app-error.js";

export const errorHandler = (
    err: unknown,
    req: Request,
    res: Response,
    next: NextFunction
): void => {

    if (err instanceof ZodError) {
        res.status(400).json({
            message: "Validation failed",
            errors: err.issues
        });
        return;
    }

    if (err instanceof AppError) {
        res.status(err.statusCode).json({
            message: err.message
        });
        return;
    }

    console.error(err);

    res.status(500).json({
        message: "Internal server error"
    });
};
