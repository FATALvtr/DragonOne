function positiveSafeInteger(value) {
    return Number.isSafeInteger(value) && value > 0;
}

function validatePathIds(...names) {
    const messages = { breedingId: 'ID de reprodução inválido.', eggId: 'ID de ovo inválido.' };
    return (req, res, next) => {
        const parsed = {};
        for (const name of names) {
            const raw = req.params[name];
            const value = Number(raw);
            if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value <= 0) {
                return res.status(400).json({ mensagem: messages[name] || 'Identificador inválido.' });
            }
            parsed[name] = value;
        }
        req.validatedPathIds = { ...req.validatedPathIds, ...parsed };
        return next();
    };
}

function validateBodyPositiveIntegers(...names) {
    const message = names.includes('parent1Id') && names.includes('parent2Id')
        ? 'Informe os IDs válidos dos dois dragões.'
        : 'Identificador inválido.';
    return (req, res, next) => {
        if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
            return res.status(400).json({ mensagem: 'Corpo da requisição inválido.' });
        }
        if (names.some(name => !positiveSafeInteger(req.body[name]))) {
            return res.status(400).json({ mensagem: message });
        }
        return next();
    };
}

module.exports = { positiveSafeInteger, validatePathIds, validateBodyPositiveIntegers };
