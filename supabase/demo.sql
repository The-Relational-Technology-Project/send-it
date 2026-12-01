-- Sample backers, so the board shows some life before real neighbors arrive.
-- Every row is marked demo = true, carries no contact details, and never triggers an email.
-- The public feed (api/feed.js) leaves them out of its counts, so the neighborhood commons only sees real ones.
-- To remove them all:  delete from backings where demo;
delete from backings where demo;
insert into backings (project_id, name, reach, demo, created_at)
select p.id,
  (array['Mei','Carlos','Aisha','Tom','Priya','Sam','Rosa','Kenji','Lena','Dev','Grace','Omar','Linh','Pat','Sofia','Wei','Marcus','Elena','Jun','Nora','Theo','Ana','Bao','Ruth'])[1 + ((n * 7 + length(p.id)) % 24)],
  'sample backer ' || n, true, now() - (n * interval '5 hours')
from (values ('surf', 9), ('ocean', 14), ('bread', 64), ('concert', 37), ('doctor', 41)) as want (id, n_total)
join projects p on p.id = want.id
cross join lateral generate_series(1, want.n_total) as n;
