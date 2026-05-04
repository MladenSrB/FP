-- CreateTable
CREATE TABLE "StoreAnalysis" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "url" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "riskLevel" TEXT NOT NULL,
    "totalReviews" INTEGER NOT NULL,
    "averageRating" REAL NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Review" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "time" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "images" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    CONSTRAINT "Review_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "StoreAnalysis" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
