
const jwt = require('jsonwebtoken');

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

        req.usuario = {
            id: dados.id,
            role: dados.role
        };

        next();

    } catch (error) {
        return res.status(401).json({
            mensagem: 'Token inválido ou expirado.'
        });
    }
}

module.exports = autenticar;
