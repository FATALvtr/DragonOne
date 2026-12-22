require('dotenv').config();

const app = require('./app');
const PORT = process.env.PORT || 3000;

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
