import { Router } from 'express';
import ical from 'ical-generator';
import { getOne, getAll } from '../db.js';

const router = Router();

router.get('/ical/:token', async (req, res) => {
  try {
    const user = await getOne('SELECT id, username FROM users WHERE ical_token = $1', [req.params.token]);
    if (!user) return res.status(404).json({ error: '无效的订阅链接' });

    const tasks = await getAll(
      'SELECT * FROM tasks WHERE user_id = $1 AND (deadline IS NOT NULL OR event_time IS NOT NULL) ORDER BY COALESCE(event_time, deadline) ASC',
      [user.id]
    );

    const cal = ical({ name: `${user.username} 的待办日程`, timezone: 'Asia/Shanghai', prodId: '//todolist-app//ical//EN' });

    for (const task of tasks) {
      const event = cal.createEvent({ uid: `task-${task.id}@todolist`, summary: task.content, description: task.progress ? `进展: ${task.progress}` : '' });
      if (task.event_time) { const start = new Date(task.event_time); event.start(start); event.end(new Date(start.getTime() + 3600000)); }
      else if (task.deadline) { event.start(new Date(task.deadline)); event.allDay(true); }
      if (task.remind_before && task.event_time) event.createAlarm({ trigger: task.remind_before * 60 });
    }

    res.set({ 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="calendar.ics"' });
    res.send(cal.toString());
  } catch (err) { console.error(err); res.status(500).json({ error: '生成日历失败' }); }
});

export default router;
