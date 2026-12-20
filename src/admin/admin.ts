import AdminJS, {
  ComponentLoader,
  flat,
  ValidationError,
  type ActionContext,
  type ActionRequest,
  type ActionResponse,
  type RecordActionResponse,
  type ResourceOptions,
  type UploadedFile,
} from "adminjs";
 
import AdminJSExpress from "@adminjs/express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import pg from "pg";
 
import { getDMMF } from "@prisma/get-dmmf";
import { copyFile, mkdir, readFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
 
import {
  Database,
  Resource,
  getModelByName,
} from "@sergiyiva/adminjs-prisma";
 
import { prisma } from "../database/prisma.js";
import { authenticate } from "./auth.js";
 
// --------------------------------------------------
// Prisma schema and DMMF
// --------------------------------------------------
 
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
 
const schemaPath = join(__dirname, "../../prisma/schema.prisma");
const schema = await readFile(schemaPath, "utf-8");
const fullDMMF = await getDMMF({ datamodel: schema });
 
const clientModulePrisma = {
  Prisma: { dmmf: fullDMMF },
};
 
AdminJS.registerAdapter({ Database, Resource });
 
// --------------------------------------------------
// Environment checks
// --------------------------------------------------
 
const isProduction = process.env.NODE_ENV === "production";
 
const cookieSecret = process.env.ADMINJS_COOKIE_SECRET;
 
if (!cookieSecret || cookieSecret.length < 32) {
  throw new Error(
    "ADMINJS_COOKIE_SECRET must be at least 32 characters long."
  );
}
 
// --------------------------------------------------
// Session store (PostgreSQL in production, memory in development)
// --------------------------------------------------
 
let sessionStore: session.Store | undefined;
 
if (isProduction) {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to store admin sessions.");
  }
 
  const PgStore = connectPgSimple(session);
 
  sessionStore = new PgStore({
    pool: new pg.Pool({ connectionString: process.env.DATABASE_URL }),
    tableName: "admin_sessions",
    createTableIfMissing: true,
  });
}
 
// --------------------------------------------------
// Image uploads (local disk)
// --------------------------------------------------
 
// backend/uploads  ->  serve it in your Express app with:
//   app.use("/uploads", express.static(uploadsDir));
export const uploadsDir = join(__dirname, "../../uploads");
await mkdir(uploadsDir, { recursive: true });
 
// The file extension comes from the mime type we accept,
// never from the name the browser sends (prevents path tricks and .svg/.html uploads).
const IMAGE_EXTENSIONS = new Map<string, string>([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
]);
 
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB per image
const MAX_IMAGES_PER_SAVE = 10;
const UPLOADS_URL_PREFIX = "/uploads/";
 
const isUploadedFile = (value: unknown): value is UploadedFile =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as UploadedFile).path === "string";
 
// Files are first written to a temp folder by the web server.
// If we reject the request, those temp files must be removed.
const discardTempFiles = async (files: UploadedFile[]) => {
  await Promise.all(files.map((file) => unlink(file.path).catch(() => {})));
};
 
// Delete a stored image using its public URL path ("/uploads/posts/3/abc.jpg").
const deleteUploadedFile = async (urlPath: unknown) => {
  if (typeof urlPath !== "string" || !urlPath.startsWith(UPLOADS_URL_PREFIX)) {
    return;
  }
 
  const root = resolve(uploadsDir);
  const target = resolve(root, urlPath.slice(UPLOADS_URL_PREFIX.length));
 
  // never delete anything outside the uploads folder
  if (target.startsWith(root + sep)) {
    await unlink(target).catch(() => {});
  }
};
 
const storeImage = async (postId: number, file: UploadedFile) => {
  const extension = IMAGE_EXTENSIONS.get(file.type) ?? "";
  const storedName = `${randomUUID()}${extension}`;
  const folder = join(uploadsDir, "posts", String(postId));
 
  await mkdir(folder, { recursive: true });
 
  // copy + delete (not rename): the temp folder may be on another drive (C: vs D:)
  await copyFile(file.path, join(folder, storedName));
  await unlink(file.path).catch(() => {});
 
  await prisma.postImage.create({
    data: {
      postId,
      filename: basename(file.name ?? storedName).slice(0, 255),
      path: `${UPLOADS_URL_PREFIX}posts/${postId}/${storedName}`,
      mimeType: file.type,
      size: file.size,
    },
  });
};
 
