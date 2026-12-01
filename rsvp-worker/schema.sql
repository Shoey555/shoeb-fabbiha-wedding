-- PRIVATE database; never copy these tables into public GitHub Pages files.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS rsvp_households (
  id TEXT PRIMARY KEY,
  side TEXT NOT NULL CHECK(side IN ('Groom','Bride')),
  attendance TEXT NOT NULL CHECK(attendance IN ('yes','no')),
  contact_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  phone_normalized TEXT NOT NULL,
  party_size INTEGER NOT NULL DEFAULT 0 CHECK(party_size BETWEEN 0 AND 15),
  requirements TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','rejected')),
  created_at TEXT NOT NULL,
  UNIQUE(side,phone_normalized),
  CHECK((attendance='yes' AND party_size>0) OR (attendance='no' AND party_size=0))
);
CREATE TABLE IF NOT EXISTS rsvp_guests (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES rsvp_households(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  guest_index INTEGER NOT NULL,
  UNIQUE(household_id,guest_index)
);
CREATE INDEX IF NOT EXISTS idx_rsvp_households_side_status ON rsvp_households(side,status);
CREATE INDEX IF NOT EXISTS idx_rsvp_guests_household ON rsvp_guests(household_id);
