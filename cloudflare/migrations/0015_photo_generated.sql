-- A photo made by an image model is a normal product photo, and it says so.
-- The flag travels with the row into the built data, so a generated photo can always be told apart from a
-- photograph of the real pack: for a customer who asks, for a takedown request, and for us when a better
-- real photo turns up. 0 = a real photo (or none), 1 = made by a model.
ALTER TABLE products ADD COLUMN photo_generated INTEGER NOT NULL DEFAULT 0;
