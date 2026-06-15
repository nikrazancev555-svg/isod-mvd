// =====================================================
// ИСОД МВД РОССИИ - ПОЛНЫЙ СЕРВЕР
// УМВД России по г. Провинция, Ленинградская область
// Версия: 3.0.0 ULTIMATE
// =====================================================

require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const fileUpload = require('express-fileupload');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const moment = require('moment');
const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const { body, validationResult } = require('express-validator');
require('express-async-errors');

// =====================================================
// НАСТРОЙКА ЛОГГЕРА
// =====================================================

const logDir = process.env.LOG_DIR || './logs';
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: winston.format.combine(
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        winston.format.errors({ stack: true }),
        winston.format.json()
    ),
    transports: [
        new DailyRotateFile({ filename: `${logDir}/error-%DATE%.log`, datePattern: 'YYYY-MM-DD', level: 'error', maxFiles: '30d', maxSize: '20m' }),
        new DailyRotateFile({ filename: `${logDir}/combined-%DATE%.log`, datePattern: 'YYYY-MM-DD', maxFiles: '30d', maxSize: '20m' }),
        new winston.transports.Console({ format: winston.format.combine(winston.format.colorize(), winston.format.simple()) })
    ]
});

// =====================================================
// БАЗА ДАННЫХ
// =====================================================

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'isod_mvd_ultimate',
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000
});

pool.on('error', (err) => logger.error('Database error:', err));

// =====================================================
// КЭШ
// =====================================================

class Cache {
    constructor(ttl = 300000) {
        this.cache = new Map();
        this.ttl = ttl;
        setInterval(() => this.cleanup(), 60000);
    }
    get(key) { const item = this.cache.get(key); if (!item) return null; if (Date.now() - item.timestamp > this.ttl) { this.cache.delete(key); return null; } return item.data; }
    set(key, data) { this.cache.set(key, { data, timestamp: Date.now() }); }
    delete(key) { this.cache.delete(key); }
    clear() { this.cache.clear(); }
    cleanup() { const now = Date.now(); for (const [key, item] of this.cache.entries()) { if (now - item.timestamp > this.ttl) this.cache.delete(key); } }
}
const cache = new Cache();

// =====================================================
// ИНИЦИАЛИЗАЦИЯ EXPRESS
// =====================================================

const app = express();
const server = http.createServer(app);
const io = socketIo(server, { cors: { origin: '*', methods: ['GET', 'POST'] }, pingTimeout: 60000, pingInterval: 25000 });

// =====================================================
// MIDDLEWARE
// =====================================================

app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false, crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: '*', credentials: true }));
app.use(compression({ level: 6 }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(fileUpload({ limits: { fileSize: 10485760 }, useTempFiles: true, tempFileDir: '/tmp/', abortOnLimit: true }));
app.use(express.static('public', { maxAge: '1d' }));
app.use('/uploads', express.static('uploads', { maxAge: '7d' }));

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 200, message: { error: 'Слишком много запросов' } });
app.use('/api/', limiter);

app.use((req, res, next) => { const start = Date.now(); res.on('finish', () => { if (req.url !== '/api/health') logger.info(`${req.method} ${req.url} ${res.statusCode} - ${Date.now() - start}ms`); }); next(); });

// =====================================================
// АУТЕНТИФИКАЦИЯ
// =====================================================

const authenticate = async (req, res, next) => {
    const token = req.headers['authorization']?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Требуется авторизация' });
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await pool.query('SELECT id, login, full_name, role, rank_id, position_id, department_id, is_active FROM users WHERE id = $1', [decoded.id]);
        if (user.rows.length === 0) return res.status(401).json({ error: 'Пользователь не найден' });
        if (!user.rows[0].is_active) return res.status(401).json({ error: 'Учетная запись заблокирована' });
        req.user = user.rows[0];
        next();
    } catch (err) { return res.status(401).json({ error: err.name === 'TokenExpiredError' ? 'Сессия истекла' : 'Недействительный токен' }); }
};

const checkRole = (roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Недостаточно прав' });
    next();
};

// =====================================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// =====================================================