// --------------------------------------------------
// Custom components (tags and images on the Post form)
// --------------------------------------------------
 
const componentLoader = new ComponentLoader();
 
const Components = {
  TagsEdit: componentLoader.add(
    "TagsEdit",
    join(__dirname, "components", "tags-edit")
  ),
  ImagesEdit: componentLoader.add(
    "ImagesEdit",
    join(__dirname, "components", "images-edit")
  ),
};
 
// --------------------------------------------------
// Role validation
// --------------------------------------------------
 
const allowedRoles = ["USER", "WRITER"] as const;
 
type AccountRole = (typeof allowedRoles)[number];
 
const isAccountRole = (value: unknown): value is AccountRole =>
  typeof value === "string" &&
  (allowedRoles as readonly string[]).includes(value);
 
// AdminJS sends form payloads FLATTENED ("roles.0": "USER", "roles.1": "WRITER"),
// so we must unflatten before we can treat `roles` as an array.
const validateRoles = async (
  request: ActionRequest,
  _context: ActionContext
): Promise<ActionRequest> => {
  if (request.method !== "post" || !request.payload) {
    return request;
  }
 
  const { roles } = flat.unflatten(request.payload) as { roles?: unknown };
 
  const valid =
    Array.isArray(roles) &&
    roles.length > 0 &&
    roles.every(isAccountRole) &&
    new Set(roles).size === roles.length;
 
  if (!valid) {
    throw new ValidationError({
      roles: {
        message:
          "Choose at least one role, without duplicates (USER or WRITER).",
      },
    });
  }
 
  return request;
};
 
// --------------------------------------------------
// Post: tags + images hooks
//
// "tagIds" and "uploadedImages" are VIRTUAL properties: they exist only on
// the form, not as columns. The flow is:
//   before  -> validate them, take them out of the payload, keep them in context
//   (AdminJS saves the post itself)
//   after   -> now that the post has an id, write PostTag rows and image files
// --------------------------------------------------
 
type PostExtras = { tagIds: number[]; images: UploadedFile[] };
type PostContext = ActionContext & {
  postExtras?: PostExtras;
  postImagePaths?: string[];
};
 
const toArray = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];
 
const extractPostExtras = async (
  request: ActionRequest,
  context: ActionContext
): Promise<ActionRequest> => {
  if (request.method !== "post" || !request.payload) {
    return request;
  }
 
  const payload = request.payload;
 
  const tagIds = [
    ...new Set(
      toArray(flat.get(payload, "tagIds"))
        .map(Number)
        .filter((id) => Number.isInteger(id))
    ),
  ];
 
  const images = toArray(flat.get(payload, "uploadedImages")).filter(
    isUploadedFile
  );
 
  const problems: Record<string, { message: string }> = {};
 
  if (tagIds.length === 0) {
    problems.tagIds = { message: "Choose at least one tag." };
  } else {
    const existing = await prisma.tag.count({ where: { id: { in: tagIds } } });
    if (existing !== tagIds.length) {
      problems.tagIds = { message: "One of the chosen tags no longer exists." };
    }
  }
 
  if (images.length > MAX_IMAGES_PER_SAVE) {
    problems.uploadedImages = {
      message: `Upload at most ${MAX_IMAGES_PER_SAVE} images at a time.`,
    };
  } else {
    const invalid = images.find(
      (file) => !IMAGE_EXTENSIONS.has(file.type) || file.size > MAX_IMAGE_BYTES
    );
    if (invalid) {
      problems.uploadedImages = {
        message: `"${invalid.name}" must be a JPG, PNG, WebP or GIF image under 5 MB.`,
      };
    }
  }
 
  if (Object.keys(problems).length > 0) {
    await discardTempFiles(images);
    throw new ValidationError(problems);
  }
 
  (context as PostContext).postExtras = { tagIds, images };
 
  // the virtual properties are not columns: remove them before AdminJS saves
  let cleaned = flat.filterOutParams(payload, "tagIds");
  cleaned = flat.filterOutParams(cleaned, "uploadedImages");
 
  return { ...request, payload: cleaned };
};
 
