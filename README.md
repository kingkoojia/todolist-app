# 📋 每日待办清单

一个带语音输入、日历视图和邮件提醒的在线待办清单工具。

## 功能

- 📝 添加/编辑/删除任务
- 🎤 语音输入（支持 Chrome 手机和电脑）
- 📊 记录任务进展（可多次追加）
- 🎯 设置截止日期
- 🚨 紧急程度标识（普通/紧急/非常紧急）
- 📅 日程事件（固定时间的任务）
- 📆 日历视图
- 🔔 邮件提醒（定时检查，提前通知）
- 📲 手机日历订阅（ICS 格式）
- 🔑 用户账号 + 自动登录

## 本地运行

```bash
cd todolist-app
npm install
npm start
```

然后打开 http://localhost:3000

## 部署到 Render

1. 将代码推送到 GitHub/GitLab/Bitbucket
2. 在 Render Dashboard 中连接仓库
3. 设置环境变量：
   - `JWT_SECRET` — 随机字符串
   - `SMTP_HOST/PORT/USER/PASS/FROM` — 邮件配置（可选，用于提醒）
4. 部署

或使用 render.yaml Blueprint 一键部署。
