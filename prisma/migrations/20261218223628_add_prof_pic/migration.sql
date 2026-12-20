-- AlterTable
ALTER TABLE "Admin" ADD COLUMN     "profileImage" TEXT NOT NULL DEFAULT '/images/default-avatar.webp';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "profileImage" TEXT NOT NULL DEFAULT '/images/default-avatar.webp';

-- AlterTable
ALTER TABLE "Writer" ADD COLUMN     "profileImage" TEXT NOT NULL DEFAULT '/images/default-avatar.webp';
