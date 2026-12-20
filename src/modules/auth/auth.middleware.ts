import type { Request,Response,NextFunction } from "express";
import {registerSchema,loginSchema} from "./auth.schema.js"


export const validateRegister =(req:Request,res:Response,next:NextFunction) :void =>{
    req.body=registerSchema.parse(req.body);
    next()
}
export const validateLogin = (req:Request,res:Response,next:NextFunction) :void =>{
    req.body=loginSchema.parse(req.body);
    next()
}