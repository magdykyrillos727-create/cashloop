-- What each model costs in tokens, next to how many times it was called: the price of a thousand orders is a
-- measurement, not a guess.
ALTER TABLE model_usage ADD COLUMN prompt_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE model_usage ADD COLUMN output_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE model_usage ADD COLUMN total_tokens INTEGER NOT NULL DEFAULT 0;
