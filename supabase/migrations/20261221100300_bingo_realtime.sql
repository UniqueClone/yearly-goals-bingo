-- Live updates: clients subscribe to activity events (RLS applies).
alter publication supabase_realtime add table bingo.activity_events;
