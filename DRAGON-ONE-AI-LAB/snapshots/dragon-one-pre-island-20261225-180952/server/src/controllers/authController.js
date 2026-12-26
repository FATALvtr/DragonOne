
const db = require('../database/database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// CADASTRAR JOGADOR
async function cadastrar(req, res) {
    try {
        const { username, email, senha } = req.body;

        if (!username || !email || !senha) {
            return res.status(400).json({
                mensagem: 'Preencha todos os campos.'
            });
        }

        if (username.trim().length < 3) {
            return res.status(400).json({
                mensagem: 'O usuário precisa ter pelo menos 3 caracteres.'
            });
        }

        if (senha.length < 8) {
            return res.status(400).json({
                mensagem: 'A senha precisa ter pelo menos 8 caracteres.'
            });
        }

        const nome = username.trim();
        const emailNormalizado = email.trim().toLowerCase();

        const existente = db.prepare(
            'SELECT id FROM players WHERE username = ? OR email = ?'
        ).get(nome, emailNormalizado);

        if (existente) {
            return res.status(409).json({
                mensagem: 'Usuário ou e-mail já cadastrado.'
            });
        }

        const passwordHash = await bcrypt.hash(senha, 12);

        
db.exec('BEGIN');

let playerId;

try {
    const resultado = db.prepare(`
        INSERT INTO players (username, email, password_hash)
        VALUES (?, ?, ?)
    `).run(nome, emailNormalizado, passwordHash);

    playerId = Number(resultado.lastInsertRowid);

    // Entregar o primeiro dragão ao jogador
    db.prepare(`
        INSERT INTO player_dragons
        (player_id, dragon_id, level, experience)
        VALUES (?, 1, 1, 0)
    `).run(playerId);
// Criar ilha principal
const ilha = db.prepare(`
    INSERT INTO islands (player_id, name)
    VALUES (?, 'Ilha Principal')
`).run(playerId);

const islandId = Number(ilha.lastInsertRowid);

const world = db.prepare("SELECT id FROM worlds WHERE world_key = 'normal' AND availability = 'active'").get();
if (!world) throw new Error('Mundo Normal ativo não configurado.');
db.prepare(`
    INSERT INTO player_world_progress(player_id, world_id, state, progress_json, unlocked_at)
    VALUES(?, ?, 'active', '{}', CURRENT_TIMESTAMP)
`).run(playerId, world.id);
db.prepare(`
    INSERT INTO world_islands(player_id, world_id, name, legacy_island_id)
    VALUES(?, ?, 'Ilha Principal', ?)
`).run(playerId, world.id, islandId);
db.prepare(`INSERT INTO player_world_progress(player_id, world_id, state, progress_json)
    SELECT ?, id, 'locked', '{}' FROM worlds WHERE availability='active' AND world_key<>'normal'
    ON CONFLICT(player_id, world_id) DO NOTHING`).run(playerId);

// Criar habitats iniciais
const inserirHabitat = db.prepare(`
    INSERT INTO habitats (island_id, name, element, capacity)
    VALUES (?, ?, ?, 2)
`);

inserirHabitat.run(islandId, 'Habitat de Fogo', 'Fogo');
inserirHabitat.run(islandId, 'Habitat de Água', 'Água');

// Entregar recursos iniciais ao jogador
const inserirRecurso = db.prepare(`
    INSERT INTO inventory (player_id, item_name, quantity)
    VALUES (?, ?, ?)
`);

inserirRecurso.run(playerId, 'ouro', 1000);
inserirRecurso.run(playerId, 'comida', 500);
inserirRecurso.run(playerId, 'gemas', 50);
db.prepare(`INSERT INTO world_inventory(player_id,world_id,item_name,quantity)
    SELECT ?, worlds.id, inventory.item_name, inventory.quantity FROM worlds CROSS JOIN inventory
    WHERE worlds.world_key='normal' AND inventory.player_id=?`).run(playerId, playerId);

    db.exec('COMMIT');

} catch (error) {
    db.exec('ROLLBACK');
    throw error;
}


        return res.status(201).json({
            mensagem: 'Jogador cadastrado com sucesso!',
            jogador: {
                id: playerId,
                username: nome,
                email: emailNormalizado,
                level: 1
            }
        });

    } catch (error) {
        console.error('Erro no cadastro:', error);

        return res.status(500).json({
            mensagem: 'Erro interno ao cadastrar jogador.'
        });
    }
}

// LOGIN DO JOGADOR
async function login(req, res) {
    try {
        const { email, senha } = req.body;

        if (!email || !senha) {
            return res.status(400).json({
                mensagem: 'Informe e-mail e senha.'
            });
        }

        const emailNormalizado = email.trim().toLowerCase();

        const jogador = db.prepare(
            'SELECT * FROM players WHERE email = ?'
        ).get(emailNormalizado);

        if (!jogador) {
            return res.status(401).json({
                mensagem: 'E-mail ou senha incorretos.'
            });
        }

        const senhaCorreta = await bcrypt.compare(
            senha,
            jogador.password_hash
        );

        if (!senhaCorreta) {
            return res.status(401).json({
                mensagem: 'E-mail ou senha incorretos.'
            });
        }

        const token = jwt.sign(
            {
                id: jogador.id,
                role: jogador.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: process.env.JWT_EXPIRES_IN || '7d'
            }
        );

        return res.json({
            mensagem: 'Login realizado com sucesso!',
            token,
            jogador: {
                id: jogador.id,
                username: jogador.username,
                email: jogador.email,
                level: jogador.level,
                experience: jogador.experience,
                role: jogador.role
            }
        });

    } catch (error) {
        console.error('Erro no login:', error);

        return res.status(500).json({
            mensagem: 'Erro interno ao realizar login.'
        });
    }
}

module.exports = {
    cadastrar,
    login
};
