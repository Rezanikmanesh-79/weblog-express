import {Router} from "express"
import { getMeController } from "./users.controller.js";
import {authenticate } from "./auth.middleware.js"

const router=Router();
router.get("/me",authenticate,getMeController)
export default router;