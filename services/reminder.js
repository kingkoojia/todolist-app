import cron from 'node-cron';
import { getAll, runSQL, saveDB } from '../db.js';
import { sendReminderEmail } from './email.js';

export function startReminderScheduler() {
  cron.schedule('* * * * *', async () => {
    try {
      const tasks = await getAll(
        'SELECT t.*, u.email, u.username FROM tasks t JOIN users u ON t.user_id = u.id WHERE t.event_time IS NOT NULL AND t.remind_email_sent = 0'
      );

      const now = new Date();
      for (const task of tasks) {
        const eventTime = new Date(task.event_time);
        const remindMs = (task.remind_before || 1440) * 60 * 1000;
        const remindTime = new Date(eventTime.getTime() - remindMs);

        if (now >= remindTime && now <= eventTime) {
          const subject = `⏰ 提醒: ${task.content}`;
          const html = `<div style="font-family:sans-serif;max-width:500px">
            <h2>⏰ 日程提醒</h2><p><strong>${task.content}</strong></p>
            <p>时间: ${eventTime.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}</p>
            ${task.progress ? `<p>进展: ${task.progress}</p>` : ''}
            <hr><p style="color:#888;font-size:12px">来自 每日待办清单</p></div>`;

          const sent = await sendReminderEmail(task.email, subject, html);
          if (sent) {
            await runSQL('UPDATE tasks SET remind_email_sent = 1 WHERE id = $1', [task.id]);
            await saveDB();
            console.log(`✓ 已发送提醒邮件: ${task.content} -> ${task.email}`);
          }
        }
      }
    } catch (err) { console.error('提醒检查错误:', err.message); }
  });
  console.log('✓ 定时提醒服务已启动');
}
