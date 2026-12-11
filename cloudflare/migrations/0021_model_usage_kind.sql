-- The counter was one row per model per day for every kind of call, so a morning of chat spent the
-- afternoon's hearing allowance: the voice request found all three models either marked down or out of
-- calls and answered 502 «مقدرتش أسمع التسجيل» - an audio failure that had nothing to do with audio.
--
-- Now the count is per kind (order, answer, voice, stt, tts), so one kind can never eat another's.
-- The number in this table is not a quota model: the provider's own 429 is what says a quota is spent.
-- This is a runaway guard and a report.
CREATE TABLE IF NOT EXISTS model_usage_kind (
  day            TEXT NOT NULL,
  model          TEXT NOT NULL,
  kind           TEXT NOT NULL DEFAULT 'all',
  calls          INTEGER NOT NULL DEFAULT 0,
  prompt_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens  INTEGER NOT NULL DEFAULT 0,
  total_tokens   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, model, kind)
);

INSERT INTO model_usage_kind (day, model, kind, calls, prompt_tokens, output_tokens, total_tokens)
  SELECT day, model, 'all', calls, prompt_tokens, output_tokens, total_tokens FROM model_usage;

DROP TABLE model_usage;

ALTER TABLE model_usage_kind RENAME TO model_usage;

-- The old row was a fixed ceiling of twenty calls a day that we invented; the quota is the provider's to
-- set and it answers 429 when it is spent. Keep the key as a runaway guard, well above any real day.
UPDATE settings
   SET value = '1000',
       note = 'حارس ضد الانفلات، مش حد الحصة: الحصة الحقيقية هي اللي المزوّد بيرفضها بـ429'
 WHERE key = 'model_daily_limit_order';