function generateKUSPNumber() { const d = new Date(); return `КУСП-${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}-${Math.floor(Math.random()*10000).toString().padStart(4,'0')}`; }
function generatePassportNumber() { return `${Math.floor(Math.random()*9000+1000)} ${Math.floor(Math.random()*900000+100000)}`; }
function generateLicenseNumber() { const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789'; let r=''; for(let i=0;i<8;i++) r+=chars[Math.floor(Math.random()*chars.length)]; return `ЛИЦ-${r}`; }

const onlineUsers = new Map();

async function sendNotification(userId, title, message, type = 'info', data = null) {
    try {
        const result = await pool.query(`INSERT INTO notifications (user_id, title, message, type, data) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [userId, title, message, type, data ? JSON.stringify(data) : null]);
        const socketId = onlineUsers.get(userId);
        if (socketId) io.to(socketId).emit('notification', { id: result.rows[0].id, title, message, type, data, created_at: new Date() });
        return result.rows[0].id;
    } catch(err) { return null; }
}

// =====================================================
// API: АВТОРИЗАЦИЯ
// =====================================================

app.post('/api/auth/login', async (req, res) => {
    const { login, password } = req.body;
    try {
        const result = await pool.query(`SELECT u.*, r.name as rank_name, p.name as position_name, d.name as department_name FROM users u LEFT JOIN ranks r ON u.rank_id = r.id LEFT JOIN positions p ON u.position_id = p.id LEFT JOIN departments d ON u.department_id = d.id WHERE u.login = $1`, [login]);
        if (result.rows.length === 0) return res.status(401).json({ error: 'Неверный логин или пароль' });
        const user = result.rows[0];
        if (user.is_locked && user.locked_until && new Date(user.locked_until) > new Date()) return res.status(401).json({ error: 'Учетная запись заблокирована' });
        const valid = await bcrypt.compare(password, user.password_hash);
        if (!valid) {
            const attempts = (user.login_attempts || 0) + 1;
            if (attempts >= 5) await pool.query('UPDATE users SET login_attempts = $1, is_locked = true, locked_until = NOW() + INTERVAL \'15 minutes\' WHERE id = $2', [attempts, user.id]);
            else await pool.query('UPDATE users SET login_attempts = $1 WHERE id = $2', [attempts, user.id]);
            return res.status(401).json({ error: 'Неверный логин или пароль' });
        }
        await pool.query('UPDATE users SET login_attempts = 0, is_locked = false, locked_until = NULL, last_login = NOW() WHERE id = $1', [user.id]);
        const accessToken = jwt.sign({ id: user.id, login: user.login, role: user.role, full_name: user.full_name }, process.env.JWT_SECRET, { expiresIn: '24h' });
        const refreshToken = jwt.sign({ id: user.id }, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });
        await pool.query(`INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1,$2,NOW() + INTERVAL '7 days') ON CONFLICT (user_id) DO UPDATE SET token = EXCLUDED.token`, [user.id, refreshToken]);
        res.json({ access_token: accessToken, refresh_token: refreshToken, user: { id: user.id, login: user.login, full_name: user.full_name, role: user.role, rank: user.rank_name, position: user.position_name, department: user.department_name } });
    } catch(err) { res.status(500).json({ error: 'Ошибка сервера' }); }
});

app.post('/api/auth/refresh', async (req, res) => {
    const { refresh_token } = req.body;
    try {
        const tokenData = await pool.query('SELECT user_id FROM refresh_tokens WHERE token = $1 AND expires_at > NOW()', [refresh_token]);
        if (tokenData.rows.length === 0) return res.status(401).json({ error: 'Invalid refresh token' });
        const userData = await pool.query('SELECT id, login, role, full_name FROM users WHERE id = $1', [tokenData.rows[0].user_id]);
        const newToken = jwt.sign({ id: userData.rows[0].id, login: userData.rows[0].login, role: userData.rows[0].role, full_name: userData.rows[0].full_name }, process.env.JWT_SECRET, { expiresIn: '24h' });
        res.json({ access_token: newToken });
    } catch(err) { res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/auth/logout', authenticate, async (req, res) => {
    await pool.query('DELETE FROM refresh_tokens WHERE user_id = $1', [req.user.id]);
    res.json({ message: 'Logged out' });
});

app.get('/api/auth/me', authenticate, async (req, res) => {
    const result = await pool.query(`SELECT u.*, r.name as rank_name, p.name as position_name, d.name as department_name FROM users u LEFT JOIN ranks r ON u.rank_id = r.id LEFT JOIN positions p ON u.position_id = p.id LEFT JOIN departments d ON u.department_id = d.id WHERE u.id = $1`, [req.user.id]);
    res.json(result.rows[0]);
});

// =====================================================
// API: ИБД-Ф (ГРАЖДАНЕ)
// =====================================================

app.get('/api/citizens', authenticate, async (req, res) => {
    const { page = 1, limit = 50, search, sort = 'created_at', order = 'DESC' } = req.query;
    const offset = (page - 1) * limit;
    let query = `SELECT c.*, (SELECT COUNT(*) FROM vehicles WHERE owner_id = c.id) as vehicles_count, (SELECT COUNT(*) FROM weapons WHERE owner_id = c.id) as weapons_count, EXISTS(SELECT 1 FROM wanted_persons WHERE citizen_id = c.id AND status = 'активен') as is_wanted FROM citizens c WHERE c.deleted_at IS NULL`;
    const params = [];
    if (search && search.length >= 2) { query += ` AND (c.full_name ILIKE $${params.length+1} OR c.nickname ILIKE $${params.length+1} OR c.passport_number_full ILIKE $${params.length+1})`; params.push(`%${search}%`); }
    query += ` ORDER BY c.${sort} ${order} LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);
    const result = await pool.query(query, params);
    const count = await pool.query('SELECT COUNT(*) FROM citizens WHERE deleted_at IS NULL');
    res.json({ data: result.rows, pagination: { page: parseInt(page), limit: parseInt(limit), total: parseInt(count.rows[0].count), pages: Math.ceil(count.rows[0].count / limit) } });
});

