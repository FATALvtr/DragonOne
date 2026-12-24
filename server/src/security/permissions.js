const ROLE_PERMISSIONS = Object.freeze({
    principal_admin: ['*'],
    events_admin: [
        'admin.read', 'events.read', 'events.write', 'events.publish',
        'events.pause', 'events.resume', 'events.end', 'events.claim.retry'
    ],
    moderator: ['admin.read', 'players.read', 'players.moderate', 'reports.read'],
    viewer: ['admin.read', 'events.read', 'players.read']
});

function hasPermission(roles, permission) {
    return roles.some(role =>
        ROLE_PERMISSIONS[role]?.includes('*') ||
        ROLE_PERMISSIONS[role]?.includes(permission)
    );
}

function getActiveRoles(db, playerId) {
    return db.prepare(`
        SELECT role_key FROM admin_role_assignments
        WHERE player_id = ? AND revoked_at IS NULL
    `).all(playerId).map(row => row.role_key);
}

module.exports = { ROLE_PERMISSIONS, hasPermission, getActiveRoles };
