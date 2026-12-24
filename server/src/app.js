const express = require('express');
const cors = require('cors');
const crypto = require('node:crypto');

const db = require('./database/database');
const authRoutes = require('./routes/authRoutes');
const playerRoutes = require('./routes/playerRoutes');
const breedingRoutes = require('./routes/breedingRoutes');
const adminRoutes = require('./routes/adminRoutes');
const worldRoutes = require('./routes/worldRoutes');
const { auditMutation } = require('./services/auditService');

const app = express();

app.use(cors());
app.use(express.json());
app.use((req, res, next) => {
    req.correlationId = crypto.randomUUID();
    res.setHeader('X-Correlation-Id', req.correlationId);
    next();
});

// ROTAS DA API
app.use('/api/auth', authRoutes);
app.use('/api/players', (req, res, next) => {
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) return auditMutation(req, res, next);
    return next();
}, playerRoutes);
app.use('/api/breeding', (req, res, next) => {
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) return auditMutation(req, res, next);
    return next();
}, breedingRoutes);
app.use('/api/admin', (req, res, next) => {
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) return auditMutation(req, res, next);
    return next();
}, adminRoutes);
app.use('/api/worlds', (req, res, next) => {
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) return auditMutation(req, res, next);
    return next();
}, worldRoutes);

// Rota inicial
app.get('/', (req, res) => {
    res.json({
        projeto: 'Dragon One',
        mensagem: 'Servidor funcionando!',
        versao: '1.0.0',
        status: 'online'
    });
});

// Verificar servidor e banco de dados
app.get('/api/health', (req, res) => {
    const resultado = db.prepare(
        'SELECT COUNT(*) AS total FROM dragons'
    ).get();

    res.json({
        status: 'online',
        database: 'connected',
        dragons: resultado.total,
        timestamp: new Date().toISOString()
    });
});

// Listar dragões cadastrados
app.get('/api/dragons', (req, res) => {
    const dragons = db.prepare(`
        SELECT id, name, element, rarity, description, base_power
        FROM dragons
        ORDER BY id ASC
    `).all();

    res.json({
        total: dragons.length,
        dragons
    });
});

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error('Falha não tratada na API:', error);
    return res.status(500).json({
        mensagem: 'Erro interno do servidor.',
        correlationId: req.correlationId
    });
});

module.exports = app;
