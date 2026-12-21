
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const db = require('./database/database');
const authRoutes = require('./routes/authRoutes');
const playerRoutes = require('./routes/playerRoutes');
const breedingRoutes = require('./routes/breedingRoutes');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ROTAS DA API
app.use('/api/auth', authRoutes);
app.use('/api/players', playerRoutes);
app.use('/api/breeding', breedingRoutes);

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

// Iniciar servidor
app.listen(PORT, '0.0.0.0', () => {
    console.log('================================');
    console.log('       DRAGON ONE SERVER');
    console.log('================================');
    console.log(`Servidor: http://localhost:${PORT}`);
    console.log(`API: http://localhost:${PORT}/api/health`);
    console.log(`Dragões: http://localhost:${PORT}/api/dragons`);
    console.log('Servidor iniciado com sucesso!');
});
