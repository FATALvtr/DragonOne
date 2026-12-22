const initialBreedingRecipes = [
    {
        parents: ['Dragão Flamejante', 'Dragão Aquático'],
        breedingSeconds: 60,
        incubationSeconds: 300,
        results: [
            ['Dragão Elétrico', 60],
            ['Dragão Aquático', 25],
            ['Dragão Flamejante', 15]
        ]
    },
    {
        parents: ['Dragão Flamejante', 'Dragão Terrestre'],
        breedingSeconds: 60,
        incubationSeconds: 300,
        results: [
            ['Dragão Terrestre', 60],
            ['Dragão Flamejante', 40]
        ]
    },
    {
        parents: ['Dragão Flamejante', 'Dragão Elétrico'],
        breedingSeconds: 60,
        incubationSeconds: 300,
        results: [
            ['Dragão Elétrico', 60],
            ['Dragão Flamejante', 40]
        ]
    },
    {
        parents: ['Dragão Aquático', 'Dragão Terrestre'],
        breedingSeconds: 60,
        incubationSeconds: 300,
        results: [
            ['Dragão Terrestre', 60],
            ['Dragão Aquático', 40]
        ]
    },
    {
        parents: ['Dragão Aquático', 'Dragão Elétrico'],
        breedingSeconds: 60,
        incubationSeconds: 300,
        results: [
            ['Dragão Elétrico', 60],
            ['Dragão Aquático', 40]
        ]
    },
    {
        parents: ['Dragão Terrestre', 'Dragão Elétrico'],
        breedingSeconds: 60,
        incubationSeconds: 300,
        results: [
            ['Dragão Elétrico', 50],
            ['Dragão Terrestre', 50]
        ]
    }
];

function seedBreedingRecipes(db) {
    const buscarDragao = db.prepare(
        'SELECT id FROM dragons WHERE name = ?'
    );

    const buscarReceita = db.prepare(`
        SELECT id
        FROM breeding_recipes
        WHERE (
            parent1_dragon_id = ?
            AND parent2_dragon_id = ?
        )
        OR (
            parent1_dragon_id = ?
            AND parent2_dragon_id = ?
        )
        LIMIT 1
    `);

    const inserirReceita = db.prepare(`
        INSERT INTO breeding_recipes (
            parent1_dragon_id,
            parent2_dragon_id,
            offspring_dragon_id,
            chance,
            breeding_seconds,
            incubation_seconds
        )
        VALUES (?, ?, ?, 100, ?, ?)
    `);

    const inserirResultado = db.prepare(`
        INSERT INTO breeding_recipe_results (
            recipe_id,
            offspring_dragon_id,
            weight,
            enabled
        )
        VALUES (?, ?, ?, 1)
    `);

    let created = 0;
    let existing = 0;

    db.exec('BEGIN IMMEDIATE');

    try {
        for (const recipe of initialBreedingRecipes) {
            const [parent1Name, parent2Name] = recipe.parents;

            const parent1 = buscarDragao.get(parent1Name);
            const parent2 = buscarDragao.get(parent2Name);

            if (!parent1 || !parent2) {
                continue;
            }

            const [firstId, secondId] = parent1.id < parent2.id
                ? [parent1.id, parent2.id]
                : [parent2.id, parent1.id];

            const jaExiste = buscarReceita.get(
                firstId,
                secondId,
                secondId,
                firstId
            );

            if (jaExiste) {
                existing += 1;
                continue;
            }

            const resultados = recipe.results
                .map(([name, weight]) => {
                    const dragon = buscarDragao.get(name);

                    return dragon
                        ? { dragonId: dragon.id, weight }
                        : null;
                })
                .filter(Boolean);

            if (resultados.length === 0) {
                continue;
            }

            const primario = resultados[0];

            const receita = inserirReceita.run(
                firstId,
                secondId,
                primario.dragonId,
                recipe.breedingSeconds,
                recipe.incubationSeconds
            );

            const recipeId = Number(receita.lastInsertRowid);

            for (const resultado of resultados) {
                inserirResultado.run(
                    recipeId,
                    resultado.dragonId,
                    resultado.weight
                );
            }

            created += 1;
        }

        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }

    return { created, existing };
}

module.exports = seedBreedingRecipes;
module.exports.initialBreedingRecipes = initialBreedingRecipes;
