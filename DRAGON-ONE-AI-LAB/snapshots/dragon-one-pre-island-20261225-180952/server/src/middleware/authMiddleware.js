
const jwt = require('jsonwebtoken');
const db = require('../database/database');

function autenticar(req, res, next) {
    try {
        const autorizacao = req.headers.authorization;

        if (!autorizacao || !autorizacao.startsWith('Bearer ')) {
            return res.status(401).json({
                mensagem: 'Autenticação necessária.'
            });
        }

        const token = autorizacao.split(' ')[1];

        const dados = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        const jogador = db.prepare('SELECT id, role FROM players WHERE id = ?').get(dados.id);
        if (!jogador) {
            return res.status(401).json({ mensagem: 'Sessão inválida ou revogada.' });
        }
        req.usuario = { id: jogador.id, role: jogador.role };

        next();

    } catch (error) {
        return res.status(401).json({
            mensagem: 'Token inválido ou expirado.'
        });
    }
}

module.exports = autenticar;
