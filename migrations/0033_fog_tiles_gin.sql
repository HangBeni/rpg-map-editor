CREATE INDEX IF NOT EXISTS "map_fog_group_tiles_gin" ON "map_fog_group" USING gin ("tiles");
