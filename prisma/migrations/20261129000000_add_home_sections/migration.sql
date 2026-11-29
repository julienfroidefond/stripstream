-- AlterTable: persist the order and visibility of the home carousels per user.
-- Nullable so existing rows stay untouched; `normalizeHomeSections` expands
-- null/absent JSON to the full default order.
ALTER TABLE "preferences" ADD COLUMN "homeSections" JSONB;
