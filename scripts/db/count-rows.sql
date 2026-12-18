-- Run on BOTH databases and compare the numbers.
SELECT 'users' t, COUNT(*) FROM users UNION ALL
SELECT 'categories', COUNT(*) FROM categories UNION ALL
SELECT 'communities', COUNT(*) FROM communities UNION ALL
SELECT 'threads', COUNT(*) FROM threads UNION ALL
SELECT 'user_communities', COUNT(*) FROM user_communities UNION ALL
SELECT 'comments', COUNT(*) FROM comments UNION ALL
SELECT 'user_thread_actions', COUNT(*) FROM user_thread_actions UNION ALL
SELECT 'user_comment_actions', COUNT(*) FROM user_comment_actions UNION ALL
SELECT 'knex_migrations', COUNT(*) FROM knex_migrations;
