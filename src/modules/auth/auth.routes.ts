import { Router } from "express";
import { registerController,loginController } from "./auth.controller.js"
import { validateRegister,validateLogin } from "./auth.middleware.js";

const router = Router()

router.post("/register",validateRegister,registerController)
router.post("/login",validateLogin,loginController)

export default router