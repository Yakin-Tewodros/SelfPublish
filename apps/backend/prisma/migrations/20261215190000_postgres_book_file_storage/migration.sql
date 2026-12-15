CREATE TABLE "BookFile" (
    "key" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "contents" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookFile_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "BookFile_bookId_idx" ON "BookFile"("bookId");

ALTER TABLE "BookFile"
ADD CONSTRAINT "BookFile_bookId_fkey"
FOREIGN KEY ("bookId") REFERENCES "Book"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
