import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../database/prisma.js";
import { AppError } from "../../errors/app-error.js";
import type { LoginInput, RegisterInput } from "./auth.schema.js";


export const register = async (data: RegisterInput) => {

    const existingUser = await prisma.account.findUnique({
        where: {
            email: data.email
        },
        select: {
            id: true
        }
    });

    if (existingUser) {
        throw new AppError("Email already registered", 409);
    }

    const passwordHash = await bcrypt.hash(data.password, 12);

    try {
        const newUser = await prisma.account.create({
            data: {
                email: data.email,
                name: data.name,
                passwordHash
            },
            select: {
                id: true,
                email: true,
                name: true,
                profileImage: true,
                roles: true,
                createdAt: true
            }
        });

        return newUser;

    } catch (error: unknown) {

        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {
            throw new AppError("Email already registered", 409);
        }

        throw error;
    }
};

export const login = async (data: LoginInput) => {
    const existingUser = await prisma.account.findUnique({
        where: {
            email: data.email
        },
        select: {
            id: true,
            email: true,
            passwordHash: true
        }
    });

    if (!existingUser) {
        throw new AppError("Invalid email or password", 401);
    }

    const isPasswordValid = await bcrypt.compare(
        data.password,
        existingUser.passwordHash
    );

    if (!isPasswordValid) {
        throw new AppError("Invalid email or password", 401);
    }

    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
        throw new Error("JWT_SECRET is not configured");
    }

    const payload = {
        sub: String(existingUser.id)
    };

const userJwt = jwt.sign(payload, jwtSecret, {
    expiresIn: "15m",
    algorithm: "HS256"
});

    return {
        accessToken: userJwt,
        user: {
            id: existingUser.id,
            email: existingUser.email
        }
    };
};