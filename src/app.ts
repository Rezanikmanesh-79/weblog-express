import express from "express";
import morgan from "morgan";

import { admin, adminRouter } from "./admin/admin.js";
import { errorHandler } from "./errors/error.middleware.js";
import authRoutes from "./modules/auth/auth.routes.js";
import usersRoutes from "./modules/users/users.routes.js"
import postsRoutes from "./modules/posts/posts.routes.js";
const app = express();

const API_VERSION = "/api/v1";

app.use(morgan("dev"));
app.use(express.json());

app.use(admin.options.rootPath, adminRouter);

app.use(`${API_VERSION}/auth`, authRoutes);
app.use(`${API_VERSION}/users`, usersRoutes);
app.use(`${API_VERSION}/posts`, postsRoutes);

app.use(errorHandler);

export default app;