// When the edit form opens, put the post's current tags into the form.
const loadTagIds = async (
  response: ActionResponse,
  request: ActionRequest,
  _context: ActionContext
): Promise<ActionResponse> => {
  const result = response as RecordActionResponse;
 
  if (request.method !== "get" || !result.record) {
    return response;
  }
 
  const postId = Number(request.params?.recordId);
  if (!Number.isInteger(postId)) {
    return response;
  }
 
  const links = await prisma.postTag.findMany({
    where: { postId },
    select: { tagId: true },
    orderBy: { tagId: "asc" },
  });
 
  result.record.params = flat.set(
    result.record.params,
    "tagIds",
    links.map((link) => link.tagId)
  );
 
  return result;
};
 
const savePostExtras = async (
  response: ActionResponse,
  request: ActionRequest,
  context: ActionContext
): Promise<ActionResponse> => {
  const extras = (context as PostContext).postExtras;
 
  if (request.method !== "post" || !extras) {
    return response;
  }
 
  const record = context.record;
 
  // the post itself failed to save (validation error): keep nothing
  if (!record || !record.isValid()) {
    await discardTempFiles(extras.images);
    return response;
  }
 
  const postId = Number(record.id());
 
  await prisma.$transaction([
    prisma.postTag.deleteMany({ where: { postId } }),
    prisma.postTag.createMany({
      data: extras.tagIds.map((tagId) => ({ postId, tagId })),
    }),
  ]);
 
  for (const file of extras.images) {
    await storeImage(postId, file);
  }
 
  return response;
};
 
// Deleting a post cascades to its PostImage rows in the database,
// so remember the file paths first and remove the files afterwards.
const collectPostImagePaths = async (
  request: ActionRequest,
  context: ActionContext
): Promise<ActionRequest> => {
  const postId = Number(request.params?.recordId);
 
  if (Number.isInteger(postId)) {
    const images = await prisma.postImage.findMany({
      where: { postId },
      select: { path: true },
    });
    (context as PostContext).postImagePaths = images.map((image) => image.path);
  }
 
  return request;
};
 
const removePostImageFiles = async (
  response: ActionResponse,
  _request: ActionRequest,
  context: ActionContext
): Promise<ActionResponse> => {
  if (response.notice?.type === "error") {
    return response;
  }
 
  const paths = (context as PostContext).postImagePaths ?? [];
  await Promise.all(paths.map((path) => deleteUploadedFile(path)));
 
  return response;
};
 
const removeImageFile = async (
  response: ActionResponse,
  _request: ActionRequest,
  context: ActionContext
): Promise<ActionResponse> => {
  if (response.notice?.type !== "error") {
    await deleteUploadedFile(context.record?.param("path"));
  }
 
  return response;
};
 
// --------------------------------------------------
// Reusable property options
// --------------------------------------------------
 
// Every key is spelled out on purpose, so nothing depends on how
// AdminJS merges a partial isVisible object.
const readOnlyTimestamp = {
  isVisible: { list: true, filter: true, show: true, edit: false },
};
 
const timestamps = {
  createdAt: readOnlyTimestamp,
  updatedAt: readOnlyTimestamp,
};
 
const formOnly = {
  isVisible: { list: false, filter: false, show: false, edit: true },
};
 
// --------------------------------------------------
// Resource factory
// --------------------------------------------------
 
const createResource = (modelName: string, options: ResourceOptions = {}) => ({
  resource: {
    model: getModelByName(modelName, clientModulePrisma),
    client: prisma,
    clientModule: clientModulePrisma,
  },
  options,
});
 
// --------------------------------------------------
// AdminJS
// --------------------------------------------------
 
