import { Router } from 'express';
import { getOne, getAll, runSQL, saveDB } from '../db.js';
import { authMiddleware } from './auth.js';

const router = Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    let sql = 'SELECT * FROM tasks WHERE user_id = $1';
    const params = [req.userId];
    const { status, date } = req.query;
    if (status) { sql += ' AND status = $2'; params.push(status); }
    if (date) { sql += ' AND (deadline = $3 OR date(event_time) = $4)'; params.push(date, date); }
    sql += ' ORDER BY CASE urgency WHEN \'very_urgent\' THEN 0 WHEN \'urgent\' THEN 1 ELSE 2 END, deadline ASC, created_at DESC';
    const tasks = await getAll(sql, params);
    res.json(tasks);
  } catch (err) { console.error(err); res.status(500).json({ error: '获取任务失败' }); }
});

router.post('/', async (req, res) => {
  try {
    const { content, deadline, urgency, event_time, remind_before } = req.body;
    if (!content) return res.status(400).json({ error: '请输入任务内容' });
    const result = await runSQL(
      'INSERT INTO tasks (user_id, content, deadline, urgency, event_time, remind_before) VALUES ($1, $2, $3, $4, $5, $6)',
      [req.userId, content, deadline || null, urgency || 'normal', event_time || null, remind_before || 1440]
    );
    await saveDB();
    const task = await getOne('SELECT * FROM tasks WHERE id = $1', [result.lastInsertRowid]);
    res.json(task);
  } catch (err) { console.error(err); res.status(500).json({ error: '创建任务失败' }); }
});

router.put('/:id', async (req, res) => {
  try {
    const task = await getOne('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [req.params.id, req.userId]);
    if (!task) return res.status(404).json({ error: '任务不存在' });
    const { content, status, progress, deadline, urgency, event_time, remind_before } = req.body;
    await runSQL(`UPDATE tasks SET content = COALESCE($1, content), status = COALESCE($2, status),
      progress = COALESCE($3, progress), deadline = COALESCE($4, deadline),
      urgency = COALESCE($5, urgency), event_time = COALESCE($6, event_time),
      remind_before = COALESCE($7, remind_before), updated_at = CURRENT_TIMESTAMP
      WHERE id = $8 AND user_id = $9`,
      [content ?? null, status ?? null, progress !== undefined ? progress : null,
       deadline !== undefined ? deadline : null, urgency ?? null,
       event_time !== undefined ? event_time : null, remind_before ?? null,
       req.params.id, req.userId]);
    await saveDB();
    const updated = await getOne('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
    res.json(updated);
  } catch (err) { console.error(err); res.status(500).json({ error: '更新任务失败' }); }
});

router.delete('/:id', async (req, res) => {
  try {
    const result = await runSQL('DELETE FROM tasks WHERE id = $1 AND user_id = $2', [req.params.id, req.userId]);
    if (result.changes === 0) return res.status(404).json({ error: '任务不存在' });
    await saveDB();
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: '删除任务失败' }); }
});

router.post('/:id/progress', async (req, res) => {
  try {
    const task = await getOne('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [req.params.id, req.userId]);
    if (!task) return res.status(404).json({ error: '任务不存在' });
    const { content } = req.body;
    if (!content) return res.status(400).json({ error: '请输入进展内容' });
    await runSQL('INSERT INTO progress_logs (task_id, content) VALUES ($1, $2)', [req.params.id, content]);
    await saveDB();
    const logs = await getAll('SELECT * FROM progress_logs WHERE task_id = $1 ORDER BY created_at DESC', [req.params.id]);
    res.json(logs);
  } catch (err) { console.error(err); res.status(500).json({ error: '添加进展失败' }); }
});

router.get('/:id/progress', async (req, res) => {
  try {
    const logs = await getAll('SELECT * FROM progress_logs WHERE task_id = $1 ORDER BY created_at DESC', [req.params.id]);
    res.json(logs);
  } catch (err) { console.error(err); res.status(500).json({ error: '获取进展失败' }); }
});

export default router;
