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

    // Fresh databases run migrations before the legacy seed. Mirror that seed
    // into Normal's world-scoped recipe tables once the legacy rows exist.
    const hasWorldRecipes = db.prepare(`SELECT 1 FROM sqlite_master
        WHERE type='table' AND name='world_breeding_recipes'`).get();
    if (hasWorldRecipes) {
        const normal = db.prepare("SELECT id FROM worlds WHERE world_key='normal'").get();
        if (normal) {
            const recipes = db.prepare(`SELECT * FROM breeding_recipes ORDER BY id`).all();
            db.exec('BEGIN IMMEDIATE');
            try {
                for (const recipe of recipes) {
                    const parentsPresent = db.prepare(`SELECT COUNT(*) n FROM world_dragon_catalog
                        WHERE world_id=? AND enabled=1 AND dragon_id IN (?,?)`)
                        .get(normal.id, recipe.parent1_dragon_id, recipe.parent2_dragon_id).n;
                    if (parentsPresent !== 2) continue;
                    let worldRecipe = db.prepare(`SELECT id FROM world_breeding_recipes
                        WHERE world_id=? AND recipe_key=?`).get(normal.id, `legacy-${recipe.id}`);
                    if (!worldRecipe) {
                        const result = db.prepare(`INSERT INTO world_breeding_recipes(world_id,recipe_key,
                            parent1_dragon_id,parent2_dragon_id,breeding_seconds,incubation_seconds)
                            VALUES(?,?,?,?,?,?)`).run(normal.id, `legacy-${recipe.id}`, recipe.parent1_dragon_id,
                            recipe.parent2_dragon_id, recipe.breeding_seconds, recipe.incubation_seconds);
                        worldRecipe = { id: Number(result.lastInsertRowid) };
                    }
                    const results = db.prepare(`SELECT offspring_dragon_id,weight,enabled
                        FROM breeding_recipe_results WHERE recipe_id=?`).all(recipe.id);
                    for (const item of results) {
                        const childPresent = db.prepare(`SELECT 1 FROM world_dragon_catalog
                            WHERE world_id=? AND dragon_id=? AND enabled=1`).get(normal.id, item.offspring_dragon_id);
                        if (childPresent) db.prepare(`INSERT INTO world_breeding_recipe_results
                            (recipe_id,offspring_dragon_id,weight,enabled) VALUES(?,?,?,?)
                            ON CONFLICT(recipe_id,offspring_dragon_id) DO NOTHING`)
                            .run(worldRecipe.id, item.offspring_dragon_id, item.weight, item.enabled);
                    }
                }
                db.exec('COMMIT');
            } catch (error) {
                db.exec('ROLLBACK');
                throw error;
            }
        }
    }

    return { created, existing };
}

module.exports = seedBreedingRecipes;
module.exports.initialBreedingRecipes = initialBreedingRecipes;