export const admin = new AdminJS({
  rootPath: "/admin",
  componentLoader,
 
  resources: [
    // ---------------- Admin ----------------
    createResource("Admin", {
      navigation: { name: "Users", icon: "Users" },
      titleProperty: "email",
      listProperties: ["id", "email", "createdAt"],
      properties: {
        passwordHash: { isVisible: false },
        ...timestamps,
      },
      // Admins are created with the createAdmin script, not from the panel.
      actions: {
        new: { isAccessible: false },
        edit: { isAccessible: false },
        delete: { isAccessible: false },
      },
    }),
 
    // ---------------- Account ----------------
    createResource("Account", {
      navigation: { name: "Users", icon: "Users" },
      titleProperty: "email",
      listProperties: ["id", "email", "name", "roles", "createdAt"],
      filterProperties: ["email", "name", "roles", "createdAt"],
      sort: { sortBy: "createdAt", direction: "desc" },
      properties: {
        passwordHash: { isVisible: false },
        roles: {
          isArray: true,
          availableValues: allowedRoles.map((role) => ({
            value: role,
            label: role,
          })),
        },
        ...timestamps,
      },
      actions: {
        // Accounts register through the API
        new: { isAccessible: false },
        edit: { before: [validateRoles] },
      },
    }),
 
    // ---------------- Post ----------------
    createResource("Post", {
      navigation: { name: "Content", icon: "FileText" },
      titleProperty: "title",
      listProperties: ["id", "title", "authorId", "published", "createdAt"],
      filterProperties: ["title", "published", "authorId", "createdAt"],
      sort: { sortBy: "createdAt", direction: "desc" },
      properties: {
        // textarea (not richtext) so raw HTML is never stored by accident
        content: { type: "textarea" },
 
        // virtual form fields (not database columns)
        tagIds: {
          ...formOnly,
          type: "string",
          position: 50,
          components: { edit: Components.TagsEdit },
        },
        uploadedImages: {
          ...formOnly,
          type: "string",
          position: 51,
          components: { edit: Components.ImagesEdit },
        },
 
        ...timestamps,
      },
      actions: {
        new: {
          before: [extractPostExtras],
          after: [savePostExtras],
        },
        edit: {
          before: [extractPostExtras],
          after: [loadTagIds, savePostExtras],
        },
        delete: {
          before: [collectPostImagePaths],
          after: [removePostImageFiles],
        },
        // bulk delete would leave image files behind
        bulkDelete: { isAccessible: false },
      },
    }),
 
    // ---------------- Comment ----------------
    createResource("Comment", {
      navigation: { name: "Content", icon: "FileText" },
      titleProperty: "title",
      // the foreign keys are userId (author) and postId (post)
      listProperties: ["id", "title", "userId", "postId", "published", "createdAt"],
      filterProperties: ["title", "published", "userId", "postId", "createdAt"],
      sort: { sortBy: "createdAt", direction: "desc" },
      properties: {
        content: { type: "textarea" },
        ...timestamps,
      },
    }),
 
    // ---------------- Tag ----------------
    createResource("Tag", {
      navigation: { name: "Content", icon: "FileText" },
      titleProperty: "name",
      listProperties: ["id", "name"],
    }),
 
    // ---------------- PostImage ----------------
    // Images are added from the Post form. This screen is for browsing
    // them and deleting one (the file on disk is removed as well).
    createResource("PostImage", {
      navigation: { name: "Content", icon: "FileText" },
      titleProperty: "filename",
      listProperties: ["id", "filename", "mimeType", "size", "postId", "createdAt"],
      properties: {
        createdAt: readOnlyTimestamp,
      },
      actions: {
        new: { isAccessible: false },
        edit: { isAccessible: false },
        bulkDelete: { isAccessible: false },
        delete: { after: [removeImageFile] },
      },
    }),
  ],
 
  branding: {
    companyName: "Weblog Admin",
  },
 
  // AdminJS has no "label" property option: field labels come from translations.
  locale: {
    language: "en",
    translations: {
      en: {
        resources: {
          Post: {
            properties: {
              tagIds: "Tags",
              uploadedImages: "Add images",
            },
          },
        },
      },
    },
  },
});
 
if (process.env.NODE_ENV === "development") {
  admin.watch();
}
 
// --------------------------------------------------
// Authenticated router
// --------------------------------------------------
 
export const adminRouter = AdminJSExpress.buildAuthenticatedRouter(
  admin,
  {
    authenticate,
    cookieName: "adminjs",
    cookiePassword: cookieSecret,
  },
  null,
  {
    secret: cookieSecret,
    resave: false,
    saveUninitialized: false,
    name: "adminjs",
    store: sessionStore,
    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
    },
  }
);
 