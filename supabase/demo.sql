-- Sample backers, so the board shows some life before real neighbors arrive.
-- Every row is marked demo = true, carries no contact details, and never triggers an email.
-- The public feed (api/feed.js) leaves them out of its counts, so the neighborhood commons only sees real ones.
-- To remove them all:  delete from backings where demo;
delete from backings where demo;

-- A demo project. share = false keeps it out of the neighborhood commons until it is a real one.
insert into projects (id, slug, title, blurb, detail, by_name, reach, email, unit, goal, until, icon, color, ways, hints, share, status, opened_at)
values ('books', 'second-century-book-club', 'Second Century Book Club',
  'A book club for the classics. Every book is at least 100 years old.',
  'One classic a month, each at least a hundred years old, read together in a neighbor''s living room or a cafe. Ten readers makes a circle worth keeping. Backing means you would come to the first one.',
  'Josh', 'josh@relationaltechproject.org', 'josh@relationaltechproject.org', 'readers', 10, '2027-01-31', 'book', 'lilac',
  '{gear,help}', '{"gear": "A living room or a cafe table.", "help": "Pick a book and lead a night."}'::jsonb, false, 'open', now())
on conflict (id) do nothing;

insert into backings (project_id, name, reach, demo, created_at)
select p.id,
  (array['Mei','Carlos','Aisha','Tom','Priya','Sam','Rosa','Kenji','Lena','Dev','Grace','Omar','Linh','Pat','Sofia','Wei','Marcus','Elena','Jun','Nora','Theo','Ana','Bao','Ruth'])[1 + ((n * 7 + length(p.id)) % 24)],
  'sample backer ' || n, true, now() - (n * interval '5 hours')
from (values ('surf', 4), ('ocean', 17), ('bread', 64), ('books', 6), ('concert', 37), ('doctor', 41)) as want (id, n_total)
join projects p on p.id = want.id
cross join lateral generate_series(1, want.n_total) as n;
