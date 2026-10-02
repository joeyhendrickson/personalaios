-- Persist the painted vision-board image next to the user's vision statement.

ALTER TABLE user_vision
  ADD COLUMN IF NOT EXISTS vision_image_url TEXT;

ALTER TABLE user_vision
  ADD COLUMN IF NOT EXISTS vision_image_source TEXT;

ALTER TABLE user_vision
  ADD COLUMN IF NOT EXISTS vision_image_prompt TEXT;
