-- Run against a disposable Supabase project with two authenticated test users.
-- These checks intentionally fail closed if the fixture variables are missing.

begin;

-- Browser roles must not write authoritative tables directly.
set local role authenticated;
select plan(8);
select ok(not has_table_privilege('authenticated', 'public.matches', 'INSERT'), 'authenticated cannot insert matches');
select ok(not has_table_privilege('authenticated', 'public.matches', 'UPDATE'), 'authenticated cannot update matches');
select ok(not has_table_privilege('authenticated', 'public.match_moves', 'INSERT'), 'authenticated cannot insert moves');
select ok(not has_table_privilege('authenticated', 'public.match_results', 'UPDATE'), 'authenticated cannot update results');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'UPDATE'), 'authenticated cannot update profiles');
select ok(has_function_privilege('authenticated', 'public.join_matchmaking(text,smallint,uuid)', 'EXECUTE'), 'queue RPC is exposed');
select ok(has_function_privilege('authenticated', 'public.submit_guess(uuid,uuid,integer,integer,text)', 'EXECUTE'), 'move RPC is exposed');
select ok(not has_function_privilege('authenticated', 'public.finalize_match(uuid)', 'EXECUTE'), 'finalization is not exposed');
select * from finish();

rollback;

-- Full adversarial scenarios require Supabase Auth fixtures and two sessions:
-- 1. Two concurrent join_matchmaking calls for each player create one match.
-- 2. Two concurrent submit_guess calls for one turn produce one move and one turn advance.
-- 3. A forged p_expected_round/p_expected_row or opponent auth.uid() is rejected.
-- 4. Replaying p_action_id returns the original committed state without a second move.
-- 5. A deadline expires through expire_due_matches, never browser time.
-- 6. Disconnect enters grace, reconnect clears grace, and only an expired grace finalizes abandonment.
-- 7. Repeated finalization creates exactly two match_results rows and one Elo update.
-- 8. Direct history/result/turn/winner/Elo writes remain denied under RLS.
-- 9. Friend challenges require a normalized accepted friend link and recipient authorization.
