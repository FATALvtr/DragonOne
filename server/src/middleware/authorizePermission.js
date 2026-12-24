const db = require('../database/database');
const { getActiveRoles, hasPermission } = require('../security/permissions');

function authorizePermission(permission) {
    return (req, res, next) => {
        if (!req.usuario) {
            return res.status(401).json({ mensagem: 'Autenticação necessária.' });
        }
        const roles = getActiveRoles(db, req.usuario.id);
        if (!hasPermission(roles, permission)) {
            return res.status(403).json({ mensagem: 'Permissão insuficiente.' });
        }
        req.adminRoles = roles;
        return next();
    };
}

module.exports = authorizePermission;
