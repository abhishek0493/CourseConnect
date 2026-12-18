const db = require('../db');

const findByEmail = async (email) => {
  // MySQL compared emails case-insensitively; Postgres doesn't, so match on LOWER().
  return db('users').whereRaw('LOWER(email) = LOWER(?)', [email]).first();
};

const findByUuid = async (uuid) => {
  return db('users')
    .select('name', 'id', 'uuid', 'type', 'email')
    .where({ uuid })
    .first();
};

const findById = async (id) => {
  return db('users').where({ id }).first();
};

const create = async (data) => {
  const [row] = await db('users').insert(data).returning('id');
  return row.id;
};

const getUuidById = async (id) => {
  const row = await db('users').where({ id }).select('uuid').first();
  return row ? row.uuid : null;
};

const getStats = async (userId) => {
  return db('users as u')
    .select(
      'u.name',
      db.raw(
        `(SELECT COUNT(*) FROM user_communities as uc WHERE uc.status = 1 AND uc.is_author != 1 AND uc.user_id = ?) as total_communities_joined`,
        [userId]
      ),
      db.raw(
        `(SELECT COUNT(*) FROM communities as c WHERE c.created_by = ?) as total_communities_created`,
        [userId]
      ),
      db.raw(
        `(SELECT COUNT(*) FROM threads as c WHERE c.user_id = ?) as total_threads_created`,
        [userId]
      ),
      db.raw(
        `(SELECT COUNT(*) FROM comments as cmt WHERE cmt.user_id = ? AND parent_comment_id = 0) as total_comments`,
        [userId]
      ),
      db.raw(
        `(SELECT COUNT(*) FROM comments as cmt WHERE cmt.user_id = ? AND parent_comment_id != 0) as total_replies`,
        [userId]
      ),
      db.raw(
        `(SELECT COUNT(*) FROM user_communities as ucr WHERE ucr.community_id IN (SELECT c.id FROM communities as c WHERE c.created_by = ? AND c.access_type != 1) AND ucr.is_author != 1 AND ucr.status = 0) as total_requests`,
        [userId]
      ),
      db.raw(
        `(SELECT COUNT(*) FROM user_thread_actions as uta WHERE uta.thread_id IN (SELECT t.id FROM threads as t WHERE t.user_id = ?) AND uta.is_upvoted = 1 AND uta.user_id != ?) as total_upvotes`,
        [userId, userId]
      ),
      db.raw(
        `(SELECT COUNT(*) FROM user_thread_actions as uta WHERE uta.thread_id IN (SELECT t.id FROM threads as t WHERE t.user_id = ?) AND uta.is_downvoted = 1 AND uta.user_id != ?) as total_downvotes`,
        [userId, userId]
      ),
      db.raw(
        `(SELECT COUNT(*) FROM user_thread_actions as uta WHERE uta.user_id = ? AND uta.is_saved = 1) as total_saved`,
        [userId]
      )
    )
    .where({ id: userId });
};

module.exports = {
  findByEmail,
  findByUuid,
  findById,
  create,
  getUuidById,
  getStats,
};
