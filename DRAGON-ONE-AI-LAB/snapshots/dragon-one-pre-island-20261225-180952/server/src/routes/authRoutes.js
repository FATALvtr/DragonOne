
const express = require('express');
const router = express.Router();

const {
    cadastrar,
    login
} = require('../controllers/authController');

// Cadastro de jogador
router.post('/register', cadastrar);

// Login de jogador
router.post('/login', login);

module.exports = router;
