import bcrypt from "bcrypt";
import { prisma } from "../database/prisma.js";

export const authenticate = async (
  email?: string,
  password?: string
) => {
  if (!email || !password) {
    return null;
  }

  const admin = await prisma.admin.findUnique({
    where: { email },
  });

  if (!admin) {
    return null;
  }

  const isPasswordValid = await bcrypt.compare(
    password,
    admin.passwordHash
  );

  if (!isPasswordValid) {
    return null;
  }

  return {
    id: admin.id,
    email: admin.email,
  };
};