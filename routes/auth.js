import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { getOne, runSQL, saveDB } from '../db.js';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'todolist-secret-key-change-in-production';

router.post('/register', async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) return res.status(400).json({ error: '请填写所有字段' });
  try {
    const existing = await getOne('SELECT id FROM users WHERE username = $1 OR email = $2', [username, email]);
    if (existing) return res.status(400).json({ error: '用户名或邮箱已被注册' });

    const hash = await bcrypt.hash(password, 10);
    const icalToken = uuidv4();
    const result = await runSQL('INSERT INTO users (username, email, password_hash, ical_token) VALUES ($1, $2, $3, $4)', [username, email, hash, icalToken]);

    const token = jwt.sign({ userId: result.lastInsertRowid }, JWT_SECRET, { expiresIn: '7d' });
    const rememberToken = uuidv4();
    await runSQL('UPDATE users SET remember_token = $1 WHERE id = $2', [rememberToken, result.lastInsertRowid]);
    await saveDB();

    res.json({ token, rememberToken, user: { id: result.lastInsertRowid, username, email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '注册失败' });
  }
});

router.post('/login', async (req, res) => {
  const { username, password, remember } = req.body;
  if (!username || !password) return res.status(400).json({ error: '请填写用户名和密码' });
  try {
    const user = await getOne('SELECT * FROM users WHERE username = $1 OR email = $2', [username, username]);
    if (!user) return res.status(400).json({ error: '用户不存在' });

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.status(400).json({ error: '密码错误' });

    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });
    let rememberToken = null;
    if (remember) {
      rememberToken = uuidv4();
      await runSQL('UPDATE users SET remember_token = $1 WHERE id = $2', [rememberToken, user.id]);
      await saveDB();
    }
    res.json({ token, rememberToken, user: { id: user.id, username: user.username, email: user.email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '登录失败' });
  }
});

router.post('/auto-login', async (req, res) => {
  const { rememberToken } = req.body;
  if (!rememberToken) return res.status(400).json({ error: '缺少 token' });
  try {
    const user = await getOne('SELECT * FROM users WHERE remember_token = $1', [rememberToken]);
    if (!user) return res.status(401).json({ error: '自动登录失败，请重新登录' });

    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
  } catch {
    res.status(500).json({ error: '自动登录失败' });
  }
});

router.get('/ical-token', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: '未登录' });
  try {
    const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
    const user = await getOne('SELECT ical_token FROM users WHERE id = $1', [decoded.userId]);
    if (!user) return res.status(404).json({ error: '用户不存在' });
    res.json({ icalToken: user.ical_token });
  } catch {
    res.status(401).json({ error: '登录已过期' });
  }
});

export function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: '未登录' });
  try {
    req.userId = jwt.verify(authHeader.split(' ')[1], JWT_SECRET).userId;
    next();
  } catch {
    res.status(401).json({ error: '登录已过期' });
  }
}

export default router;
