CREATE TABLE "StudioRole" ("key" TEXT PRIMARY KEY, "label" TEXT NOT NULL UNIQUE);
CREATE TABLE "AccessRequest" ("subject" TEXT PRIMARY KEY, "email" TEXT NOT NULL, "name" TEXT NOT NULL, "rejected" BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE "_StudioRoleToUser" (
  "A" TEXT NOT NULL REFERENCES "StudioRole"("key") ON DELETE CASCADE ON UPDATE CASCADE,
  "B" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "_StudioRoleToUser_AB_pkey" PRIMARY KEY ("A","B")
);
CREATE INDEX "_StudioRoleToUser_B_index" ON "_StudioRoleToUser" ("B");
INSERT INTO "StudioRole" VALUES ('editor','Editor'),('videographer','Videographer'),('photographer','Photographer'),('developer','Developer'),('community-manager','Community manager'),('hr','HR'),('accountant','Accountant');
