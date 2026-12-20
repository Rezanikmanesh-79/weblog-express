
import type { Request, Response } from "express";
import { register,login } from "./auth.service.js";
import { tr } from "zod/locales";

export const registerController = async (req: Request,res: Response): Promise<void> => {
    const user = await register(req.body);

    res.status(201).json({
        message: "Registration successful",
        user
    });
};

export const loginController = async (
    req: Request,
    res: Response
): Promise<void> => {
    const result = await login(req.body);

    res.status(200).json({
        message: "Login successful",
        accessToken: result.accessToken,
        user: result.user
    });
};