app.get('/api/citizens/:id', authenticate, async (req, res) => {
    const result = await pool.query(`SELECT c.*, u.full_name as created_by_name FROM citizens c LEFT JOIN users u ON c.created_by = u.id WHERE c.id = $1 AND c.deleted_at IS NULL`, [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Гражданин не найден' });
    const vehicles = await pool.query('SELECT * FROM vehicles WHERE owner_id = $1', [req.params.id]);
    const weapons = await pool.query('SELECT * FROM weapons WHERE owner_id = $1', [req.params.id]);
    const wanted = await pool.query('SELECT * FROM wanted_persons WHERE citizen_id = $1 AND status = \'активен\'', [req.params.id]);
    res.json({ ...result.rows[0], vehicles: vehicles.rows, weapons: weapons.rows, wanted: wanted.rows });
});

app.post('/api/citizens', authenticate, async (req, res) => {
    const { nickname, full_name, birth_date, address, phone } = req.body;
    if (!nickname || !full_name || !birth_date) return res.status(400).json({ error: 'Никнейм, ФИО и дата рождения обязательны' });
    const existing = await pool.query('SELECT id FROM citizens WHERE nickname = $1', [nickname]);
    if (existing.rows.length > 0) return res.status(409).json({ error: 'Гражданин с таким никнеймом уже существует' });
    const passport = generatePassportNumber();
    const result = await pool.query(`INSERT INTO citizens (nickname, full_name, birth_date, passport_number_full, address_registration, phone, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [nickname, full_name, birth_date, passport, address, phone, req.user.id]);
    await sendNotification(req.user.id, 'Гражданин добавлен', `${full_name} добавлен в базу`, 'success');
    res.status(201).json(result.rows[0]);
});

app.put('/api/citizens/:id', authenticate, async (req, res) => {
    const { address_registration, address_actual, phone } = req.body;
    const result = await pool.query(`UPDATE citizens SET address_registration = COALESCE($1, address_registration), address_actual = COALESCE($2, address_actual), phone = COALESCE($3, phone), updated_at = NOW() WHERE id = $4 RETURNING *`, [address_registration, address_actual, phone, req.params.id]);
    res.json(result.rows[0]);
});

app.delete('/api/citizens/:id', authenticate, checkRole(['Начальник УМВД']), async (req, res) => {
    await pool.query('UPDATE citizens SET deleted_at = NOW() WHERE id = $1', [req.params.id]);
    res.json({ message: 'Гражданин удален' });
});

// =====================================================
// API: РАСШИРЕННЫЙ ПОИСК
// =====================================================

app.get('/api/search', authenticate, async (req, res) => {
    const { q, type } = req.query;
    if (!q || q.length < 2) return res.json({ results: [] });
    const searchTerm = `%${q}%`;
    const results = { citizens: [], vehicles: [], incidents: [], weapons: [], wanted: [] };
    if (!type || type === 'citizens') {
        const r = await pool.query(`SELECT id, nickname, full_name, passport_number_full as passport, phone, 'citizen' as entity_type FROM citizens WHERE (full_name ILIKE $1 OR nickname ILIKE $1 OR passport_number_full ILIKE $1 OR phone ILIKE $1) AND deleted_at IS NULL LIMIT 30`, [searchTerm]);
        results.citizens = r.rows;
    }
    if (!type || type === 'vehicles') {
        const r = await pool.query(`SELECT v.id, v.plate_number, v.brand, v.model, v.color, v.is_stolen, c.full_name as owner_name, 'vehicle' as entity_type FROM vehicles v LEFT JOIN citizens c ON v.owner_id = c.id WHERE v.plate_number ILIKE $1 OR v.brand ILIKE $1 OR v.model ILIKE $1 LIMIT 30`, [searchTerm]);
        results.vehicles = r.rows;
    }
    if (!type || type === 'incidents') {
        const r = await pool.query(`SELECT i.id, i.kusp_number, i.incident_type, i.address, i.status, i.priority, 'incident' as entity_type FROM incidents i WHERE i.kusp_number ILIKE $1 OR i.address ILIKE $1 OR i.description ILIKE $1 AND i.is_deleted = false LIMIT 30`, [searchTerm]);
        results.incidents = r.rows;
    }
    if (!type || type === 'weapons') {
        const r = await pool.query(`SELECT w.id, w.serial_number, w.weapon_type, w.model, c.full_name as owner_name, 'weapon' as entity_type FROM weapons w LEFT JOIN citizens c ON w.owner_id = c.id WHERE w.serial_number ILIKE $1 OR w.model ILIKE $1 LIMIT 30`, [searchTerm]);
        results.weapons = r.rows;
    }
    if (!type || type === 'wanted') {
        const r = await pool.query(`SELECT w.id, w.wanted_number, w.full_name, w.crime_article, w.category, 'wanted' as entity_type FROM wanted_persons w WHERE w.full_name ILIKE $1 AND w.status = 'активен' LIMIT 30`, [searchTerm]);
        results.wanted = r.rows;
    }
    res.json(results);
});

// =====================================================
// API: СЛЕДОПЫТ-М (РОЗЫСК)
// =====================================================

app.get('/api/wanted', authenticate, async (req, res) => {
    const cached = cache.get('wanted_list');
    if (cached) return res.json(cached);
    const result = await pool.query(`SELECT w.*, c.nickname, c.birth_date, c.passport_number_full as passport, u.full_name as closed_by_name FROM wanted_persons w LEFT JOIN citizens c ON w.citizen_id = c.id LEFT JOIN users u ON w.closed_by = u.id WHERE w.status = 'активен' ORDER BY CASE w.priority WHEN 'особой важности' THEN 1 WHEN 'высший' THEN 2 WHEN 'средний' THEN 3 ELSE 4 END, w.created_at DESC`);
    cache.set('wanted_list', result.rows);
    res.json(result.rows);
});

app.post('/api/wanted', authenticate, async (req, res) => {
    const { citizen_id, full_name, crime_article, reason, category, priority, is_armed, is_dangerous, reward_amount } = req.body;
    if (!full_name || !crime_article || !reason) return res.status(400).json({ error: 'ФИО, статья и причина обязательны' });
    let targetName = full_name;
    if (citizen_id) {
        const citizen = await pool.query('SELECT full_name FROM citizens WHERE id = $1', [citizen_id]);
        if (citizen.rows[0]) targetName = citizen.rows[0].full_name;
    }
    const wantedNumber = `Р-${moment().format('YYYYMMDD')}-${Math.floor(Math.random()*9999)}`;
    const result = await pool.query(`INSERT INTO wanted_persons (wanted_number, citizen_id, full_name, crime_article, reason, category, priority, is_armed, is_dangerous, reward_amount, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`, [wantedNumber, citizen_id || null, targetName, crime_article, reason, category || 'местный', priority || 'средний', is_armed || false, is_dangerous || false, reward_amount || null, req.user.id]);
    cache.delete('wanted_list');
    io.emit('new_wanted', result.rows[0]);
    res.status(201).json(result.rows[0]);
});

app.put('/api/wanted/:id/close', authenticate, async (req, res) => {
    const { resolution } = req.body;
    const result = await pool.query(`UPDATE wanted_persons SET status = 'задержан', closed_at = NOW(), closed_by = $1, resolution = $2 WHERE id = $3 RETURNING *`, [req.user.id, resolution, req.params.id]);
    cache.delete('wanted_list');
    io.emit('wanted_closed', result.rows[0]);
    res.json(result.rows[0]);
});

// =====================================================
// API: ГИБДД-М (АВТОМОБИЛИ)
// =====================================================

app.get('/api/vehicles', authenticate, async (req, res) => {
    const { plate, owner_id, stolen } = req.query;
    let query = `SELECT v.*, c.full_name as owner_name FROM vehicles v LEFT JOIN citizens c ON v.owner_id = c.id WHERE 1=1`;
    const params = [];
    if (plate) { params.push(`%${plate}%`); query += ` AND v.plate_number ILIKE $${params.length}`; }
    if (owner_id) { params.push(owner_id); query += ` AND v.owner_id = $${params.length}`; }
    if (stolen === 'true') query += ` AND v.is_stolen = true`;
    query += ` ORDER BY v.created_at DESC LIMIT 100`;
    const result = await pool.query(query, params);
    res.json(result.rows);
});

app.post('/api/vehicles', authenticate, async (req, res) => {
    const { plate_number, brand, model, color, year, vin, owner_id } = req.body;
    if (!plate_number || !brand || !model || !color) return res.status(400).json({ error: 'Госномер, марка, модель и цвет обязательны' });
    const existing = await pool.query('SELECT id FROM vehicles WHERE plate_number = $1', [plate_number.toUpperCase()]);
    if (existing.rows.length > 0) return res.status(409).json({ error: 'Автомобиль уже зарегистрирован' });
    const result = await pool.query(`INSERT INTO vehicles (plate_number, brand, model, color, year, vin, owner_id) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [plate_number.toUpperCase(), brand, model, color, year || null, vin || null, owner_id || null]);
    res.status(201).json(result.rows[0]);
});

app.post('/api/vehicles/:id/stolen', authenticate, async (req, res) => {
    const result = await pool.query(`UPDATE vehicles SET is_stolen = TRUE, stolen_reported_at = NOW() WHERE id = $1 RETURNING *`, [req.params.id]);
    io.emit('vehicle_stolen', result.rows[0]);
    res.json(result.rows[0]);
});

// =====================================================
// API: СЦУО (ОРУЖИЕ)
// =====================================================

app.get('/api/weapons', authenticate, async (req, res) => {
    const { serial, owner_id } = req.query;
    let query = `SELECT w.*, c.full_name as owner_name FROM weapons w LEFT JOIN citizens c ON w.owner_id = c.id WHERE 1=1`;
    const params = [];
    if (serial) { params.push(`%${serial}%`); query += ` AND w.serial_number ILIKE $${params.length}`; }
    if (owner_id) { params.push(owner_id); query += ` AND w.owner_id = $${params.length}`; }
    query += ` ORDER BY w.created_at DESC LIMIT 100`;
    const result = await pool.query(query, params);
    res.json(result.rows);
});

app.post('/api/weapons', authenticate, async (req, res) => {
    const { serial_number, weapon_type, model, caliber, owner_id } = req.body;
    if (!serial_number || !weapon_type || !model) return res.status(400).json({ error: 'Серийный номер, тип и модель обязательны' });
    const existing = await pool.query('SELECT id FROM weapons WHERE serial_number = $1', [serial_number]);
    if (existing.rows.length > 0) return res.status(409).json({ error: 'Оружие уже зарегистрировано' });
    const license = generateLicenseNumber();
    const result = await pool.query(`INSERT INTO weapons (serial_number, weapon_type, model, caliber, owner_id, license_number) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [serial_number, weapon_type, model, caliber || null, owner_id || null, license]);
    res.status(201).json(result.rows[0]);
});

// =====================================================
// API: КУСП (ПРОИСШЕСТВИЯ)
// =====================================================

app.get('/api/incidents', authenticate, async (req, res) => {
    const { status, priority, page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;
    let query = `SELECT i.*, u1.full_name as assigned_to_name, u2.full_name as created_by_name FROM incidents i LEFT JOIN users u1 ON i.assigned_to = u1.id LEFT JOIN users u2 ON i.created_by = u2.id WHERE i.is_deleted = false`;
    const params = [];
    if (status && status !== 'all') { params.push(status); query += ` AND i.status = $${params.length}`; }
    if (priority && priority !== 'all') { params.push(priority); query += ` AND i.priority = $${params.length}`; }
    query += ` ORDER BY CASE i.priority WHEN 'Высший' THEN 1 WHEN 'Средний' THEN 2 ELSE 3 END, i.created_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);
    const result = await pool.query(query, params);
    const count = await pool.query('SELECT COUNT(*) FROM incidents WHERE is_deleted = false');
    res.json({ data: result.rows, pagination: { page: parseInt(page), limit: parseInt(limit), total: parseInt(count.rows[0].count), pages: Math.ceil(count.rows[0].count / limit) } });
});

app.post('/api/incidents', authenticate, async (req, res) => {
    const { incident_type, address, latitude, longitude, description, priority, assigned_to } = req.body;
    if (!incident_type || !address || !description || !priority) return res.status(400).json({ error: 'Тип, адрес, описание и приоритет обязательны' });
    if (req.user.role === 'Дежурный') {
        const activeShift = await pool.query('SELECT * FROM duty_shifts WHERE user_id = $1 AND is_active = true', [req.user.id]);
        if (activeShift.rows.length === 0) return res.status(403).json({ error: 'Нет активной дежурной смены' });
    }
    const kuspNumber = generateKUSPNumber();
    const result = await pool.query(`INSERT INTO incidents (kusp_number, incident_type, address, latitude, longitude, description, priority, assigned_to, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, [kuspNumber, incident_type, address, latitude || null, longitude || null, description, priority, assigned_to || null, req.user.id]);
    io.emit('new_incident', result.rows[0]);
    res.status(201).json(result.rows[0]);
});

app.put('/api/incidents/:id/status', authenticate, async (req, res) => {
    const { status, resolution } = req.body;
    const result = await pool.query(`UPDATE incidents SET status = $1, closed_at = CASE WHEN $1 = 'Закрыто' THEN NOW() ELSE closed_at END, closed_by = CASE WHEN $1 = 'Закрыто' THEN $2 ELSE closed_by END, resolution = $3 WHERE id = $4 RETURNING *`, [status, req.user.id, resolution, req.params.id]);
    io.emit('incident_updated', result.rows[0]);
    res.json(result.rows[0]);
});

// =====================================================
// API: КАРТА
// =====================================================

app.get('/api/map-markers', authenticate, async (req, res) => {
    const cached = cache.get('map_markers');
    if (cached) return res.json(cached);
    const result = await pool.query(`SELECT id, kusp_number, incident_type, address, latitude, longitude, priority, status FROM incidents WHERE latitude IS NOT NULL AND longitude IS NOT NULL AND status != 'Закрыто' ORDER BY CASE priority WHEN 'Высший' THEN 1 WHEN 'Средний' THEN 2 ELSE 3 END LIMIT 200`);
    cache.set('map_markers', result.rows);
    res.json(result.rows);
});

// =====================================================
// API: ДЕЖУРНАЯ СМЕНА
// =====================================================

app.get('/api/duty/active', authenticate, async (req, res) => {
    const cached = cache.get('active_duty');
    if (cached) return res.json(cached);
    const result = await pool.query(`SELECT ds.*, u.full_name, u.rank_id, u.position_id FROM duty_shifts ds JOIN users u ON ds.user_id = u.id WHERE ds.is_active = true ORDER BY ds.started_at DESC LIMIT 1`);
    cache.set('active_duty', result.rows[0] || null);
    res.json(result.rows[0] || null);
});

app.post('/api/duty/start', authenticate, async (req, res) => {
    if (req.user.role !== 'Дежурный') return res.status(403).json({ error: 'Только дежурные могут начинать смену' });
    const { server_id } = req.body;
    if (!server_id) return res.status(400).json({ error: 'Server ID обязателен' });
    await pool.query(`UPDATE duty_shifts SET is_active = false, ended_at = NOW() WHERE user_id = $1 AND is_active = true`, [req.user.id]);
    const shiftNumber = `СМ-${moment().format('YYYYMMDD')}-${Math.floor(Math.random()*999)}`;
    const result = await pool.query(`INSERT INTO duty_shifts (shift_number, server_id, user_id) VALUES ($1,$2,$3) RETURNING *`, [shiftNumber, server_id, req.user.id]);
    cache.delete('active_duty');
    io.emit('duty_shift_started', { user: req.user.full_name, server_id });
    res.json(result.rows[0]);
});

app.post('/api/duty/end', authenticate, async (req, res) => {
    if (req.user.role !== 'Дежурный') return res.status(403).json({ error: 'Только дежурные могут завершать смену' });
    const result = await pool.query(`UPDATE duty_shifts SET is_active = false, ended_at = NOW() WHERE user_id = $1 AND is_active = true RETURNING *`, [req.user.id]);
    cache.delete('active_duty');
    io.emit('duty_shift_ended', { user: req.user.full_name });
    res.json(result.rows[0] || { message: 'Активной смены не найдено' });
});

// =====================================================
// API: АНАЛИТИКА
// =====================================================

app.get('/api/analytics/dashboard', authenticate, checkRole(['Начальник УМВД', 'Начальник отдела']), async (req, res) => {
    const cached = cache.get('dashboard_stats');
    if (cached) return res.json(cached);
    const [activeIncidents, citizensCount, wantedActive, stolenVehicles, closedMonth, avgResponse] = await Promise.all([
        pool.query("SELECT COUNT(*) FROM incidents WHERE status != 'Закрыто'"),
        pool.query("SELECT COUNT(*) FROM citizens WHERE deleted_at IS NULL"),
        pool.query("SELECT COUNT(*) FROM wanted_persons WHERE status = 'активен'"),
        pool.query("SELECT COUNT(*) FROM vehicles WHERE is_stolen = true"),
        pool.query("SELECT COUNT(*) FROM incidents WHERE status = 'Закрыто' AND created_at > NOW() - INTERVAL '30 days'"),
        pool.query("SELECT AVG(EXTRACT(EPOCH FROM (closed_at - created_at))/3600) as avg_hours FROM incidents WHERE status = 'Закрыто'")
    ]);
    const analytics = {
        active_incidents: parseInt(activeIncidents.rows[0].count),
        total_citizens: parseInt(citizensCount.rows[0].count),
        wanted_active: parseInt(wantedActive.rows[0].count),
        stolen_vehicles: parseInt(stolenVehicles.rows[0].count),
        closed_month: parseInt(closedMonth.rows[0].count),
        avg_response_hours: Math.round(avgResponse.rows[0].avg_hours || 0),
        clearance_rate: Math.round(closedMonth.rows[0].count / (activeIncidents.rows[0].count + closedMonth.rows[0].count) * 100) || 0
    };
    cache.set('dashboard_stats', analytics);
    res.json(analytics);
});

app.get('/api/analytics/incidents-by-type', authenticate, async (req, res) => {
    const result = await pool.query(`SELECT incident_type, COUNT(*) as count FROM incidents WHERE created_at > NOW() - INTERVAL '30 days' GROUP BY incident_type ORDER BY count DESC LIMIT 10`);
    res.json(result.rows);
});

// =====================================================
// API: СЭД (ДОКУМЕНТЫ)
// =====================================================

app.get('/api/documents', authenticate, async (req, res) => {
    const { status, page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;
    let query = `SELECT d.*, u1.full_name as created_by_name, u2.full_name as signed_by_name FROM documents d LEFT JOIN users u1 ON d.created_by = u1.id LEFT JOIN users u2 ON d.signed_by = u2.id WHERE 1=1`;
    const params = [];
    if (status && status !== 'all') { params.push(status); query += ` AND d.status = $${params.length}`; }
    query += ` ORDER BY d.created_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);
    const result = await pool.query(query, params);
    const count = await pool.query('SELECT COUNT(*) FROM documents');
    res.json({ data: result.rows, pagination: { page: parseInt(page), limit: parseInt(limit), total: parseInt(count.rows[0].count) } });
});

app.post('/api/documents', authenticate, async (req, res) => {
    const { doc_type, title, content } = req.body;
    if (!doc_type || !title || !content) return res.status(400).json({ error: 'Тип, заголовок и содержание обязательны' });
    const docNumber = `ДОК-${moment().format('YYYYMMDD')}-${Math.floor(Math.random()*9999)}`;
    const result = await pool.query(`INSERT INTO documents (doc_number, doc_type, title, content, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING *`, [docNumber, doc_type, title, content, req.user.id]);
    res.status(201).json(result.rows[0]);
});

app.put('/api/documents/:id/sign', authenticate, async (req, res) => {
    const result = await pool.query(`UPDATE documents SET status = 'Подписан', signed_by = $1, signed_at = NOW() WHERE id = $2 AND status = 'Черновик' RETURNING *`, [req.user.id, req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Документ не найден или уже подписан' });
    res.json(result.rows[0]);
});

// =====================================================
// API: МОСТ (ОТЧЁТЫ)
// =====================================================

app.get('/api/reports', authenticate, async (req, res) => {
    const { status, page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;
    let query = `SELECT r.*, u1.full_name as sender_name, u2.full_name as recipient_name FROM reports r LEFT JOIN users u1 ON r.sender_id = u1.id LEFT JOIN users u2 ON r.recipient_id = u2.id WHERE r.recipient_id = $1 OR r.sender_id = $1`;
    const params = [req.user.id];
    if (status && status !== 'all') { params.push(status); query += ` AND r.status = $${params.length}`; }
    query += ` ORDER BY r.created_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);
    const result = await pool.query(query, params);
    res.json(result.rows);
});

app.post('/api/reports', authenticate, async (req, res) => {
    const { report_type, content, recipient_id } = req.body;
    if (!report_type || !content || !recipient_id) return res.status(400).json({ error: 'Тип, содержание и получатель обязательны' });
    const reportNumber = `RPT-${moment().format('YYYYMMDD')}-${Math.floor(Math.random()*9999)}`;
    const result = await pool.query(`INSERT INTO reports (report_number, report_type, content, recipient_id, sender_id) VALUES ($1,$2,$3,$4,$5) RETURNING *`, [reportNumber, report_type, content, recipient_id, req.user.id]);
    await sendNotification(recipient_id, 'Новый отчёт', `Вам направлен отчёт "${report_type}"`, 'info', { report_id: result.rows[0].id });
    res.status(201).json(result.rows[0]);
});

app.put('/api/reports/:id/read', authenticate, async (req, res) => {
    const result = await pool.query(`UPDATE reports SET status = 'Прочитан', read_at = NOW() WHERE id = $1 AND recipient_id = $2 RETURNING *`, [req.params.id, req.user.id]);
    res.json(result.rows[0] || { message: 'Отчёт не найден' });
});

// =====================================================
// API: СПГУ (ЗАЯВЛЕНИЯ)
// =====================================================

app.get('/api/applications', authenticate, async (req, res) => {
    const { status, page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;
    let query = `SELECT a.*, c.full_name as citizen_name, u.full_name as assigned_to_name FROM citizen_applications a LEFT JOIN citizens c ON a.citizen_id = c.id LEFT JOIN users u ON a.assigned_to = u.id WHERE 1=1`;
    const params = [];
    if (status && status !== 'all') { params.push(status); query += ` AND a.status = $${params.length}`; }
    query += ` ORDER BY a.created_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);
    const result = await pool.query(query, params);
    res.json(result.rows);
});

app.post('/api/applications', authenticate, async (req, res) => {
    const { citizen_nickname, citizen_full_name, application_type, description } = req.body;
    if (!citizen_nickname || !application_type || !description) return res.status(400).json({ error: 'Никнейм, тип и описание обязательны' });
    let citizenId = null;
    let citizen = await pool.query('SELECT id FROM citizens WHERE nickname = $1', [citizen_nickname]);
    if (citizen.rows.length === 0) {
        const passport = generatePassportNumber();
        const birthDate = new Date(1990, 0, 1);
        const newCitizen = await pool.query(`INSERT INTO citizens (nickname, full_name, birth_date, passport_number_full) VALUES ($1,$2,$3,$4) RETURNING id`, [citizen_nickname, citizen_full_name || citizen_nickname, birthDate, passport]);
        citizenId = newCitizen.rows[0].id;
    } else {
        citizenId = citizen.rows[0].id;
    }
    const appNumber = `ЗАЯВ-${moment().format('YYYYMMDD')}-${Math.floor(Math.random()*9999)}`;
    const result = await pool.query(`INSERT INTO citizen_applications (application_number, citizen_id, applicant_full_name, application_type, description, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [appNumber, citizenId, citizen_full_name || citizen_nickname, application_type, description, req.user.id]);
    res.status(201).json(result.rows[0]);
});

app.put('/api/applications/:id/status', authenticate, async (req, res) => {
    const { status, resolution_comment } = req.body;
    const result = await pool.query(`UPDATE citizen_applications SET status = $1, resolved_at = CASE WHEN $1 IN ('Исполнено','Отказано') THEN NOW() ELSE resolved_at END, resolution_comment = $2 WHERE id = $3 RETURNING *`, [status, resolution_comment, req.params.id]);
    res.json(result.rows[0]);
});

// =====================================================
// API: УВЕДОМЛЕНИЯ
// =====================================================

app.get('/api/notifications', authenticate, async (req, res) => {
    const { limit = 50 } = req.query;
    const result = await pool.query(`SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`, [req.user.id, limit]);
    res.json(result.rows);
});

app.put('/api/notifications/:id/read', authenticate, async (req, res) => {
    await pool.query(`UPDATE notifications SET is_read = true, read_at = NOW() WHERE id = $1 AND user_id = $2`, [req.params.id, req.user.id]);
    res.json({ success: true });
});

app.put('/api/notifications/read-all', authenticate, async (req, res) => {
    await pool.query(`UPDATE notifications SET is_read = true, read_at = NOW() WHERE user_id = $1 AND is_read = false`, [req.user.id]);
    res.json({ success: true });
});

// =====================================================
// API: АДМИНИСТРИРОВАНИЕ
// =====================================================

app.get('/api/admin/users', authenticate, checkRole(['Начальник УМВД']), async (req, res) => {
    const result = await pool.query(`SELECT u.*, r.name as rank_name, p.name as position_name, d.name as department_name FROM users u LEFT JOIN ranks r ON u.rank_id = r.id LEFT JOIN positions p ON u.position_id = p.id LEFT JOIN departments d ON u.department_id = d.id ORDER BY u.created_at DESC`);
    res.json(result.rows);
});

app.post('/api/admin/users', authenticate, checkRole(['Начальник УМВД']), async (req, res) => {
    const { login, password, full_name, role } = req.body;
    if (!login || !password || !full_name || !role) return res.status(400).json({ error: 'Все поля обязательны' });
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query(`INSERT INTO users (login, password_hash, full_name, role) VALUES ($1,$2,$3,$4) RETURNING id`, [login, hash, full_name, role]);
    res.status(201).json({ id: result.rows[0].id, message: 'Пользователь создан' });
});

// =====================================================
// API: ГЕНЕРАЦИЯ ТЕСТОВЫХ ДАННЫХ
// =====================================================

app.post('/api/admin/generate-test-data', authenticate, checkRole(['Начальник УМВД']), async (req, res) => {
    const { citizens_count = 100, incidents_count = 50 } = req.body;
    const firstNames = ['Иван','Александр','Сергей','Дмитрий','Андрей'];
    const lastNames = ['Иванов','Петров','Сидоров','Смирнов','Кузнецов'];
    const streets = ['Ленина','Советская','Мира','Гагарина'];
    const types = ['ДТП','Кража','Хулиганство','Побои'];
    const priorities = ['Высший','Средний','Низкий'];
    
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const citizenIds = [];
        for (let i = 0; i < Math.min(citizens_count, 500); i++) {
            const firstName = firstNames[Math.floor(Math.random()*firstNames.length)];
            const lastName = lastNames[Math.floor(Math.random()*lastNames.length)];
            const fullName = `${lastName} ${firstName}`;
            const nickname = `${lastName}${Math.floor(Math.random()*9999)}`;
            const passport = generatePassportNumber();
            const address = `${streets[Math.floor(Math.random()*streets.length)]}, ${Math.floor(Math.random()*100)+1}`;
            const result = await client.query(`INSERT INTO citizens (nickname, full_name, birth_date, passport_number_full, address_registration, created_by) VALUES ($1,$2,'1990-01-01',$3,$4,$5) RETURNING id`, [nickname, fullName, passport, address, req.user.id]);
            citizenIds.push(result.rows[0].id);
        }
        for (let i = 0; i < Math.min(incidents_count, 200); i++) {
            const kusp = generateKUSPNumber();
            const type = types[Math.floor(Math.random()*types.length)];
            const address = `${streets[Math.floor(Math.random()*streets.length)]}, ${Math.floor(Math.random()*100)+1}`;
            const priority = priorities[Math.floor(Math.random()*priorities.length)];
            await client.query(`INSERT INTO incidents (kusp_number, incident_type, address, description, priority, created_by) VALUES ($1,$2,$3,'Тестовое происшествие',$4,$5)`, [kusp, type, address, priority, req.user.id]);
        }
        await client.query('COMMIT');
        cache.clear();
        res.json({ success: true, generated: { citizens: citizenIds.length, incidents: Math.min(incidents_count, 200) } });
    } catch(err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

// =====================================================
// API: СТАТИСТИКА ПОЛЬЗОВАТЕЛЯ
// =====================================================

app.get('/api/stats/my', authenticate, async (req, res) => {
    const [myIncidents, mySolved, myWanted] = await Promise.all([
        pool.query("SELECT COUNT(*) FROM incidents WHERE assigned_to = $1 AND status != 'Закрыто'", [req.user.id]),
        pool.query("SELECT COUNT(*) FROM incidents WHERE closed_by = $1 AND closed_at > NOW() - INTERVAL '30 days'", [req.user.id]),
        pool.query("SELECT COUNT(*) FROM wanted_persons WHERE created_by = $1", [req.user.id])
    ]);
    res.json({
        active_incidents: parseInt(myIncidents.rows[0].count),
        solved_month: parseInt(mySolved.rows[0].count),
        created_wanted: parseInt(myWanted.rows[0].count)
    });
});

// =====================================================
// API: СИСТЕМНЫЕ
// =====================================================

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date(), uptime: process.uptime(), memory: process.memoryUsage() });
});

app.get('/api/system/info', authenticate, async (req, res) => {
    const settings = await pool.query('SELECT * FROM system_settings');
    const settingsObj = {};
    settings.rows.forEach(row => { settingsObj[row.key] = row.value; });
    res.json({ system: { name: settingsObj.system_name, version: '3.0.0' }, user: { id: req.user.id, role: req.user.role } });
});

// =====================================================
// WEBHOOKS И УВЕДОМЛЕНИЯ В РЕАЛЬНОМ ВРЕМЕНИ
// =====================================================

io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication required'));
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.userId = decoded.id;
        next();
    } catch(err) { next(new Error('Invalid token')); }
});

io.on('connection', (socket) => {
    onlineUsers.set(socket.userId, socket.id);
    socket.on('join_incident', (incidentId) => socket.join(`incident_${incidentId}`));
    socket.on('leave_incident', (incidentId) => socket.leave(`incident_${incidentId}`));
    socket.on('disconnect', () => onlineUsers.delete(socket.userId));
});

// =====================================================
// ЗАПУСК СЕРВЕРА
// =====================================================

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════════════════════════════════╗
║                                                                              ║
║           ИСОД МВД РОССИИ - УМВД ПО Г. ПРОВИНЦИЯ                             ║
║           ЛЕНИНГРАДСКАЯ ОБЛАСТЬ                                              ║
║                                                                              ║
║     🚀 Сервер запущен на порту: ${PORT}                                           ║
║     📱 Веб-интерфейс: http://localhost:${PORT}                                  ║
║     🔌 WebSocket активен                                                     ║
║     💾 PostgreSQL подключен                                                  ║
║     ⚡ Кэш активирован                                                       ║
║     ✅ Система полностью готова к работе                                      ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
    `);
});

process.on('SIGTERM', () => { server.close(() => { pool.end(); process.exit(0); }); });