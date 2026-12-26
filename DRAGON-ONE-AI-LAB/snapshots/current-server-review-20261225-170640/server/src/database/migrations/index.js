const baseline = require('./001_legacy_schema');
const foundations = require('./002_phase1_foundations');
const integrityGuards = require('./003_integrity_guards');
const immutableAudit = require('./004_immutable_audit');
const worldFoundation = require('./005_world_foundation');
const worldHabitats = require('./006_world_habitats');
const worldDragonCatalog = require('./007_world_dragon_catalog');
const worldBreedingScope = require('./008_world_breeding_scope');
const worldInventory = require('./009_world_inventory');
const worldBreedingRecipes = require('./010_world_breeding_recipes');
const worldBuildingProduction = require('./011_world_building_production');
const worldDragonEvolution = require('./012_world_dragon_evolution');
const evolutionIntegrityGuards = require('./013_evolution_integrity_guards');
const worldShop = require('./014_world_shop');

module.exports = [
    { ...baseline, file: '001_legacy_schema.js' },
    { ...foundations, file: '002_phase1_foundations.js' },
    { ...integrityGuards, file: '003_integrity_guards.js' },
    { ...immutableAudit, file: '004_immutable_audit.js' },
    { ...worldFoundation, file: '005_world_foundation.js' },
    { ...worldHabitats, file: '006_world_habitats.js' },
    { ...worldDragonCatalog, file: '007_world_dragon_catalog.js' },
    { ...worldBreedingScope, file: '008_world_breeding_scope.js' },
    { ...worldInventory, file: '009_world_inventory.js' },
    { ...worldBreedingRecipes, file: '010_world_breeding_recipes.js' },
    { ...worldBuildingProduction, file: '011_world_building_production.js' },
    { ...worldDragonEvolution, file: '012_world_dragon_evolution.js' },
    { ...evolutionIntegrityGuards, file: '013_evolution_integrity_guards.js' },
    { ...worldShop, file: '014_world_shop.js' }
];
